/**
 * PB-4.14 (Story 33, OBS-31490F): reading the calibration set afterwards. Apart from rirTest.ts because
 * only the summary panel needs it, and that panel is lazy (D-030 budgets). Pure.
 */
import type { SessionExercise, WorkoutSession } from '../../db/types';
import { PB_RIR } from '../playbook/rules';

export interface TestGap {
  /** Reps he got on the test set. */
  got: number;
  /** Where his order said the set would end: target reps plus the reps it told him to leave. */
  predicted: number;
  /** got - predicted. Positive = more in the tank than the order assumed. */
  diff: number;
}

/** The test set's outcome: the last done work set of an exercise he took to the end. */
export function testGap(ex: SessionExercise): TestGap | null {
  if (!ex.rirTest) return null;
  const work = ex.prescription.filter((p) => p.kind !== 'warmup' && !p.timed);
  for (let i = work.length - 1; i >= 0; i--) {
    const p = work[i];
    if (!p) continue;
    const a = ex.actual.find((x) => x.order === p.order);
    if (!a?.done || a.reps === null || a.reps === undefined) continue;
    const predicted = (p.targetReps ?? p.repMin) + p.rir;
    const diff = a.reps - predicted;
    if (Math.abs(diff) > PB_RIR.biasMaxReps) return null;
    return { got: a.reps, predicted, diff };
  }
  return null;
}

/** What to tell him: he had more left than he thought, less, or his gauge is good. */
export function biasVerdict(gap: TestGap): 'under' | 'over' | 'close' {
  if (Math.abs(gap.diff) < PB_RIR.biasMinReps) return 'close';
  return gap.diff > 0 ? 'under' : 'over';
}

/** The exercise in a finished session that was taken to the end, if any. */
export function testedExercise(session: WorkoutSession): SessionExercise | null {
  return session.exercises.find((e) => e.rirTest) ?? null;
}
