/**
 * Story 29 (D-052, item 1): the rated sets (PB-4.13, the last work set of B and D) that decide a cycle's
 * TM step, done, with his logged reps left. Asked at Finish and in the cycle briefing when missing. Pure.
 */
import type { SessionExercise, WorkoutSession } from '../../db/types';
import { DAY_LIFT, type LiftId } from './program';

export interface RatedSet {
  session: WorkoutSession;
  ex: SessionExercise;
  order: number;
  kg: number | null;
  reps: number | null;
  rir: number | null;
}

export function ratedSets(session: WorkoutSession): RatedSet[] {
  const out: RatedSet[] = [];
  for (const ex of session.exercises) {
    for (const p of ex.prescription) {
      if (p.rated !== true) continue;
      const a = ex.actual.find((x) => x.order === p.order);
      if (!a?.done) continue;
      out.push({ session, ex, order: p.order, kg: a.kg, reps: a.reps, rir: a.rir ?? null });
    }
  }
  return out;
}

export const unratedSets = (session: WorkoutSession): RatedSet[] => ratedSets(session).filter((u) => u.rir === null);

/** A cycle's done rated main sets for one lift, oldest first (same sessions as `cycleOutcomes`). */
export function cycleRatedSets(sessions: readonly WorkoutSession[], cycle: number, lift: LiftId): RatedSet[] {
  return sessions
    .filter((s) => s.cycle === cycle && s.status === 'done' && DAY_LIFT[s.day] === lift)
    .sort((a, b) => a.date.localeCompare(b.date) || a.startedAt - b.startedAt)
    .flatMap((s) => ratedSets(s).filter((u) => u.ex.slot === 'main'));
}

export const ratedKey = (u: Pick<RatedSet, 'ex' | 'order'> & { session: Pick<WorkoutSession, 'id'> }) => `${u.session.id}-${u.ex.slot}-${u.ex.exerciseId}-${u.order}`;
