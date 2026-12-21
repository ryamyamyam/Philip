/**
 * PB-4.14 (Story 33, OBS-31490F): the calibration set. Pure.
 *
 * "To be honest it's very hard to imagine how many clean sets I can do more... what do ppl usually do to
 * imagine this, or is there a tip?" There is no tip that works: reps-in-reserve is a judgement lifters are
 * measurably bad at. So every few weeks one main lift's last work set is taken to the real end, and the
 * reps he gets are compared with the failure point his order implied. That gap is the only honest answer
 * to his question, and it is his own number rather than a rule of thumb.
 */
import type { SessionExercise, WorkoutSession, YMD } from '../../db/types';
import { PB_RIR } from '../playbook/rules';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days between two local YMD dates (b - a). */
function daysBetween(a: YMD, b: YMD): number {
  const [ay = 0, am = 0, ad = 0] = a.split('-').map(Number);
  const [by = 0, bm = 0, bd = 0] = b.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / DAY_MS);
}

/** The last day he took this exercise to the real end, or null. */
export function lastTestDate(sessions: readonly WorkoutSession[], exerciseId: string): YMD | null {
  let latest: YMD | null = null;
  for (const s of sessions) {
    if (s.status !== 'done') continue;
    if (!s.exercises.some((e) => e.exerciseId === exerciseId && e.rirTest)) continue;
    if (latest === null || s.date > latest) latest = s.date;
  }
  return latest;
}

/**
 * Is this lift due a test today? Not before he has trained it at least once (nothing to calibrate yet),
 * then every `PB_RIR.testEveryWeeks` weeks. Deterministic from history, so the live session and the
 * summary agree without storing a flag in advance.
 */
export function dueForTest(sessions: readonly WorkoutSession[], exerciseId: string, today: YMD, everyWeeks = PB_RIR.testEveryWeeks): boolean {
  const trained = sessions.some((s) => s.status === 'done' && s.date < today && s.exercises.some((e) => e.exerciseId === exerciseId && e.actual.some((a) => a.done)));
  if (!trained) return false;
  const last = lastTestDate(sessions, exerciseId);
  if (last === null) return true;
  return daysBetween(last, today) >= everyWeeks * 7;
}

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
