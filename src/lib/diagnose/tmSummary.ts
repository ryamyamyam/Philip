/**
 * Story 38: the short answer at the top of "Why isn't this moving?".
 *
 * The cycle-by-cycle rows below it already hold every figure, but a reader had to add the bank up himself
 * to learn the three things he actually asked: why the training max stayed where it is, what would earn
 * the next increase, and when it is looked at again. This works that out and nothing else.
 *
 * Pure, and derived only from `TmCycleTrace`, so it cannot claim anything the rows do not already show.
 * There is no cycle end date anywhere in the record -- a `CycleRecord` carries `startedAt` and nothing
 * else -- so the review is reported as "when the cycle closes" and no date is ever projected.
 */
import { PB_PROGRESS, type CycleOutcome } from '../training/program';
import type { TmCycleTrace } from './trace';

/** Whole tenths, so the bank arithmetic stays exact on a 0.1 kg grid (as `nextTmBanked`). */
const tenths = (v: number) => Math.round(v * 10);

/** A cycle raised the training max. A hold is every other outcome, including a hit that only banked. */
const stepped = (r: TmCycleTrace): boolean => r.fromKg !== null && r.wouldStepToKg !== null && r.wouldStepToKg > r.fromKg;

export interface TmSummary {
  /** The cycle still running, if one is. Nothing is decided until it closes. */
  openCycle: number | null;
  /** The newest cycle that has closed, and so has actually been decided. Null before the first one. */
  lastClosedCycle: number | null;
  /** The training max in force now. */
  currentKg: number | null;
  /** The newest closed cycle did not raise it. False before any cycle has closed. */
  held: boolean;
  /** Closed cycles in a row, newest first, that did not raise it. */
  heldCycles: number;
  /** Why the newest closed cycle did what it did. Null before any has closed. */
  outcome: CycleOutcome | null;
  /** Earnings carried into the open cycle, and the step they are working towards. */
  bankKg: number;
  needKg: number;
  /** Still to earn before the next increase. */
  remainingKg: number;
  /** What one cycle hit clean earns from here. Null when there is no training max to work from. */
  earnPerCycleKg: number | null;
  /** Clean cycles still needed at that rate, never fewer than one. Null when the rate is unknown. */
  cyclesToStep: number | null;
}

/** The summary of one lift's training-max trace. Null when the lift has no cycles at all. */
export function summariseTm(rows: readonly TmCycleTrace[]): TmSummary | null {
  const newest = rows[0];
  if (!newest) return null;
  const closed = rows.filter((r) => r.closed);
  const last = closed[0] ?? null;
  let heldCycles = 0;
  for (const r of closed) {
    if (stepped(r)) break;
    heldCycles++;
  }
  // The bank in hand is the one the newest closed cycle left behind; the open cycle's own figure is a
  // projection of what it would leave if it closed now, which is not what he has earned so far.
  const bankKg = last?.bankKg ?? 0;
  const needT = tenths(PB_PROGRESS.minStepKg);
  const leftT = Math.max(0, needT - tenths(bankKg));
  const earnT = tenths(newest.earnsIfHitKg);
  return {
    openCycle: newest.closed ? null : newest.cycle,
    lastClosedCycle: last?.cycle ?? null,
    currentKg: newest.closed ? (newest.appliedKg ?? newest.wouldStepToKg ?? newest.fromKg) : newest.fromKg,
    held: last ? !stepped(last) : false,
    heldCycles,
    outcome: last?.outcome ?? null,
    bankKg,
    needKg: PB_PROGRESS.minStepKg,
    remainingKg: leftT / 10,
    earnPerCycleKg: earnT > 0 ? earnT / 10 : null,
    cyclesToStep: earnT > 0 ? Math.max(1, Math.ceil(leftT / earnT)) : null,
  };
}
