/**
 * Story 19 (D-042, PB-9.1): writes for Time away. Breaks live on the running cycle (`breaks`, optional;
 * backups stay schemaVersion 1). TM changes are appended to tmHistory, never edited; Undo (24 h) appends
 * the old TMs back with reason 'undo'.
 */
import { db, newId, type PhilipDB } from './db';
import type { CycleRecord, TmRecord, WorkoutSession, YMD } from './types';
import { addDays, daysBetween, todayYmd, toYmd } from '../lib/date';
import { blockForCycle, DAY_LIFT, LIFTS, workSets, type Day, type LiftId, type Week } from '../lib/training/program';
import { tmsForCycle } from '../lib/training/progress';
import { loadFor } from '../lib/training/plates';
import { barAt } from '../lib/training/machines';
import { PB_BREAK } from '../lib/playbook/rules';
import { planDates, trainingDaysOrDefault } from '../lib/training/schedule';
import { breakDays, doneSince, pb9For, shiftedDeadline, trainingDatesIn, UNDO_MS, type BreakActivity, type BreakChoice, type BreakRange, type CycleBreak } from '../lib/training/breaks';

export interface BreakInput extends BreakRange {
  activity: BreakActivity;
  choice: BreakChoice;
}

/** What confirming would do (the sheet's preview); also used by `logBreak`. */
export interface BreakPreview {
  days: number;
  tier: CycleBreak['tier'];
  reentry: CycleBreak['reentry'];
  tmPct: number | null;
  deadlineFrom: YMD | null;
  deadlineTo: YMD | null;
  /** Sessions "Keep my dates" would close. */
  skipCount: number;
  /** The last planned workout (goal day) after the change. */
  goalDayFrom: YMD | null;
  goalDayTo: YMD | null;
  /**
   * Story 39 (W-B11): the top work set of the first workout back, already cut by the re-entry's load
   * share, so he can see what coming back costs before he agrees to it. Null when there is no re-entry
   * or no training max to work it out from.
   */
  reentryTopKg: number | null;
  /**
   * Story 20 (D-043): workouts done after the break (he was already back). When > 0 the re-entry and any
   * TM change count as done, and only "Shift everything" is offered (Keep my dates would close upcoming
   * sessions, not the missed ones).
   */
  back: number;
}

async function current(database: PhilipDB) {
  const program = await database.trainingProgram.get('me');
  if (!program || program.currentCycle < 1) return null;
  const cycle = await database.cycles.where('index').equals(program.currentCycle).first();
  if (!cycle) return null;
  const sessions = await database.workoutSessions.toArray();
  // Story 39 (W-B11): the training maxes, to show the first workout back at its lighter weight.
  const tms = tmsForCycle(await database.tmHistory.toArray(), program.currentCycle);
  return { program, cycle, sessions, tms };
}

type Ctx = NonNullable<Awaited<ReturnType<typeof current>>>;

function skippedRefs(ctx: Ctx, r: BreakRange, today: YMD) {
  const { program, cycle, sessions } = ctx;
  const base = { trainingDays: program.trainingDays ?? null, sessions, cycle: cycle.index, weekDays: program.weekDays ?? null, order: program, breaks: cycle.breaks ?? [] };
  /**
   * Story 39 (W-B8): the workout he has open is not a workout he skipped. "Keep my dates" wrote a
   * skipped row on every training date in the range, today's included, so confirming a break while a
   * session was open marked that very session's day as missed under him.
   */
  const openDate = sessions.find((x) => x.status === 'in_progress')?.date ?? null;
  const notOpen = <T extends { date: YMD }>(ps: T[]) => (openDate === null ? ps : ps.filter((p) => p.date !== openDate));
  if (r.end < today) {
    // Past: the sessions he would have done are the next ones in line, on the training days he missed.
    const dates = trainingDatesIn(r, program.trainingDays, program.weekDays);
    return notOpen(planDates({ ...base, today }).slice(0, dates.length).map((p, i) => ({ ...p, date: dates[i] ?? p.date })));
  }
  return notOpen(planDates({ ...base, today }).filter((p) => p.date >= r.start && p.date <= r.end));
}

/**
 * Story 39 (W-B11): the heaviest work set of the next planned workout, cut by the re-entry's load share
 * and rounded to what he can actually load. `after` is the plan as it would stand once the break is in.
 */
function reentryTop(ctx: Ctx, after: readonly { week: Week; day: Day }[], pb: { weeks: number; loadPct: number }, back: number): number | null {
  if (pb.weeks === 0 || back > 0) return null;
  const first = after[0];
  if (!first) return null;
  const lift = DAY_LIFT[first.day];
  const tm = ctx.tms[lift];
  if (!tm) return null;
  const top = Math.max(0, ...workSets(blockForCycle(ctx.cycle.index), first.week, lift).map((s) => s.pct));
  if (top === 0) return null;
  return loadFor(tm * top * pb.loadPct, barAt(ctx.program.bar, null)).totalKg;
}

function previewFor(ctx: Ctx, raw: BreakInput, today: YMD): BreakPreview {
  const { program, cycle, sessions } = ctx;
  const back = raw.end < today ? doneSince(raw.end, sessions, today) : 0;
  const input: BreakInput = back > 0 ? { ...raw, choice: 'shift' } : raw;
  const days = breakDays(input);
  const pb = pb9For(days, input.activity);
  const perWeek = trainingDaysOrDefault(program.trainingDays).length;
  const skips = skippedRefs(ctx, input, today);
  const deadline = cycle.goal.deadline ?? null;
  const base = { trainingDays: program.trainingDays ?? null, cycle: cycle.index, weekDays: program.weekDays ?? null, order: program };
  const goalBefore = planDates({ ...base, sessions, today, breaks: cycle.breaks ?? [] }).at(-1)?.date ?? null;
  const fakeSkipped = skips.map((p) => ({ cycle: cycle.index, week: p.week, day: p.day, status: 'skipped', date: p.date }) as WorkoutSession);
  const after = planDates({ ...base, sessions: input.choice === 'keep' ? [...sessions, ...fakeSkipped] : sessions, today, breaks: [...(cycle.breaks ?? []), input] });
  return {
    days,
    tier: pb.tier,
    reentry: pb.weeks > 0 && back === 0 ? { sessions: pb.weeks * perWeek, loadPct: pb.loadPct, volume: pb.volume } : null,
    tmPct: back === 0 ? pb.tmPct : null,
    deadlineFrom: deadline,
    deadlineTo: input.choice === 'shift' ? shiftedDeadline(deadline, input) : deadline,
    skipCount: skips.length,
    reentryTopKg: reentryTop(ctx, after, pb, back),
    goalDayFrom: goalBefore,
    goalDayTo: after.at(-1)?.date ?? null,
    back,
  };
}

export async function previewBreak(input: BreakInput, database: PhilipDB = db, today: YMD = todayYmd()): Promise<BreakPreview | null> {
  const ctx = await current(database);
  return ctx ? previewFor(ctx, input, today) : null;
}

/** Confirms a break: writes it on the cycle and applies the chosen schedule change and PB-9.1. */
export async function logBreak(raw: BreakInput, database: PhilipDB = db, today: YMD = todayYmd(), now = Date.now()): Promise<CycleBreak | null> {
  return database.transaction('rw', [database.trainingProgram, database.cycles, database.workoutSessions, database.tmHistory], async () => {
    const ctx = await current(database);
    if (!ctx) return null;
    const { cycle } = ctx;
    const p = previewFor(ctx, raw, today);
    // Story 20: already back → shift only (the preview forced it too).
    const input: BreakInput = p.back > 0 ? { ...raw, choice: 'shift' } : raw;
    const skippedIds: string[] = [];
    if (input.choice === 'keep') {
      for (const r of skippedRefs(ctx, input, today)) {
        const id = newId();
        skippedIds.push(id);
        await database.workoutSessions.put({
          id,
          date: r.date,
          cycle: cycle.index,
          block: blockForCycle(cycle.index),
          week: r.week,
          day: r.day,
          status: 'skipped',
          estMinutes: 0,
          startedAt: now,
          finishedAt: now,
          exercises: [],
        });
      }
    }
    const tmBefore: CycleBreak['undo']['tmBefore'] = [];
    /**
     * Story 39 (W-A5): a break that has not finished yet does not touch the training maxes now. The
     * cut it earns is held on the record and applied by `applyDueBreaks` once the break is over, so the
     * workouts he still has to do before leaving are ordered at full weight.
     */
    const cutDue = p.tmPct !== null && input.end < today;
    if (p.tmPct !== null && cutDue) {
      const tms = tmsForCycle(await database.tmHistory.toArray(), cycle.index);
      for (const lift of LIFTS) {
        const tm = tms[lift];
        if (tm === null) continue;
        tmBefore.push({ lift, tmKg: tm });
        await database.tmHistory.add({ lift, tmKg: Math.round(tm * p.tmPct * 2) / 2, effectiveCycle: cycle.index, reason: 'adjust', createdAt: now } as TmRecord);
      }
    }
    const rec: CycleBreak = {
      start: input.start,
      end: input.end,
      activity: input.activity,
      choice: input.choice,
      tier: p.tier,
      reentry: p.reentry,
      ...(p.back > 0 ? { confessed: { back: p.back } } : {}),
      createdAt: now,
      ...(p.tmPct !== null && !cutDue ? { pendingTmPct: p.tmPct } : {}),
      undo: {
        deadline: cycle.goal.deadline ?? null,
        skippedIds,
        tmBefore,
        // Story 39 (W-A6): what this break itself changed, so Undo can subtract exactly that.
        ...(input.choice === 'shift' && p.deadlineTo && cycle.goal.deadline ? { shiftDays: daysBetween(cycle.goal.deadline, p.deadlineTo) } : {}),
        ...(p.tmPct !== null && cutDue ? { tmPct: p.tmPct } : {}),
      },
    };
    const goal = input.choice === 'shift' && p.deadlineTo ? { ...cycle.goal, deadline: p.deadlineTo } : cycle.goal;
    await database.cycles.put({ ...cycle, goal, breaks: [...(cycle.breaks ?? []), rec].sort((a, b) => (a.start < b.start ? -1 : 1)) } as CycleRecord);
    return rec;
  });
}

/** Undo within 24 h of confirming: removes the break and puts back what it changed. */
export async function undoBreak(createdAt: number, database: PhilipDB = db, now = Date.now()): Promise<boolean> {
  if (now - createdAt > UNDO_MS) return false;
  return database.transaction('rw', [database.trainingProgram, database.cycles, database.workoutSessions, database.tmHistory], async () => {
    const ctx = await current(database);
    const b = ctx?.cycle.breaks?.find((x) => x.createdAt === createdAt);
    if (!ctx || !b) return false;
    for (const id of b.undo.skippedIds) {
      const s = await database.workoutSessions.get(id);
      if (s && s.status === 'skipped' && s.exercises.length === 0) await database.workoutSessions.delete(id);
    }
    /**
     * Story 39 (W-A6): put back what this break took, not the number it found. Writing the stored
     * training max outright undid a newer break's cut along with this one's.
     */
    const tms = tmsForCycle(await database.tmHistory.toArray(), ctx.cycle.index);
    for (const t of b.undo.tmBefore) {
      const lift = t.lift as LiftId;
      const pct = b.undo.tmPct;
      const current = tms[lift];
      const tmKg =
        pct != null && current !== null && current !== undefined
          ? Math.round((current + (t.tmKg - Math.round(t.tmKg * pct * 2) / 2)) * 100) / 100
          : t.tmKg;
      await database.tmHistory.add({ lift, tmKg, effectiveCycle: ctx.cycle.index, reason: 'undo', createdAt: now } as TmRecord);
    }
    /**
     * Story 39 (W-A6): the deadline moves back by this break's own days. Restoring the date it found
     * threw away a later break's shift -- undoing a week in March undid a week in May with it.
     */
    const shifted =
      b.choice === 'shift' && b.undo.shiftDays != null && ctx.cycle.goal.deadline
        ? addDays(ctx.cycle.goal.deadline, -b.undo.shiftDays)
        : b.undo.deadline;
    const goal = b.choice === 'shift' ? { ...ctx.cycle.goal, ...(shifted ? { deadline: shifted } : {}) } : ctx.cycle.goal;
    await database.cycles.put({ ...ctx.cycle, goal, breaks: (ctx.cycle.breaks ?? []).filter((x) => x.createdAt !== createdAt) });
    return true;
  });
}

/**
 * Story 39 (W-A5): applies the training-max cut of every break that has now finished.
 *
 * A break logged ahead of a trip keeps its cut on the record (`pendingTmPct`) so the workouts before
 * the trip stay at full weight. This is what finally applies it, and it is called when the workout
 * screen opens. Idempotent: the pending mark is cleared in the same write.
 */
export async function applyDueBreaks(database: PhilipDB = db, today: YMD = todayYmd(), now = Date.now()): Promise<number> {
  return database.transaction('rw', [database.trainingProgram, database.cycles, database.workoutSessions, database.tmHistory], async () => {
    const ctx = await current(database);
    if (!ctx) return 0;
    const breaks = ctx.cycle.breaks ?? [];
    const due = breaks.filter((b) => b.pendingTmPct != null && b.end < today);
    if (due.length === 0) return 0;
    const next = [...breaks];
    for (const b of due) {
      const pct = b.pendingTmPct!;
      const tms = tmsForCycle(await database.tmHistory.toArray(), ctx.cycle.index);
      const tmBefore: CycleBreak['undo']['tmBefore'] = [];
      for (const lift of LIFTS) {
        const tm = tms[lift];
        if (tm === null) continue;
        tmBefore.push({ lift, tmKg: tm });
        await database.tmHistory.add({ lift, tmKg: Math.round(tm * pct * 2) / 2, effectiveCycle: ctx.cycle.index, reason: 'adjust', createdAt: now } as TmRecord);
      }
      const i = next.findIndex((x) => x.createdAt === b.createdAt);
      if (i >= 0) {
        const { pendingTmPct: _p, ...rest } = next[i]!;
        void _p;
        next[i] = { ...rest, undo: { ...rest.undo, tmBefore, tmPct: pct } };
      }
    }
    await database.cycles.put({ ...ctx.cycle, breaks: next });
    return due.length;
  });
}

/** "No" to "Were you away?": not asked again for a gap starting that day (Story 20: every gap is remembered). */
export async function dismissGap(from: YMD, database: PhilipDB = db, today: YMD = todayYmd()): Promise<void> {
  const ctx = await current(database);
  if (!ctx) return;
  const all = [...new Set([...(ctx.cycle.breakAskDismissedAll ?? []), from])].sort();
  /**
   * Story 39 (W-C1): a gap waved away while it was still short earns one further ask when it reaches
   * `askAgainDays`. A "No" given once it is already long is his final answer, and takes that
   * entitlement away again.
   */
  const longNow = breakDays({ start: from, end: addDays(today, -1) }) >= PB_BREAK.askAgainDays;
  const prev = ctx.cycle.breakAskAgain ?? [];
  const again = longNow ? prev.filter((d) => d !== from) : [...new Set([...prev, from])].sort();
  await database.cycles.put({ ...ctx.cycle, breakAskDismissed: from, breakAskDismissedAll: all, breakAskAgain: again });
}

export const cycleStartYmd = (c: CycleRecord): YMD => toYmd(new Date(c.startedAt));
