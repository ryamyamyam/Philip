/**
 * Story 18 (D-041): the workout projection behind Progress › Progress estimation and the CSV export.
 * Pure and read-only: it never writes tmHistory, cycles or target plans.
 *
 * - Past and running sessions come from `workoutSessions` (done = what he lifted, running = its frozen orders).
 * - Planned sessions are Philip's orders from the same `buildSession` (and injected load check) the session
 *   screen uses, on the dates `planDates` gives (one-week moves and day swaps included).
 * - Each later session assumes the one before was done as ordered: accessories climb one rep a session to
 *   the top of the range, then one weight step (double progression); bodyweight moves go reps → a set and
 *   never add load on their own. Deload sessions don't move anything.
 * - Past the current cycle the next cycle is projected with every lift hitting (TM + the phase step,
 *   next block, same phase) and flagged `projected`: the cycle briefing still sets the real numbers.
 */
import type { CycleRecord, TmRecord, TrainingProgram, WorkoutSession, YMD } from '../../db/types';
import { addDays } from '../date';
import { MAIN_EXERCISE, type ExerciseId } from './exercises';
import { blockForCycle, DAY_LIFT, DELOAD_WEEK, effortForNewCycle, effortOf, LIFTS, tmIncrement, type Block, type Day, type LiftId, type LoggedAccessorySet, type MainKind, type Phase, type Week } from './program';
import { tmsForCycle } from './progress';
import { bestQualifyingE1rm } from './e1rmPoints';
import { e1rmEpley, PB_LOADS } from '../playbook/rules';
import { buildSession, type PlannedExercise, type Prescribed, type SessionInput, type SessionSlot } from './session';
import { dropOffsFor, lastSessionIdFor, lastSetsFor } from './sessionLog';
import { dayOrderFor, isTrainingDate, planDates } from './schedule';
import { activeReentry, applyReentry } from './breaks';
import { forProgress } from './sessionLog';

export type SetKind = MainKind | 'accessory';

/** Consecutive identical sets, merged: `kg × reps × sets`. */
export interface SetGroup {
  kind: SetKind;
  /** kg on the bar, per hand (pair), added load (bodyweight) or assistance (assist). null = no number yet. */
  kg: number | null;
  reps: number;
  sets: number;
  /** AMRAP: at least `reps`. */
  plus: boolean;
  warmup: boolean;
  /** Reps are seconds. */
  timed: boolean;
}

export interface ProjectedExercise {
  slot: SessionSlot;
  exerciseId: string;
  groups: SetGroup[];
  /**
   * Story 21 (PB-8.1): estimated 1RM for Progress estimation's Est. 1RM view: done = his best qualifying
   * set; planned = the best ordered work set as if hit as ordered. null when nothing qualifies (timed,
   * bodyweight without load, a different machine, skipped).
   */
  e1rm?: number | null;
}

/** Story 21: `skipped` = a day he closed without training (shown as n/a). */
export type ProjectedStatus = 'done' | 'open' | 'planned' | 'projected' | 'skipped';

export interface ProjectedSession {
  date: YMD;
  cycle: number;
  block: Block;
  week: Week;
  day: Day;
  lift: LiftId;
  status: ProjectedStatus;
  deload: boolean;
  exercises: ProjectedExercise[];
  /** A training max is missing, so Philip has no numbers for this day. */
  needsTm: boolean;
}

export interface ProjectionInput {
  today: YMD;
  /** Inclusive date range. */
  from: YMD;
  to: YMD;
  program: TrainingProgram;
  cycles: readonly CycleRecord[];
  sessions: readonly WorkoutSession[];
  tmHistory: readonly TmRecord[];
  choices?: Readonly<Record<string, ExerciseId>>;
  bodyWeightKg?: number | null;
  /** The plausibility check (`playbook/loadContext.ts#sessionLoadCheck`), injected like the session screen does. */
  loadCheck?: SessionInput['loadCheck'];
}

/* ---------------- Set groups ---------------- */

const sameSet = (a: SetGroup, b: SetGroup) => a.kind === b.kind && a.kg === b.kg && a.reps === b.reps && a.plus === b.plus && a.timed === b.timed;

/** Merges consecutive identical sets (order kept). */
export function collapse(sets: readonly Omit<SetGroup, 'sets'>[]): SetGroup[] {
  const out: SetGroup[] = [];
  for (const s of sets) {
    const last = out[out.length - 1];
    if (last && sameSet(last, { ...s, sets: 1 })) last.sets += 1;
    else out.push({ ...s, sets: 1 });
  }
  return out;
}

/** Philip's orders as set groups (warm-ups included and marked). */
export function groupsFromPrescription(p: readonly Prescribed[]): SetGroup[] {
  return collapse(
    [...p]
      .sort((a, b) => a.order - b.order)
      .map((s) => ({
        kind: s.kind,
        kg: s.kg,
        reps: s.kind === 'accessory' ? (s.targetReps ?? s.repMax) : s.repMax,
        plus: s.kind === 'amrap',
        warmup: s.kind === 'warmup',
        timed: s.timed,
      })),
  );
}

/** Story 21 (PB-8.1): the e1RM an order asks for: its best qualifying work set done exactly as ordered. */
export function orderedE1rm(p: readonly Prescribed[]): number | null {
  let best = 0;
  for (const s of p) {
    if (s.kind === 'warmup' || s.timed || s.kg === null || s.kg <= 0) continue;
    if (s.kind !== 'amrap' && s.kind !== 'top' && s.rir > PB_LOADS.chartMaxRir) continue;
    const v = e1rmEpley(s.kg, s.targetReps ?? s.repMin, s.rir);
    if (v !== null) best = Math.max(best, v);
  }
  return best > 0 ? Math.round(best * 10) / 10 : null;
}

/** What he actually lifted in a finished session (done sets only, kinds from the orders). */
function groupsFromLog(ex: WorkoutSession['exercises'][number]): SetGroup[] {
  const kindOf = (order: number): Prescribed | undefined => ex.prescription.find((p) => p.order === order);
  return collapse(
    [...ex.actual]
      .filter((a) => a.done && a.reps !== null)
      .sort((a, b) => a.order - b.order)
      .map((a) => {
        const p = kindOf(a.order);
        const kind: SetKind = p?.kind ?? (ex.slot === 'main' ? 'main' : 'accessory');
        return { kind, kg: a.kg, reps: a.reps ?? 0, plus: false, warmup: kind === 'warmup', timed: !!p?.timed };
      }),
  );
}

/* ---------------- Projection ---------------- */

interface Ref {
  date: YMD;
  cycle: number;
  week: Week;
  day: Day;
}

const nextTrainingDate = (after: YMD, program: TrainingProgram): YMD => {
  let d = addDays(after, 1);
  for (let i = 0; i < 400 && !isTrainingDate(d, program.trainingDays, program.weekDays); i++) d = addDays(d, 1);
  return d;
};

/** Planned (week, day, date) refs from today up to `to`: the rest of this cycle, then later cycles. */
function plannedRefs(input: ProjectionInput, cycle: CycleRecord | null): Ref[] {
  const { program, sessions, today, to } = input;
  if (!cycle) return [];
  const out: Ref[] = planDates({
    today,
    trainingDays: program.trainingDays ?? null,
    sessions,
    cycle: cycle.index,
    weekDays: program.weekDays ?? null,
    order: program,
    breaks: cycle.breaks ?? [],
  }).map((p) => ({ date: p.date, cycle: cycle.index, week: p.week, day: p.day }));
  // Later cycles: every session, on the usual training days after the last planned one.
  let last: YMD | null = out.at(-1)?.date ?? null;
  let c = cycle.index;
  while ((last ?? today) <= to) {
    c += 1;
    let date: YMD;
    if (last === null) {
      const todayFree = !sessions.some((s) => s.date === today && s.status !== 'skipped') && isTrainingDate(today, program.trainingDays, program.weekDays);
      date = todayFree ? today : nextTrainingDate(today, program);
    } else date = nextTrainingDate(last, program);
    for (const week of [1, 2, 3, 4] as const) {
      for (const day of dayOrderFor(program, c, week)) {
        out.push({ date, cycle: c, week, day });
        last = date;
        date = nextTrainingDate(date, program);
      }
    }
    if (c - cycle.index > 3) break; // a 4-week window never needs more
  }
  return out.filter((r) => r.date <= to);
}

/**
 * Every workout from `from` to `to`: logged ones as lifted, today's running one as frozen, then
 * Philip's orders projected forward (see the module comment). Sorted by date.
 */
export function projectSessions(input: ProjectionInput): ProjectedSession[] {
  const { program, sessions, tmHistory, from, to } = input;
  const cycle = input.cycles.find((c) => c.index === program.currentCycle) ?? null;
  const out: ProjectedSession[] = [];

  // 1. What's in the log.
  for (const s of sessions) {
    if (s.date < from || s.date > to) continue;
    if (s.status === 'skipped') {
      // Story 21: a day he skipped shows as n/a. A deload skipped by PB-9.2 (Story 20) isn't a missed day.
      if (s.skipReason === 'deload') continue;
      const lift = DAY_LIFT[s.day];
      const ids = s.exercises.length ? s.exercises.map((e) => ({ slot: e.slot, exerciseId: e.exerciseId })) : [{ slot: 'main' as const, exerciseId: s.block === 'D' && s.week !== DELOAD_WEEK ? MAIN_EXERCISE[lift].control : MAIN_EXERCISE[lift].normal }];
      out.push({ date: s.date, cycle: s.cycle, block: s.block, week: s.week, day: s.day, lift, status: 'skipped', deload: s.week === DELOAD_WEEK, needsTm: false, exercises: ids.map((e) => ({ ...e, groups: [] })) });
      continue;
    }
    out.push({
      date: s.date,
      cycle: s.cycle,
      block: s.block,
      week: s.week,
      day: s.day,
      lift: DAY_LIFT[s.day],
      status: s.status === 'done' ? 'done' : 'open',
      deload: s.week === DELOAD_WEEK,
      needsTm: false,
      exercises: s.exercises
        .filter((e) => !e.skipped)
        .map((e) => {
          // Story 23 (PB-8.6): a calibrated machine reads in his usual numbers; an uncalibrated one has no e1RM.
          const u = forProgress(e);
          return {
            slot: e.slot,
            exerciseId: e.exerciseId,
            groups: s.status === 'done' ? groupsFromLog(u ?? e) : groupsFromPrescription((u ?? e).prescription),
            e1rm: !u ? null : s.status === 'done' ? bestQualifyingE1rm(u) : orderedE1rm(u.prescription),
          };
        })
        .filter((e) => e.groups.length > 0 || s.status !== 'done'),
    });
  }

  // 2. Planned and projected sessions.
  const running = new Set(sessions.filter((s) => s.status === 'in_progress').map((s) => `${s.cycle}-${s.week}-${s.day}`));
  const refs = plannedRefs(input, cycle).filter((r) => !running.has(`${r.cycle}-${r.week}-${r.day}`));
  if (!cycle || refs.length === 0) return sortByDate(out);

  const phase: Phase = cycle.phase;
  const baseTms = tmsForCycle(tmHistory, cycle.index);
  // Story 20 (PB-9.2): after a skipped deload the first step goes only to the lifts that earned it.
  const skip = cycle.deloadCall?.choice === 'skip' ? cycle.deloadCall : null;
  const tmsFor = (c: number): Record<LiftId, number | null> => {
    const steps = c - cycle.index;
    const r = { ...baseTms };
    for (const l of LIFTS) {
      const n = skip && steps > 0 && !skip.stepLifts.includes(l) ? steps - 1 : steps;
      if (r[l] !== null) r[l] = (r[l] ?? 0) + n * tmIncrement(l, phase);
    }
    return r;
  };
  const sim = new Map<string, LoggedAccessorySet[]>();
  const usedOverride = new Set<string>();
  // Story 19 (PB-9.1): the re-entry after time away covers the next few planned sessions.
  const reentry = activeReentry(cycle.breaks, sessions, input.today);
  let reentryLeft = reentry?.left ?? 0;

  for (const r of refs) {
    const tms = tmsFor(r.cycle);
    const block = blockForCycle(r.cycle);
    const lift = DAY_LIFT[r.day];
    const base = {
      date: r.date,
      cycle: r.cycle,
      block,
      week: r.week,
      day: r.day,
      lift,
      status: (r.cycle === cycle.index ? 'planned' : 'projected') as ProjectedStatus,
      deload: r.week === DELOAD_WEEK,
    };
    if (LIFTS.some((l) => tms[l] === null)) {
      if (r.date >= from) out.push({ ...base, exercises: [], needsTm: true });
      continue;
    }
    const built = buildSession({
      cycle: r.cycle,
      week: r.week,
      day: r.day,
      phase,
      tms: { squat: tms.squat ?? 0, bench: tms.bench ?? 0, rdl: tms.rdl ?? 0, ohp: tms.ohp ?? 0 },
      ...(input.choices ? { choices: input.choices } : {}),
      lastSets: (id) => sim.get(id) ?? lastSetsFor(sessions, id),
      dropOffs: (id) => (sim.has(id) ? 0 : dropOffsFor(sessions, id)),
      bar: program.bar,
      weightUnit: program.weightUnit,
      restBonusSec: r.cycle === cycle.index ? (cycle.restBonusSec ?? 0) : 0,
      // Story 25 (PB-4.11): this cycle's main-lift table; later cycles start on the corrected tables.
      effort: r.cycle === cycle.index ? effortOf(cycle) : effortForNewCycle(input.cycles, block, r.cycle),
      bodyWeightKg: input.bodyWeightKg ?? null,
      ...(program.availability ? { budgetMin: program.availability.strengthMin } : {}),
      ...(input.loadCheck ? { loadCheck: input.loadCheck } : {}),
      // Story 7: a report's next-time order applies to the exercise's next session only.
      override: (id) => {
        if (sim.has(id) || usedOverride.has(id)) return null;
        const o = program.nextOverrides?.find((x) => x.exerciseId === id);
        return o && lastSessionIdFor(sessions, id) === o.afterSessionId ? o : null;
      },
    });
    const plan = reentry && reentryLeft > 0 && r.cycle === cycle.index ? applyReentry(built, reentry, program.weightUnit) : built;
    if (plan !== built) reentryLeft -= 1;
    if (!base.deload) for (const e of plan.exercises) if (e.slot !== 'main') remember(sim, usedOverride, e);
    if (r.date >= from) {
      out.push({
        ...base,
        needsTm: false,
        exercises: plan.exercises.map((e) => ({ slot: e.slot, exerciseId: e.exerciseId, groups: groupsFromPrescription(e.prescription), e1rm: orderedE1rm(e.prescription) })),
      });
    }
  }
  return sortByDate(out);
}

/** "Done as ordered": the next session's progression reads these sets. */
function remember(sim: Map<string, LoggedAccessorySet[]>, used: Set<string>, e: PlannedExercise): void {
  used.add(e.exerciseId);
  sim.set(
    e.exerciseId,
    e.prescription.map((p) => ({ kg: p.kg, reps: p.targetReps ?? p.repMax, done: true })),
  );
}

function sortByDate(list: ProjectedSession[]): ProjectedSession[] {
  return list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.day - b.day));
}
