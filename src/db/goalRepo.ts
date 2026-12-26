/**
 * Story 11: goal events, Philip's plans for them, Apply and Undo. Every write goes through here.
 *
 * Apply (one transaction):
 * - **Goal reached** (owner, 2026-11-13) or **Restart**: the current cycle ends early, last cycle's TM
 *   progression applies (a lift with no key set logged holds), and the next cycle starts on the next
 *   block with the new goal. Old logs stay as they are.
 * - **Off track**, no restart: the cycle continues; the goal, calories, cardio, days and swaps change
 *   now. A phase change in the profile still takes effect at the next cycle (Story 5 rule).
 * - Calories and protein are Philip's picks inside the engine's range, written as a new target plan
 *   (append-only). Fat sits on the calculator's floor; carbs fill the rest.
 *
 * Undo restores every value it changed: for 24 hours, and for a restart only while the new cycle has no
 * logged session. Target plans and TM history stay append-only: Undo appends a copy of the plan that
 * was in force, and TM rows written for a cycle that is undone are superseded when it starts again.
 */
import { db, type PhilipDB } from './db';
import type { CycleRecord, GoalPlanItems, GoalPlanUndo, PlanChange, Profile, TargetPlan, YMD } from './types';
import { planForDate } from '../lib/nutrition';
import { goalWeeks } from '../lib/goal/deadline';
import { macrosFor } from '../lib/goal/proposal';
import { macrosWithFat } from '../lib/goal/update';
import { overridesFor } from '../lib/goal/carbDays';
import { calculateTargets, referenceWeightKg } from '../lib/targets';
import { ageOn } from '../lib/date';
import { trainingDaysOrDefault } from '../lib/training/schedule';
import { blockForCycle, effortForNewCycle } from '../lib/training/program';
import { slotKey } from '../lib/training/exercises';
import { nextCycleIndex } from '../lib/training/progress';
import { bankFor, progressionFor } from '../lib/training/nextCycle';
import { lastSessionIdFor } from '../lib/training/sessionLog';

/** Story 17 (Bug C): reference weight for the carb-day fat rules (BMI-adjusted when height is known). */
const refKg = (kg: number, heightCm: number | null): number => (heightCm ? referenceWeightKg(kg, heightCm) : kg);

export { firedPrompts, markPromptFired } from './goalPrompts';

export const UNDO_WINDOW_MS = 24 * 3600_000;

export async function addPlanChange(pc: Omit<PlanChange, 'id'>, database: PhilipDB = db): Promise<number> {
  return (await database.planChanges.add(pc)) as number;
}

/**
 * Story 36 (OBS-10BEA6): "Keep it, nothing changes". Picking "Keep this goal" was only a mode for the
 * plan request, so nothing recorded the decision and Home went on asking: `isResolved` counts only an
 * applied or dismissed row. This writes that row and touches nothing else. A later reading past the
 * line is a new event, so he is not silenced for the rest of the cycle.
 */
export async function keepPlan(
  cycleIndex: number,
  choice: PlanChange['choice'],
  event: PlanChange['event'],
  reason: PlanChange['reason'],
  database: PhilipDB = db,
): Promise<number> {
  return addPlanChange(
    { at: Date.now(), cycle: cycleIndex, event, reason, restart: false, choice, status: 'dismissed', prompt: '', jobId: null, ranges: null, proposal: null, accepted: null, undo: null, appliedAt: null },
    database,
  );
}

export async function updatePlanChange(id: number, changes: Partial<Omit<PlanChange, 'id'>>, database: PhilipDB = db): Promise<void> {
  await database.planChanges.update(id, changes);
}

export function allPlanChanges(database: PhilipDB = db): Promise<PlanChange[]> {
  return database.planChanges.orderBy('at').toArray();
}

export class GoalApplyError extends Error {
  constructor(public readonly code: 'missing' | 'workoutOpen' | 'stale') {
    super(code);
    this.name = 'GoalApplyError';
  }
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Applies the plan with the levers the owner kept on. Returns the new cycle index when it restarted. */
export async function applyGoalPlan(id: number, items: GoalPlanItems, today: YMD, note: string | null, database: PhilipDB = db): Promise<number | null> {
  const tables = [database.planChanges, database.cycles, database.trainingProgram, database.tmHistory, database.workoutSessions, database.profile, database.targetPlans, database.slotChoices, database.coachNotes];
  return database.transaction('rw', tables, async () => {
    const pc = await database.planChanges.get(id);
    const program = await database.trainingProgram.get('me');
    const profile = await database.profile.get('me');
    if (!pc || !program || !profile) throw new GoalApplyError('missing');
    if (pc.status === 'applied') throw new GoalApplyError('stale');
    const sessions = await database.workoutSessions.toArray();
    // 0.12.3: an open workout blocks only a restart. Its orders are frozen, so food and the next sessions can change now.
    if (pc.restart && sessions.some((s) => s.status === 'in_progress')) throw new GoalApplyError('workoutOpen');
    const cycles = await database.cycles.toArray();
    const current = cycles.find((c) => c.index === program.currentCycle);
    if (!current || current.index !== pc.cycle) throw new GoalApplyError('stale');
    const now = Date.now();
    const c = pc.choice;
    const weeks = goalWeeks(c);
    const plans = await database.targetPlans.toArray();
    const before = planForDate(plans, today);

    const undo: GoalPlanUndo = {
      restart: null,
      cycleBefore: null,
      profile: { goal: profile.goal, targetWeightKg: profile.targetWeightKg, weeklyRateKg: profile.weeklyRateKg, targetBodyFatPct: profile.targetBodyFatPct },
      targetPlanBefore: before ? stripPlan(before) : null,
      trainingDays: program.trainingDays ? [...program.trainingDays] : null,
      swaps: [],
      noteIds: [],
    };

    // Story 15 (Update goals): the cycle keeps going but the goal itself changes in place.
    const update = pc.event === 'manual' && !pc.restart;
    const carbOn = items.carbDays != null ? items.carbDays : program.carbDays !== false;
    if (items.carbDays != null) undo.carbDaysBefore = program.carbDays ?? null;

    // Calories and protein (Story 15: and fat, or the carb-days switch) → a new plan (append-only), effective today.
    let targetPlanId: number | null = null;
    if (items.kcal !== null || items.proteinG !== null || items.fatG != null || items.carbDays != null) {
      const kcal = items.kcal ?? before?.calories ?? null;
      const protein = items.proteinG ?? before?.proteinG ?? null;
      const planRateKg = Math.round((Math.abs(c.endWeightKg - c.startWeightKg) / weeks) * 100) / 100;
      const planTrainingDays = trainingDaysOrDefault(items.days ?? program.trainingDays).length;
      /**
       * Story 39 (G-A2): what the calculator would say for these same inputs, so the difference he
       * approved travels with the plan. Null when the profile is too incomplete to calculate at all.
       */
      const calibrationKcal = kcal === null ? null : calibrationFor(profile, today, c, planRateKg, planTrainingDays, kcal);
      if (kcal !== null && protein !== null) {
        const m = items.fatG != null ? macrosWithFat(kcal, protein, items.fatG) : items.kcal === null && items.proteinG === null && before ? { calories: before.calories, proteinG: before.proteinG, fatG: before.fatG, carbsG: before.carbsG } : macrosFor(kcal, protein, c.startWeightKg, profile.heightCm);
        targetPlanId = (await database.targetPlans.add({
          effectiveFrom: today,
          ...m,
          method: 'calculated',
          /**
           * Story 39 (G-A2): the whole snapshot, not a third of it.
           *
           * `reviewWeighIn` needs sex, age, height, activity level and training days to recalculate,
           * and gave up quietly when they were missing -- so after a plan from Update goals every
           * weigh-in stopped moving the calories, while the screen still said the targets "still fit".
           *
           * `calibrationKcal` carries the gap between the calories he approved and what the calculator
           * makes of the same inputs, so the next weigh-in keeps his number instead of snapping back to
           * the calculator's, and an earlier weekly correction is not thrown away.
           */
          inputsSnapshot: {
            source: 'goalPlan',
            carbDays: carbOn,
            planChangeId: id,
            goal: c.phase,
            weightKg: c.startWeightKg,
            targetWeightKg: c.phase === 'maintain' ? null : c.endWeightKg,
            weeklyRateKg: planRateKg,
            sex: profile.sex,
            ageYears: profile.birthDate ? ageOn(profile.birthDate, today) : null,
            heightCm: profile.heightCm,
            activityLevel: profile.activityLevel,
            trainingDaysPerWeek: planTrainingDays,
            bodyFatPct: profile.bodyFatPct ?? null,
            ...(calibrationKcal !== null ? { calibrationKcal } : {}),
          },
          // Story 12 update: training days +carbs, rest days −carbs (same week), on the days in force after Apply.
          weekdayOverrides: overridesFor(m, trainingDaysOrDefault(items.days ?? program.trainingDays), profile.sex, carbOn, refKg(c.startWeightKg, profile.heightCm)),
          createdAt: now,
        })) as number;
      }
    }
    const goal = { startWeightKg: c.startWeightKg, startBfPct: c.startBfPct, endWeightKg: c.endWeightKg, weeklyRatePct: c.weeklyRatePct, bfLinePct: c.bfLinePct, source: c.source === 'philip' ? ('philip' as const) : ('user' as const), targetPlanId, ...(c.weeks !== undefined ? { weeks: c.weeks } : {}), ...(c.deadline !== undefined ? { deadline: c.deadline } : {}) };

    let block = blockForCycle(current.index);
    let newIndex: number | null = null;
    if (pc.restart) {
      newIndex = nextCycleIndex(cycles, sessions);
      block = blockForCycle(newIndex);
      const { rows, snapshot } = progressionFor(await database.tmHistory.toArray(), sessions, current, newIndex);
      const tmIds: number[] = [];
      // Story 37: the bank rides on the row, so a cycle that earned part of a step keeps it.
      for (const r of rows) tmIds.push((await database.tmHistory.add({ lift: r.lift, tmKg: r.tmKg, effectiveCycle: newIndex, reason: r.reason, createdAt: now, bankKg: r.bankKg })) as number);
      await database.cycles.put({
        ...current,
        endedEarly: { at: now, reason: pc.event === 'reached' ? 'goal-reached' : 'restart' },
        ...(pc.event === 'reached' ? { reachedAt: today } : {}),
      });
      const next: CycleRecord = { index: newIndex, block, startedAt: now, phase: c.phase, tms: snapshot, goal, effort: effortForNewCycle(cycles, block, newIndex), ...(items.cardioMin !== null ? { cardioMin: items.cardioMin } : {}) };
      await database.cycles.put(next);
      undo.restart = { oldCycle: current.index, newCycle: newIndex, tmIds };
    } else {
      // Off track, same cycle: the goal stays; Philip's levers aim at it.
      // Story 15 (Update goals): the new goal and phase replace the old ones; the cycle and its logs stay.
      undo.cycleBefore = { index: current.index, goal: { ...current.goal }, cardioMin: current.cardioMin ?? null };
      if (update) undo.phaseBefore = current.phase;
      await database.cycles.put({
        ...current,
        ...(update ? { goal: { ...goal, targetPlanId: targetPlanId ?? current.goal.targetPlanId ?? null }, phase: c.phase } : {}),
        ...(items.cardioMin !== null ? { cardioMin: items.cardioMin } : {}),
      });
    }

    // 0.12.3: training maxes (main-lift weights follow) and accessory next weights. TM history stays append-only.
    let nextOverrides = program.nextOverrides;
    if (!pc.restart && items.tms?.length) {
      undo.tmsBefore = items.tms.map((x) => ({ lift: x.lift, kg: x.fromKg }));
      // Story 38: carry the bank onto the new row. The newest row for a lift holds it, so a row written
      // without one reads as an empty bank and a deliberate revision silently wiped earned progress.
      const tmsNow = await database.tmHistory.toArray();
      for (const x of items.tms) await database.tmHistory.add({ lift: x.lift, tmKg: x.toKg, effectiveCycle: current.index, reason: 'adjust', createdAt: now, bankKg: bankFor(tmsNow, x.lift, current.index) });
    }
    if (!pc.restart && items.loads?.length) {
      undo.nextOverridesBefore = program.nextOverrides ? program.nextOverrides.map((o) => ({ ...o })) : null;
      const list = [...(program.nextOverrides ?? [])];
      for (const x of items.loads) {
        const after = lastSessionIdFor(sessions, x.exerciseId);
        if (!after) continue;
        const i = list.findIndex((o) => o.exerciseId === x.exerciseId);
        const o = { exerciseId: x.exerciseId, afterSessionId: after, kg: x.toKg, reps: x.reps ?? null, sets: x.sets ?? null };
        if (i >= 0) list[i] = o;
        else list.push(o);
      }
      nextOverrides = list;
    }

    for (const s of items.swaps) {
      const key = slotKey(s.day, s.slot, block);
      undo.swaps.push({ slotKey: key, from: (await database.slotChoices.get(key))?.exerciseId ?? null });
      await database.slotChoices.put({ slotKey: key, exerciseId: s.exerciseId, chosenAt: now });
    }
    await database.trainingProgram.put({
      ...program,
      ...(newIndex !== null ? { currentCycle: newIndex } : {}),
      ...(items.days ? { trainingDays: [...items.days] } : {}),
      ...(nextOverrides ? { nextOverrides } : {}),
      ...(items.carbDays != null ? { carbDays: items.carbDays } : {}),
      updatedAt: now,
    });
    if (pc.restart || update) await database.profile.put({
      ...profile,
      goal: c.phase,
      targetWeightKg: c.phase === 'maintain' ? profile.targetWeightKg : r1(c.endWeightKg),
      weeklyRateKg: Math.round(((c.endWeightKg - c.startWeightKg) / weeks) * 100) / 100,
      ...(c.source === 'user' && c.bfLinePct !== null ? { targetBodyFatPct: c.bfLinePct } : {}),
    });
    const notes = [note, ...(pc.proposal?.remember ?? [])].filter((x): x is string => !!x);
    const have = new Set((await database.coachNotes.toArray()).map((n) => n.text.toLowerCase().trim()));
    for (const text of notes) {
      if (have.has(text.toLowerCase().trim())) continue;
      undo.noteIds.push((await database.coachNotes.add({ text, source: 'ask', sessionId: null, createdAt: now })) as number);
    }
    await database.planChanges.put({ ...pc, status: 'applied', accepted: items, undo, appliedAt: now });
    return newIndex;
  });
}

function stripPlan(p: TargetPlan): Omit<TargetPlan, 'id' | 'createdAt'> {
  const { id: _id, createdAt: _c, ...rest } = p;
  return rest;
}

/** Why Undo is (not) available right now. */
export function canUndo(pc: PlanChange, sessions: readonly { cycle: number }[], now: number): 'ok' | 'expired' | 'trained' | 'notApplied' {
  if (pc.status !== 'applied' || !pc.undo || pc.appliedAt === null) return 'notApplied';
  if (now - pc.appliedAt > UNDO_WINDOW_MS) return 'expired';
  if (pc.undo.restart && sessions.some((s) => s.cycle === pc.undo?.restart?.newCycle)) return 'trained';
  return 'ok';
}

export async function undoGoalPlan(id: number, today: YMD, database: PhilipDB = db): Promise<void> {
  const tables = [database.planChanges, database.cycles, database.trainingProgram, database.workoutSessions, database.profile, database.targetPlans, database.slotChoices, database.coachNotes, database.tmHistory];
  await database.transaction('rw', tables, async () => {
    const pc = await database.planChanges.get(id);
    const sessions = await database.workoutSessions.toArray();
    if (!pc || canUndo(pc, sessions, Date.now()) !== 'ok' || !pc.undo) throw new GoalApplyError('stale');
    const u = pc.undo;
    const now = Date.now();
    const program = await database.trainingProgram.get('me');
    const profile = await database.profile.get('me');
    if (u.restart) {
      await database.cycles.delete(u.restart.newCycle);
      const old = await database.cycles.get(u.restart.oldCycle);
      if (old) {
        const { endedEarly: _e, reachedAt: _r, ...rest } = old;
        await database.cycles.put(rest);
      }
    } else if (u.cycleBefore) {
      const cur = await database.cycles.get(u.cycleBefore.index);
      if (cur) {
        const { cardioMin: _c, ...rest } = cur;
        await database.cycles.put({ ...rest, goal: u.cycleBefore.goal, ...(u.phaseBefore ? { phase: u.phaseBefore } : {}), ...(u.cycleBefore.cardioMin !== null ? { cardioMin: u.cycleBefore.cardioMin } : {}) });
      }
    }
    for (const s of u.swaps) {
      if (s.from === null) await database.slotChoices.delete(s.slotKey);
      else await database.slotChoices.put({ slotKey: s.slotKey, exerciseId: s.from, chosenAt: now });
    }
    if (program) {
      const { trainingDays: _d, ...rest0 } = program;
      // Story 15: the carb-days switch goes back too (absent = on, as before Story 12's switch existed).
      const { carbDays: _cd, ...rest1 } = rest0;
      const rest = u.carbDaysBefore !== undefined ? { ...rest1, ...(u.carbDaysBefore !== null ? { carbDays: u.carbDaysBefore } : {}) } : rest0;
      await database.trainingProgram.put({
        ...rest,
        ...(u.trainingDays ? { trainingDays: [...u.trainingDays] } : {}),
        ...(u.restart ? { currentCycle: u.restart.oldCycle } : {}),
        ...(u.nextOverridesBefore !== undefined ? { nextOverrides: u.nextOverridesBefore ?? [] } : {}),
        updatedAt: now,
      });
    }
    if (profile) await database.profile.put({ ...profile, ...u.profile });
    if (u.targetPlanBefore && pc.accepted && (pc.accepted.kcal !== null || pc.accepted.proteinG !== null || pc.accepted.fatG != null || pc.accepted.carbDays != null)) {
      await database.targetPlans.add({ ...u.targetPlanBefore, effectiveFrom: today, createdAt: now });
    }
    if (u.noteIds.length) await database.coachNotes.bulkDelete(u.noteIds);
    // Story 38: an undo restores the weight and must not clear the bank with it. It carries the bank
    // forward rather than rewinding it; an exact pre-close bank would have to be stored on the undo row.
    const tmsUndo = (u.tmsBefore ?? []).length ? await database.tmHistory.toArray() : [];
    for (const t of u.tmsBefore ?? []) await database.tmHistory.add({ lift: t.lift, tmKg: t.kg, effectiveCycle: pc.cycle, reason: 'undo', createdAt: now, bankKg: bankFor(tmsUndo, t.lift, pc.cycle) });
    await database.planChanges.put({ ...pc, status: 'undone' });
  });
}

/**
 * Story 39 (G-A2): the gap between the calories he approved and what the calculator makes of the same
 * inputs. Stored on the plan so the next weigh-in recalculates around his number rather than snapping
 * back to the calculator's, which is how an approved plan and an earlier weekly correction were lost.
 * Null when the profile cannot be calculated from at all.
 */
function calibrationFor(
  profile: Profile,
  today: YMD,
  c: PlanChange['choice'],
  weeklyRateKg: number,
  trainingDaysPerWeek: number,
  approvedKcal: number,
): number | null {
  const ageYears = profile.birthDate ? ageOn(profile.birthDate, today) : null;
  if (!profile.sex || ageYears == null || !profile.heightCm || !profile.activityLevel) return null;
  try {
    const calc = calculateTargets({
      sex: profile.sex,
      ageYears,
      heightCm: profile.heightCm,
      weightKg: c.startWeightKg,
      activityLevel: profile.activityLevel,
      trainingDaysPerWeek,
      goal: c.phase,
      targetWeightKg: c.phase === 'maintain' ? null : c.endWeightKg,
      weeklyRateKg,
      bodyFatPct: profile.bodyFatPct ?? null,
      trainingYears: profile.trainingYears ?? null,
    });
    return Math.round(approvedKcal - calc.calories);
  } catch {
    // An input outside the calculator's range: no calibration rather than a wrong one.
    return null;
  }
}
