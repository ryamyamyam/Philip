/**
 * Story 28 (D-051): "My own menu". On a workout day he builds the session himself: he adds exercises,
 * Philip fills each from last time with a small next step (double progression, PB-4.5), he logs
 * weight × reps and ticks sets. Pure, tested.
 *
 * Own sessions sit outside Philip's program: `cycle` 0 and `own: true`, so they never move the
 * program's week/day, the training max or a cycle's outcome. Their work sets still count for e1RM
 * (`sessionE1rm` reads every work set of an own session), history, the calendar and training-day carbs.
 */
import type { ActualSet, SessionExercise, WorkoutSession } from '../../db/types';
import { customById } from '../../lib/training/custom';
import { EXERCISES, exerciseInfo, MAIN_EXERCISE, type ExerciseId, type ExerciseInfo } from '../../lib/training/exercises';
import { restFor } from '../../lib/training/movers';
import { incrementKg, type PlateUnit } from '../../lib/training/plates';
import { LIFTS, nextAccessoryKg } from '../../lib/training/program';
import type { Prescribed } from '../../lib/training/session';

/** Sets when there is no history for the exercise. */
export const OWN_DEFAULT_SETS = 3;
/** Most sets on one exercise (a guard for the "Add set" button). */
export const OWN_MAX_SETS = 10;

const BIG4 = new Set<string>(LIFTS.flatMap((l) => [MAIN_EXERCISE[l].normal, MAIN_EXERCISE[l].control]));

export const isLibraryId = (id: string): id is ExerciseId => id in EXERCISES;

/** What kind of load an exercise takes (library or custom). */
export function infoOf(id: string): ExerciseInfo {
  if (isLibraryId(id)) return exerciseInfo(id);
  const c = customById(id);
  if (!c) return {};
  return c.kind === 'barbell' ? { barbell: true } : c.kind === 'pair' ? { pair: true } : c.kind === 'bodyweight' ? { bodyweight: true } : {};
}

/** Rep range Philip aims for: the Big 4 heavier (5–8), everything else 8–12; holds 30–60 s. */
export function ownRange(id: string): { repMin: number; repMax: number } {
  if (infoOf(id).timed) return { repMin: 30, repMax: 60 };
  return BIG4.has(id) ? { repMin: 5, repMax: 8 } : { repMin: 8, repMax: 12 };
}

/** A new own session for today (in progress, no exercises yet). */
export function newOwnSession(id: string, date: string, now: number, gymId?: string): WorkoutSession {
  return {
    id,
    date,
    cycle: 0,
    block: 'A',
    week: 1,
    day: 1,
    status: 'in_progress',
    estMinutes: 0,
    startedAt: now,
    finishedAt: null,
    exercises: [],
    own: true,
    ...(gymId ? { gymId } : {}),
  };
}

/** The last finished log of an exercise (any mode), newest first; null when he never did it. */
export function lastLog(sessions: readonly WorkoutSession[], exerciseId: string, excludeId?: string): { date: string; sets: ActualSet[] } | null {
  const done = sessions
    .filter((s) => s.status === 'done' && s.id !== excludeId)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.finishedAt ?? b.startedAt) - (a.finishedAt ?? a.startedAt));
  for (const s of done) {
    const sets = s.exercises
      .filter((e) => e.exerciseId === exerciseId && !e.skipped && !e.otherMachine)
      .flatMap((e) => e.actual.filter((a) => a.done && a.reps !== null));
    if (sets.length) return { date: s.date, sets };
  }
  return null;
}

export type NextStep = 'first' | 'add' | 'hold' | 'drop';

/**
 * Philip's fill for an exercise he adds: last time's set count, and the next step by double progression
 * (all sets at the top of the range → one increment more and back to the bottom; otherwise the same
 * weight and one more rep; a big miss → lighter, re-derived from what he lifted). No history: the bottom
 * of the range and no weight (he enters it). `suggest` false = blank sets with no fill (owner switch).
 */
export function ownExercise(sessions: readonly WorkoutSession[], exerciseId: string, unit: PlateUnit, suggest = true, excludeId?: string): { ex: SessionExercise; step: NextStep } {
  const info = infoOf(exerciseId);
  const { repMin, repMax } = ownRange(exerciseId);
  const last = suggest ? lastLog(sessions, exerciseId, excludeId) : null;
  const sets = Math.min(OWN_MAX_SETS, last?.sets.length || OWN_DEFAULT_SETS);
  const next = last ? nextAccessoryKg(last.sets, sets, repMax, incrementKg(unit), info.timed ? undefined : repMin) : { kg: null, change: 'first' as const };
  const lastReps = last ? Math.min(...last.sets.map((s) => s.reps ?? repMin)) : null;
  const target =
    next.change === 'hold' && lastReps !== null ? Math.max(repMin, Math.min(repMax, lastReps + 1)) : repMin;
  const kg = info.bodyweight && !last?.sets.some((s) => (s.kg ?? 0) > 0) ? null : next.kg;
  const prescription: Prescribed[] = Array.from({ length: sets }, (_, i) => ({
    order: i + 1,
    kind: 'accessory',
    kg: suggest ? kg : null,
    pct: null,
    repMin,
    repMax,
    timed: !!info.timed,
    perSide: !!info.perSide,
    rir: 1,
    restSec: restFor(exerciseId),
    ...(suggest && last ? { targetReps: target } : {}),
  }));
  return {
    ex: {
      slot: 'B',
      exerciseId,
      swappedFrom: null,
      note: '',
      prescription,
      actual: prescription.map((p) => ({ order: p.order, kg: p.kg, reps: null, done: false, pain: false, copiedFromOrder: false })),
    },
    step: suggest ? next.change : 'first',
  };
}

/** One more set, a copy of the last one's order (weight carried over, not done). */
export function addSet(ex: SessionExercise): SessionExercise {
  if (ex.prescription.length >= OWN_MAX_SETS) return ex;
  const lastP = ex.prescription[ex.prescription.length - 1];
  const lastA = ex.actual[ex.actual.length - 1];
  if (!lastP) return ex;
  const order = lastP.order + 1;
  return {
    ...ex,
    prescription: [...ex.prescription, { ...lastP, order }],
    actual: [...ex.actual, { order, kg: lastA?.kg ?? lastP.kg, reps: null, done: false, pain: false, copiedFromOrder: false }],
  };
}

/** Removes the last set while it isn't done. */
export function removeSet(ex: SessionExercise): SessionExercise {
  const lastA = ex.actual[ex.actual.length - 1];
  if (ex.prescription.length <= 1 || !lastA || lastA.done) return ex;
  return { ...ex, prescription: ex.prescription.slice(0, -1), actual: ex.actual.slice(0, -1) };
}

/** A set can be ticked with reps (and a weight unless it's a bodyweight move). */
export function canTick(a: ActualSet, bodyweight: boolean): boolean {
  return a.reps !== null && a.reps > 0 && (bodyweight || (a.kg !== null && a.kg > 0));
}

export const doneSets = (s: WorkoutSession): number => s.exercises.reduce((n, e) => n + e.actual.filter((a) => a.done).length, 0);

/** Finishes the session: drops exercises with nothing done, marks it done. */
export function finishOwn(s: WorkoutSession, now: number): WorkoutSession {
  return { ...s, status: 'done', finishedAt: now, exercises: s.exercises.filter((e) => e.actual.some((a) => a.done)) };
}

/** Exercises he has logged before (any mode), most recent first, for the add picker. */
export function recentExercises(sessions: readonly WorkoutSession[], limit = 12): string[] {
  const out: string[] = [];
  const sorted = [...sessions].filter((s) => s.status === 'done').sort((a, b) => b.date.localeCompare(a.date));
  for (const s of sorted) for (const e of s.exercises) if (!out.includes(e.exerciseId) && e.actual.some((a) => a.done)) out.push(e.exerciseId);
  return out.slice(0, limit);
}
