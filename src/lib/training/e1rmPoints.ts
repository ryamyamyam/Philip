/**
 * Story 21 (PB-8.1): e1RM points from logged sets, for the Strength charts, Progress estimation and the
 * projection. Its own module so the first screen (Home's workout card reads progress.ts) doesn't load the
 * load-check code behind setRir.
 */
import type { SessionExercise, WorkoutSession } from '../../db/types';
import { setRir } from '../playbook/effort';
import { e1rmEpley, PB_LOADS } from '../playbook/rules';
import { isKeySet, type LiftId } from './program';
import type { E1rmPoint } from './progress';
import { mainAfterWork } from './mainOrder';
import { exerciseEfforts } from './sessionLog';

/**
 * e1RM points per session (feeds the Strength charts and Progress estimation). Story 21 (PB-8.1): Epley
 * with RIR, kg × (1 + (reps + RIR) ÷ 30), reps + RIR ≤ 12. RIR = the ordered RIR less reps beyond the
 * order (+ sets: RIR 0 at the target, less past it). Counts + sets, top sets and work sets ordered at
 * RIR ≤ PB_LOADS.chartMaxRir; warm-ups and lighter sets never pull the line down. Different-machine and
 * skipped exercises are left out.
 */
export function e1rmPoints(sessions: readonly WorkoutSession[], liftOf: (exerciseId: string) => LiftId | null): E1rmPoint[] {
  const pts: E1rmPoint[] = [];
  const last: Partial<Record<LiftId, number>> = {};
  // Story 22 (PB-5.4): sessions in date order, so a fatigued day compares with the point before it.
  for (const s of [...sessions].sort((a, b) => a.date.localeCompare(b.date))) {
    if (s.status !== 'done') continue;
    const fatigued = mainAfterWork(s);
    for (const ex of s.exercises) {
      if (ex.slot !== 'main' || ex.skipped || ex.otherMachine) continue;
      const lift = liftOf(ex.exerciseId);
      if (!lift) continue;
      const q = bestQualifyingSet(ex);
      if (q === null) continue;
      const best = q.e1rm;
      // A main lift done after other work only counts when it beats the last point (never pulls it down).
      if (fatigued && last[lift] !== undefined && best < (last[lift] as number)) continue;
      pts.push({ date: s.date, lift, e1rmKg: best, ...(q.measured ? { measured: true as const } : {}) });
      last[lift] = best;
    }
  }
  return pts.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Story 21 (PB-8.1): one exercise's best qualifying set in a session, rounded to 0.1 kg, or null.
 * Story 25 (PB-4.12): a set with his logged RIR always qualifies, at that RIR, and once an exercise has one,
 * its other non-+ sets (estimates) are left out. Otherwise a + set counts at
 * the order's RIR, and any other set only when its effort (the order's RIR, never less than PB-4.11's
 * estimate from the load) is within `PB_LOADS.chartMaxRir`: an old order labelled RIR 2 at 58 % of 1RM no
 * longer drags the line down.
 */
export function bestQualifyingE1rm(ex: Pick<SessionExercise, 'actual' | 'prescription'> & Partial<Pick<SessionExercise, 'exerciseId'>>): number | null {
  return bestQualifyingSet(ex)?.e1rm ?? null;
}

/** Story 25: the best qualifying set's e1RM and whether its RIR was logged (measured) or estimated. */
export function bestQualifyingSet(ex: Pick<SessionExercise, 'actual' | 'prescription'> & Partial<Pick<SessionExercise, 'exerciseId'>>): { e1rm: number; measured: boolean } | null {
  const effort = new Map(exerciseEfforts({ exerciseId: ex.exerciseId ?? '', prescription: ex.prescription, actual: ex.actual }).map((e) => [e.order, e]));
  let best = 0;
  let measured = false;
  // A measured set beats an estimate: once he logged an RIR on this exercise, its estimated sets step aside.
  const anyLogged = ex.actual.some((a) => a.done && a.rir !== undefined);
  for (const a of ex.actual) {
    const order = ex.prescription.find((p) => p.order === a.order);
    if (!order || order.kind === 'warmup' || order.timed || !a.done || a.kg === null || a.reps === null || a.kg <= 0) continue;
    if (anyLogged && a.rir === undefined && order.kind !== 'amrap') continue;
    const e = effort.get(order.order);
    let rir: number;
    if (a.rir !== undefined) rir = a.rir;
    else if (order.kind === 'amrap') rir = setRir(order, a.reps);
    else {
      if (!isKeySet(order.kind) && order.rir > PB_LOADS.chartMaxRir) continue;
      if (!e || e.rir > PB_LOADS.chartMaxRir) continue;
      rir = e.rir;
    }
    const v = e1rmEpley(a.kg, a.reps, rir);
    if (v !== null && v > best) {
      best = v;
      measured = a.rir !== undefined;
    }
  }
  return best > 0 ? { e1rm: Math.round(best * 10) / 10, measured } : null;
}

