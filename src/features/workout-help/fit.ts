/**
 * Story 32 (PB-5.8, D-055): fit today's session to the minutes he has, at his pace. The main lift (with its
 * warm-ups) is never cut. Accessories for Maintain muscles go first, then Grow, then Grow more; each one is
 * cut to `PB_FIT.minAccSets` sets before it is dropped. "Low battery" keeps the main lift and his top Focus
 * accessory for `PB_FIT.lowBatteryMin` minutes.
 */
import { PB_FIT } from '../../lib/playbook/rules';
import { estimateMinutes, type PlannedExercise, type PlannedSession } from '../../lib/training/session';
import type { FocusLevel } from '../../lib/training/focusSlots';
import type { Pace } from './pace';

export interface FitChoice {
  minutes: number;
  low?: true;
}

export interface Fitted {
  plan: PlannedSession;
  /** Real minutes at his pace after the fit. */
  minutes: number;
  /** Exercises left out today and exercises cut to fewer sets. */
  dropped: string[];
  cut: string[];
  /** Even the main lift alone runs over (he still gets it). */
  over: boolean;
}

const RANK: Record<FocusLevel, number> = { more: 0, grow: 1, maintain: 2 };

const work = (e: PlannedExercise) => e.prescription.filter((p) => p.kind !== 'warmup').length;

export function fitPlan(plan: PlannedSession, choice: FitChoice, pace: Pace, levelOf: (e: PlannedExercise) => FocusLevel): Fitted {
  const target = choice.low ? PB_FIT.lowBatteryMin : choice.minutes;
  const real = (xs: readonly PlannedExercise[]) => estimateMinutes(xs) * pace.factor;
  let exs = plan.exercises.map((e) => ({ ...e, prescription: [...e.prescription] }));
  const dropped: string[] = [];
  const cut = new Set<string>();
  // Worst first: lowest Focus level, then the later slot.
  const order = () =>
    exs
      .map((e, i) => ({ e, i }))
      .filter((x) => x.e.slot !== 'main')
      .sort((a, b) => RANK[levelOf(b.e)] - RANK[levelOf(a.e)] || b.i - a.i);

  if (choice.low) {
    const keep = order().slice(-PB_FIT.lowBatteryAcc).map((x) => x.e.slot);
    for (const x of order()) if (!keep.includes(x.e.slot)) dropped.push(x.e.exerciseId);
    exs = exs.filter((e) => e.slot === 'main' || keep.includes(e.slot));
  }
  for (const level of ['maintain', 'grow', 'more'] as const) {
    for (const x of order().filter((y) => levelOf(y.e) === level)) {
      if (real(exs) <= target) break;
      const e = exs.find((y) => y.slot === x.e.slot)!;
      if (work(e) > PB_FIT.minAccSets) {
        e.prescription = e.prescription.slice(0, PB_FIT.minAccSets);
        cut.add(e.exerciseId);
      }
    }
    for (const x of order().filter((y) => levelOf(y.e) === level)) {
      if (real(exs) <= target) break;
      exs = exs.filter((y) => y.slot !== x.e.slot);
      cut.delete(x.e.exerciseId);
      dropped.push(x.e.exerciseId);
    }
  }
  // A superset partner that was dropped leaves its pair single (the estimate reads pairs from what's left).
  const fitted: PlannedSession = { ...plan, exercises: exs, estMinutes: estimateMinutes(exs) };
  return { plan: fitted, minutes: Math.ceil(real(exs)), dropped, cut: [...cut], over: real(exs) > target };
}
