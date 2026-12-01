/**
 * Story 21 (PB-8.1): e1RM points from logged sets, for the Strength charts, Progress estimation and the
 * projection. Its own module so the first screen (Home's workout card reads progress.ts) doesn't load the
 * load-check code behind setRir.
 */
import type { SessionExercise, WorkoutSession } from '../../db/types';
import { setRir } from '../playbook/loadContext';
import { e1rmEpley, PB_LOADS } from '../playbook/rules';
import { isKeySet, type LiftId } from './program';
import type { E1rmPoint } from './progress';

/**
 * e1RM points per session (feeds the Strength charts and Progress estimation). Story 21 (PB-8.1): Epley
 * with RIR, kg × (1 + (reps + RIR) ÷ 30), reps + RIR ≤ 12. RIR = the ordered RIR less reps beyond the
 * order (+ sets: RIR 0 at the target, less past it). Counts + sets, top sets and work sets ordered at
 * RIR ≤ PB_LOADS.chartMaxRir; warm-ups and lighter sets never pull the line down. Different-machine and
 * skipped exercises are left out.
 */
export function e1rmPoints(sessions: readonly WorkoutSession[], liftOf: (exerciseId: string) => LiftId | null): E1rmPoint[] {
  const pts: E1rmPoint[] = [];
  for (const s of sessions) {
    if (s.status !== 'done') continue;
    for (const ex of s.exercises) {
      if (ex.slot !== 'main' || ex.skipped || ex.otherMachine) continue;
      const lift = liftOf(ex.exerciseId);
      if (!lift) continue;
      const best = bestQualifyingE1rm(ex);
      if (best !== null) pts.push({ date: s.date, lift, e1rmKg: best });
    }
  }
  return pts.sort((a, b) => a.date.localeCompare(b.date));
}

/** Story 21 (PB-8.1): one exercise's best qualifying set in a session, rounded to 0.1 kg, or null. */
export function bestQualifyingE1rm(ex: Pick<SessionExercise, 'actual' | 'prescription'>): number | null {
  let best = 0;
  for (const a of ex.actual) {
    const order = ex.prescription.find((p) => p.order === a.order);
    if (!order || order.kind === 'warmup' || order.timed || !a.done || a.kg === null || a.reps === null || a.kg <= 0) continue;
    if (!isKeySet(order.kind) && order.rir > PB_LOADS.chartMaxRir) continue;
    const v = e1rmEpley(a.kg, a.reps, setRir(order, a.reps));
    if (v !== null) best = Math.max(best, v);
  }
  return best > 0 ? Math.round(best * 10) / 10 : null;
}

