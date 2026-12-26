/**
 * Turning Philip's orders into a stored session, and reading the owner's log back (T-013). Pure.
 * Orders (`prescription`) are copied once at creation and never changed here; only `actual`,
 * notes, swaps and status move.
 */
import type { ActualSet, SessionExercise, WorkoutSession } from '../../db/types';
import { exerciseInfo, MAIN_EXERCISE, type ExerciseId, type ExerciseInfo } from './exercises';
import { epley, EPLEY_MAX_REPS, isKeySet, LIFTS, type LiftId, type LoggedAccessorySet } from './program';
import type { PlannedExercise, PlannedSession, Prescribed } from './session';
import { applyOrder, mainAfterWork } from './order';
import { plannedCardio } from './cardio';
import { estRir, isHardRir, orderRir, PB_EFFORT, PB_HARD, PB_SUPERSET } from '../playbook/rules';
import { setRir } from '../playbook/effort';
import { pairIndexes } from './movers';

export const emptyActual = (p: Prescribed): ActualSet => ({
  order: p.order,
  kg: null,
  reps: null,
  done: false,
  pain: false,
  copiedFromOrder: false,
});

export function toSessionExercise(e: PlannedExercise): SessionExercise {
  return {
    slot: e.slot,
    exerciseId: e.exerciseId,
    swappedFrom: null,
    note: '',
    prescription: e.prescription,
    actual: e.prescription.map(emptyActual),
  };
}

export interface CreateOptions {
  /** The owner's remembered order for this day (Story 7). Main lift stays first. */
  order?: readonly string[] | null;
  /** Treadmill speed unit for the cardio log. */
  speedUnit?: 'mph' | 'kmh' | 'level';
  /** Story 11: the cycle's cardio minutes (absent = the phase default). */
  cardioMin?: number | null;
  /** Story 24 (PB-5.7): exercise pairs that were split this cycle (from `splitPairs`). */
  split?: ReadonlySet<string>;
}

/**
 * Story 24 (PB-5.7): pairs neighbouring accessories (in his order) as supersets. Main lifts, entries that
 * carry the rest of a swapped slot and exercises he split today stay single; so do pairs split earlier
 * this cycle. Earlier pairings are recomputed (after a reorder or a swap).
 */
export function pairUp(exercises: readonly SessionExercise[], split: ReadonlySet<string> = new Set()): SessionExercise[] {
  const out = exercises.map(({ pairWith: _p, ...e }) => e as SessionExercise);
  const ids = out.map((e) => (e.slot === 'main' || e.continues || e.single || e.skipped || e.endedEarly ? null : e.exerciseId));
  const idx = pairIndexes(ids, (i) => (i + 1 < ids.length ? split.has(pairKey(ids[i] ?? '', ids[i + 1] ?? '')) : false));
  idx.forEach((j, i) => {
    if (j >= 0) out[i] = { ...out[i]!, pairWith: out[j]!.slot };
  });
  return out;
}

export const pairKey = (a: string, b: string): string => `${a}|${b}`;

/** Story 24: this exercise's superset partner in a session (or null), and whether it goes first. */
export function partnerOf(session: Pick<WorkoutSession, 'exercises'>, i: number): { j: number; first: boolean } | null {
  const ex = session.exercises[i];
  if (!ex?.pairWith || ex.single) return null;
  const j = session.exercises.findIndex((e, k) => k !== i && e.slot === ex.pairWith && !e.continues && e.pairWith === ex.slot);
  return j < 0 ? null : { j, first: i < j };
}

/**
 * Story 24 (PB-5.7): pairs to keep apart this cycle. A pair splits when the first exercise lost more than
 * `PB_SUPERSET.splitReps` reps from round 1 to round 2 in a session where they ran together.
 */
export function splitPairs(sessions: readonly WorkoutSession[], cycle: number): Set<string> {
  const out = new Set<string>();
  for (const s of sessions) {
    if (s.status !== 'done' || s.cycle !== cycle) continue;
    s.exercises.forEach((e, i) => {
      const p = partnerOf(s, i);
      if (!p?.first) return;
      const reps = hardReps(e);
      if (reps.length >= 2 && reps[1]! < reps[0]! - PB_SUPERSET.splitReps) out.add(pairKey(e.exerciseId, s.exercises[p.j]!.exerciseId));
    });
  }
  return out;
}

/** A new in-progress session from Philip's plan for the day, with the cardio finisher (Story 7). */
export function createSession(plan: PlannedSession, id: string, date: string, now: number, opts: CreateOptions = {}): WorkoutSession {
  return {
    id,
    date,
    cycle: plan.cycle,
    block: plan.block,
    week: plan.week,
    day: plan.day,
    status: 'in_progress',
    estMinutes: plan.estMinutes,
    startedAt: now,
    finishedAt: null,
    exercises: pairUp(applyOrder(plan.exercises.map(toSessionExercise), opts.order), opts.split),
    cardio: plannedCardio(plan.phase, opts.speedUnit, opts.cardioMin),
  };
}

/** "As ordered": copies the order into the log. Not offered for + sets or orders with no weight yet (bodyweight moves excepted). */
export function canCopyOrder(p: Prescribed, bodyweight = false): boolean {
  return p.kind !== 'amrap' && (p.kg !== null || bodyweight || isBodyweightOrder(p));
}
const isBodyweightOrder = (p: Prescribed) => p.kind === 'accessory' && p.kg === null && p.repMin === p.repMax;

export function copyOrder(p: Prescribed, a: ActualSet): ActualSet {
  return { ...a, kg: p.kg, reps: p.targetReps ?? p.repMax, done: true, copiedFromOrder: true };
}

/**
 * A set counts as done only with actual reps, and a weight unless it's a bodyweight move.
 * Editing a copied set clears the "copied" flag (the log is now the owner's own numbers).
 */
export function canMarkDone(a: ActualSet, bodyweight: boolean): boolean {
  return a.reps !== null && a.reps > 0 && (bodyweight || (a.kg !== null && a.kg > 0));
}

/** The lift a main-lift exercise belongs to (block D variants included), or null for accessories. */
export function liftOf(exerciseId: string): LiftId | null {
  for (const lift of LIFTS) {
    const m = MAIN_EXERCISE[lift];
    if (m.normal === exerciseId || m.control === exerciseId) return lift;
  }
  return null;
}

/** The most recent logged sets for an exercise in earlier finished sessions (drives double progression). */
/*
 * Story 23 (PB-8.6): progress reads every log in his usual numbers. A calibrated machine's sets are
 * divided by its ratio; an uncalibrated machine stays out, as Story 19 did for every other machine.
 */
export function forProgress(ex: SessionExercise): SessionExercise | null {
  if (!ex.otherMachine) return ex;
  const r = ex.machineRatio;
  if (!r || !(r > 0)) return null;
  const back = (kg: number | null) => (kg === null ? null : kg / r);
  const usual: SessionExercise = {
    ...ex,
    actual: ex.actual.map((a) => ({ ...a, kg: back(a.kg) })),
    prescription: ex.prescription.map((p) => ({ ...p, kg: back(p.kg) })),
  };
  delete usual.otherMachine;
  return usual;
}


/** Story 19 (OBS-87398C): a log counts toward progression unless it was done on a different machine (Story 23: an uncalibrated one). */
export const countsForProgress = (ex: SessionExercise): boolean => forProgress(ex) !== null;

export function lastSetsFor(sessions: readonly WorkoutSession[], id: ExerciseId): LoggedAccessorySet[] | null {
  const done = sessions
    .filter((s) => s.status === 'done')
    .sort((a, b) => (b.finishedAt ?? b.startedAt) - (a.finishedAt ?? a.startedAt));
  for (const s of done) {
    const ex = s.exercises.map(forProgress).find((e) => e && e.exerciseId === id);
    if (ex && ex.actual.some((a) => a.done)) return ex.actual.map((a) => ({ kg: a.kg, reps: a.reps, done: a.done }));
  }
  return null;
}

/**
 * Story 24 (PB-4.10): a logged exercise "dropped off" when a later work set fell more than
 * `PB_HARD.dropReps` reps below its first work set. Counts the drop-offs in a row in its latest logs
 * (newest first), up to `PB_HARD.setCutAfter`.
 */
export function dropOffsFor(sessions: readonly WorkoutSession[], id: string): number {
  const done = sessions
    .filter((s) => s.status === 'done')
    .sort((a, b) => (b.finishedAt ?? b.startedAt) - (a.finishedAt ?? a.startedAt));
  let n = 0;
  for (const s of done) {
    const ex = s.exercises.map(forProgress).find((e) => e && e.exerciseId === id);
    const reps = ex ? hardReps(ex) : [];
    if (reps.length === 0) continue;
    if (!droppedOff(reps)) break;
    if (++n >= PB_HARD.setCutAfter) break;
  }
  return n;
}

/** Reps of the done work sets, in order (warm-ups and timed holds left out). */
export function hardReps(ex: SessionExercise): number[] {
  return ex.prescription
    .filter((p) => p.kind !== 'warmup' && !p.timed)
    .map((p) => ex.actual.find((a) => a.order === p.order))
    .filter((a): a is NonNullable<typeof a> => !!a && a.done && a.reps !== null)
    .map((a) => a.reps as number);
}

export const droppedOff = (reps: readonly number[]): boolean => reps.slice(1).some((r) => r < reps[0]! - PB_HARD.dropReps);

/** PB-4.10: work sets that count as hard (within `dropReps` of the first). */
export const hardSetCount = (reps: readonly number[]): number => reps.filter((r) => r >= reps[0]! - PB_HARD.dropReps).length;

/**
 * Story 25 (PB-4.12): how hard a done work set was. `logged` = the RIR he tapped (measured). Otherwise an
 * estimate: the order's RIR (less reps beyond it), and for main-lift sets with a share of TM never less
 * than PB-4.11's estimate from the load itself, so an old order labelled "RIR 2" at 58 % of 1RM reads as
 * the easy set it was. `rir` is whole reps, 0–5 (5 = five or more).
 */
export interface SetEffort {
  order: number;
  rir: number;
  source: 'logged' | 'estimated';
  hard: boolean;
}

/** PB-4.11: Block D's pause and tempo variants are measured against a lighter 1RM. */
export const variantShareOf = (exerciseId: string): number => (LIFTS.some((l) => MAIN_EXERCISE[l].control === exerciseId) ? PB_EFFORT.controlShare : 1);

/** Story 25: the effort of each done work set of one exercise (warm-ups and timed holds left out). */
export function exerciseEfforts(ex: Pick<SessionExercise, 'exerciseId' | 'prescription' | 'actual'>): SetEffort[] {
  const out: SetEffort[] = [];
  const variant = variantShareOf(ex.exerciseId);
  let before = 0;
  for (const p of ex.prescription) {
    if (p.kind === 'warmup' || p.timed) continue;
    const a = ex.actual.find((x) => x.order === p.order);
    const i = before++;
    if (!a || !a.done || a.reps === null) continue;
    let rir: number;
    let source: SetEffort['source'] = 'estimated';
    if (a.rir !== undefined) {
      rir = orderRir(a.rir);
      source = 'logged';
    } else {
      rir = setRir(p, a.reps);
      if (p.kind !== 'accessory' && p.kind !== 'amrap' && p.pct !== null && p.pct > 0) rir = Math.max(rir, estRir(p.pct, a.reps, i, variant));
      rir = orderRir(rir);
    }
    out.push({ order: p.order, rir, source, hard: isHardRir(rir) });
  }
  return out;
}

/**
 * Story 25 (PB-4.10 + PB-4.12): hard sets of one exercise = done work sets within `PB_HARD.dropReps` of
 * the first set's reps AND at RIR 4 or closer (logged, else estimated). Easy technique work and sets far
 * from failure no longer count toward hypertrophy volume.
 */
export function hardSets(ex: SessionExercise): number {
  const reps = hardReps(ex);
  if (!reps.length) return 0;
  const first = reps[0]!;
  const byOrder = new Map(exerciseEfforts(ex).map((e) => [e.order, e]));
  let n = 0;
  for (const p of ex.prescription) {
    if (p.kind === 'warmup' || p.timed) continue;
    const a = ex.actual.find((x) => x.order === p.order);
    const e = byOrder.get(p.order);
    if (!a || !e || a.reps === null || a.reps < first - PB_HARD.dropReps) continue;
    if (e.hard) n++;
  }
  return n;
}

/** Id of the latest finished session where this exercise was logged (Story 7: next-time overrides key on it). */
export function lastSessionIdFor(sessions: readonly WorkoutSession[], id: string): string | null {
  const done = sessions
    .filter((s) => s.status === 'done')
    .sort((a, b) => (b.finishedAt ?? b.startedAt) - (a.finishedAt ?? a.startedAt));
  for (const s of done) {
    const ex = s.exercises.find((e) => e.exerciseId === id && countsForProgress(e));
    if (ex && ex.actual.some((a) => a.done)) return s.id;
  }
  return null;
}

export interface SessionSummary {
  setsDone: number;
  setsTotal: number;
  minutes: number;
  /** Best e1RM from the main lift's + set or top set today, if logged (≤10 reps). */
  e1rmKg: number | null;
  /** Today's e1RM beats every earlier one for this lift. */
  pr: boolean;
  /** The key set came in under its prescribed reps. */
  missed: boolean;
  pain: boolean;
}

function keyE1rm(ex: SessionExercise): { e1rm: number | null; missed: boolean } {
  let best: number | null = null;
  let missed = false;
  for (const a of ex.actual) {
    const p = ex.prescription.find((x) => x.order === a.order);
    if (!p || !isKeySet(p.kind) || !a.done || a.kg === null || a.reps === null) continue;
    if (a.reps < p.repMin) missed = true;
    if (a.reps >= 1 && a.reps <= EPLEY_MAX_REPS) best = Math.max(best ?? 0, epley(a.kg, a.reps));
  }
  return { e1rm: best === null ? null : Math.round(best * 10) / 10, missed };
}

export function summarize(session: WorkoutSession, earlier: readonly WorkoutSession[], now: number): SessionSummary {
  let setsDone = 0;
  let setsTotal = 0;
  for (const ex of session.exercises) {
    setsTotal += ex.prescription.filter((p) => p.kind !== 'warmup').length;
    setsDone += ex.actual.filter((a) => a.done && ex.prescription.find((p) => p.order === a.order)?.kind !== 'warmup').length;
  }
  const main = session.exercises.find((e) => e.slot === 'main');
  const lift = main ? liftOf(main.exerciseId) : null;
  const { e1rm, missed } = main ? keyE1rm(main) : { e1rm: null, missed: false };
  let prev = 0;
  if (lift) {
    for (const s of earlier) {
      if (s.id === session.id || s.status !== 'done') continue;
      const m = s.exercises.find((e) => e.slot === 'main' && liftOf(e.exerciseId) === lift);
      const v = m ? keyE1rm(m).e1rm : null;
      if (v !== null) prev = Math.max(prev, v);
    }
  }
  return {
    setsDone,
    setsTotal,
    minutes: Math.max(1, Math.round(((session.finishedAt ?? now) - session.startedAt) / 60000)),
    e1rmKg: e1rm,
    pr: e1rm !== null && prev > 0 && e1rm > prev,
    // Story 22 (PB-5.4): short after other work is expected, not a miss.
    missed: missed && !mainAfterWork(session),
    pain: session.exercises.some((e) => e.actual.some((a) => a.pain)),
  };
}

/** Static info for a stored exercise id ({} for an id this build doesn't know). */
export function infoFor(id: string): ExerciseInfo {
  return exerciseInfo(id as ExerciseId);
}

export const isBodyweight = (id: string): boolean => !!infoFor(id).bodyweight;

/**
 * Swaps one accessory in a live session for a freshly planned one (Story 6 §7). The new exercise brings its
 * own orders (estimate or progression); `swappedFrom` keeps the original, and the note stays. Returns null
 * for the main lift or a slot mismatch.
 *
 * Story 22 (OBS-E46BD9): also after sets are done. The done sets stay where they are, under the exercise
 * they were lifted on (its open sets leave, Philip's orders kept in `originalPrescription`), and a new
 * entry right after it carries the sets left on the new exercise (`continues`).
 */
export function swapInSession(session: WorkoutSession, index: number, fresh: PlannedExercise): WorkoutSession | null {
  const ex = session.exercises[index];
  if (!ex || ex.slot === 'main' || fresh.slot !== ex.slot) return null;
  if (fresh.exerciseId === ex.exerciseId) return session;
  const doneOrders = new Set(ex.actual.filter((a) => a.done).map((a) => a.order));
  if (doneOrders.size === 0) {
    const original = ex.swappedFrom ?? ex.exerciseId;
    return {
      ...session,
      exercises: session.exercises.map((e, i) =>
        i === index
          ? { ...toSessionExercise(fresh), swappedFrom: fresh.exerciseId === original ? null : original, note: e.note, ...(e.continues ? { continues: true } : {}) }
          : e,
      ),
    };
  }
  const left = ex.prescription.filter((p) => p.kind !== 'warmup' && !doneOrders.has(p.order)).length;
  if (left === 0) return null;
  const work = fresh.prescription.filter((p) => p.kind !== 'warmup');
  if (work.length === 0) return null;
  const rest = Array.from({ length: left }, (_, i) => ({ ...(work[Math.min(i, work.length - 1)] as Prescribed), order: i }));
  const before: SessionExercise = {
    ...ex,
    prescription: ex.prescription.filter((p) => doneOrders.has(p.order)),
    actual: ex.actual.filter((a) => doneOrders.has(a.order)),
    originalPrescription: ex.originalPrescription ?? ex.prescription,
  };
  // Story 39 (W-B9): each part of a split slot gets an id of its own, so an edit cannot land in two.
  const partId = `part-${session.id}-${index}-${ex.actual.length}-${Date.now().toString(36)}`;
  const before2: SessionExercise = { ...before, partId: before.partId ?? `${partId}-a` };
  const after: SessionExercise = { ...toSessionExercise({ ...fresh, prescription: rest }), swappedFrom: ex.exerciseId, continues: true, partId: `${partId}-b` };
  const exercises = [...session.exercises];
  exercises.splice(index, 1, before2, after);
  return { ...session, exercises };
}
