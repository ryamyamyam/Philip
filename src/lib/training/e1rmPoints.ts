/**
 * Story 21 (PB-8.1): e1RM points from logged sets, for the Strength charts, Progress estimation and the
 * projection. Its own module so the first screen (Home's workout card reads progress.ts) doesn't load the
 * load-check code behind setRir.
 */
import type { SessionExercise, WorkoutSession } from '../../db/types';
import { setRir } from '../playbook/effort';
import { e1rmEpley, e1rmLogged, isLowerBoundRir, PB_LOADS } from '../playbook/rules';
import { DELOAD_WEEK, isKeySet, type LiftId } from './program';
import type { E1rmPoint } from './progress';
import { mainAfterWork } from './mainOrder';
import { exerciseEfforts } from './sessionLog';

/**
 * e1RM points per session (feeds the Strength charts and Progress estimation). Story 21 (PB-8.1): Epley
 * with RIR, kg × (1 + (reps + RIR) ÷ 30), reps + RIR ≤ 12. RIR = the ordered RIR less reps beyond the
 * order (+ sets: RIR 0 at the target, less past it). Counts + sets, top sets and work sets ordered at
 * RIR ≤ PB_LOADS.chartMaxRir; warm-ups and lighter sets never pull the line down. Different-machine and
 * skipped exercises are left out.
 * Story 30 (D-053): a deload session's point only counts when it beats the lift's last point (a deload is
 * light on purpose and is no test of strength), and a logged "5+" counts only when it raises the line.
 */
export function e1rmPoints(sessions: readonly WorkoutSession[], liftOf: (exerciseId: string) => LiftId | null): E1rmPoint[] {
  const pts: E1rmPoint[] = [];
  const last: Partial<Record<LiftId, number>> = {};
  // Story 22 (PB-5.4): sessions in date order, so a fatigued day compares with the point before it.
  for (const s of [...sessions].sort((a, b) => a.date.localeCompare(b.date))) {
    if (s.status !== 'done') continue;
    // A main lift done after other work, or in the deload week, only counts when it beats the last point.
    const onlyIfHigher = mainAfterWork(s) || s.week === DELOAD_WEEK;
    for (const ex of s.exercises) {
      if (ex.slot !== 'main' || ex.skipped || ex.otherMachine) continue;
      const lift = liftOf(ex.exerciseId);
      if (!lift) continue;
      const q = bestQualifyingSet(ex, last[lift]);
      if (q === null) continue;
      const best = q.e1rm;
      if (onlyIfHigher && last[lift] !== undefined && best < (last[lift] as number)) continue;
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
 * Story 30 (PB-8.1 update, D-053): a logged RIR is read with the fatigue of the earlier straight sets added back
 * (`e1rmLogged`), and a logged "5+" is a lower bound: it counts only when it beats `floor` (the lift's last
 * point; without one it doesn't count).
 */
export function bestQualifyingE1rm(ex: Pick<SessionExercise, 'actual' | 'prescription'> & Partial<Pick<SessionExercise, 'exerciseId'>>, floor?: number): number | null {
  return bestQualifyingSet(ex, floor)?.e1rm ?? null;
}

/**
 * Story 30: earlier done work sets that left fatigue for set `order`: straight sets at the same load before it,
 * and, for a Block C back-off, the top set too (as `EFFORT_TARGETS.Cback` counts it).
 */
export function setsBefore(ex: Pick<SessionExercise, 'actual' | 'prescription'>, order: number, kg: number): number {
  const me = ex.prescription.find((p) => p.order === order);
  return ex.actual.filter((a) => {
    if (a.order >= order || !a.done || a.kg === null || a.reps === null) return false;
    const p = ex.prescription.find((x) => x.order === a.order);
    if (!p || p.kind === 'warmup' || p.timed) return false;
    // Story 31 (D-054): within PB_LOADS.sameLoadShare, so lb rounding (72.2 / 72.7 kg) still counts.
    return Math.abs(a.kg - kg) <= kg * PB_LOADS.sameLoadShare + 1e-6 || (me?.kind === 'backoff' && p.kind === 'top');
  }).length;
}

/** Story 25: the best qualifying set's e1RM and whether its RIR was logged (measured) or estimated. */
export function bestQualifyingSet(ex: Pick<SessionExercise, 'actual' | 'prescription'> & Partial<Pick<SessionExercise, 'exerciseId'>>, floor?: number): { e1rm: number; measured: boolean } | null {
  const effort = new Map(exerciseEfforts({ exerciseId: ex.exerciseId ?? '', prescription: ex.prescription, actual: ex.actual }).map((e) => [e.order, e]));
  let best = 0;
  let measured = false;
  // A measured set beats an estimate: once he logged an RIR on this exercise, its estimated sets step aside.
  const anyLogged = ex.actual.some((a) => a.done && a.rir !== undefined);
  for (const a of ex.actual) {
    const order = ex.prescription.find((p) => p.order === a.order);
    if (!order || order.kind === 'warmup' || order.timed || !a.done || a.kg === null || a.reps === null || a.kg <= 0) continue;
    if (anyLogged && a.rir === undefined && order.kind !== 'amrap') continue;
    let v: number | null;
    if (a.rir !== undefined) {
      v = e1rmLogged(a.kg, a.reps, a.rir, setsBefore(ex, a.order, a.kg));
      // "5" = five or more: only a floor under his real max, so it may raise the line, never set it.
      if (v !== null && isLowerBoundRir(a.rir) && !(floor !== undefined && v > floor)) continue;
    } else {
      const e = effort.get(order.order);
      let rir: number;
      if (order.kind === 'amrap') rir = setRir(order, a.reps);
      else {
        if (!isKeySet(order.kind) && order.rir > PB_LOADS.chartMaxRir) continue;
        if (!e || e.rir > PB_LOADS.chartMaxRir) continue;
        rir = e.rir;
      }
      v = e1rmEpley(a.kg, a.reps, rir);
    }
    if (v !== null && v > best) {
      best = v;
      measured = a.rir !== undefined;
    }
  }
  return best > 0 ? { e1rm: Math.round(best * 10) / 10, measured } : null;
}
