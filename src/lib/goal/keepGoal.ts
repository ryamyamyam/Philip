/**
 * Story 37 (PB-9.4, owner approved 2026-12-25): "Fix the plan" → keep this goal.
 *
 * Holding the goal weight and the goal date while the body has drifted has to give somewhere, and his
 * answer was that the body-fat target is what moves. This works out where it lands and whether Philip is
 * allowed to offer it: below `BODY_FAT_TARGET.min` the lever is refused and the date has to move instead.
 *
 * Lean mass is held at today's figure. No model here knows how much muscle he will add over the rest of a
 * cycle, and guessing high would quietly talk him into a worse body composition than he needs to accept —
 * so the number Philip states is the ceiling, and any lean mass he gains lands him under it.
 */
import { BODY_FAT_TARGET } from '../targets';
import type { Phase } from '../training/program';

export interface KeepGoalInput {
  /** Today's trend weight, not one reading. */
  weightKg: number;
  /** Today's body fat, from the per-source average. */
  bodyFatPct: number;
  /** The goal being kept. */
  endWeightKg: number;
  phase: Phase;
}

export type KeepGoal =
  /** The lever works: the body-fat target moves to `bfLinePct`. `warn` marks a target under `warnBelow`. */
  | { kind: 'move'; bfLinePct: number; leanKg: number; warn: boolean; fromPct: number }
  /** Holding the weight and the date would need a target below the floor; the date has to move instead. */
  | { kind: 'refused'; neededPct: number; floorPct: number; leanKg: number }
  /** Nothing to move: the goal weight is at or under the lean mass he carries. */
  | { kind: 'impossible'; leanKg: number };

const r1 = (v: number) => Math.round(v * 10) / 10;

export function keepGoalLever(i: KeepGoalInput): KeepGoal {
  const leanKg = r1(i.weightKg * (1 - i.bodyFatPct / 100));
  if (i.endWeightKg <= leanKg) return { kind: 'impossible', leanKg };
  const needed = r1(((i.endWeightKg - leanKg) / i.endWeightKg) * 100);
  if (needed < BODY_FAT_TARGET.min) return { kind: 'refused', neededPct: needed, floorPct: BODY_FAT_TARGET.min, leanKg };
  return { kind: 'move', bfLinePct: needed, leanKg, warn: needed < BODY_FAT_TARGET.warnBelow, fromPct: r1(i.bodyFatPct) };
}
