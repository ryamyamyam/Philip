/**
 * Story 12: "Re-plan with Philip", on demand. Pure, tested.
 *
 * The button's state (hidden / disabled / see Philip's plan / ask) and the 7-day coaching note live
 * here so the three entry points (Workout › Plan, Progress › Goals, Ask Philip) agree.
 */
import type { PlanChange } from '../../db/types';

export const REPLAN_RULES = {
  /** A plan applied less than this many days ago gets Philip's "a week of data reads clearer" note (coaching default; never a block). */
  recentDays: 7,
  /**
   * PB-9.3 (Story 37): days an answered off-track prompt quiets the other off-track reasons. The three reasons
   * (stalled, tooFast, bfCeiling) share one Home line, so answering one and being shown another the next
   * day is indistinguishable from the answer not registering:
   * `stalled` answered, then `bfCeiling` two days later, same words, read as the dismissal failing.
   * After the quiet period a genuinely new reason may speak again.
   */
  offtrackQuietDays: 7,
  /**
   * Story 37 (C1): a manual request left `waiting` or `ready` this long is stale and no longer counts as
   * open. One left `ready`, never applied and never dismissed, kept re-opening the sheet.
   */
  staleRequestDays: 7,
} as const;

/** 0.12.3: an open workout no longer disables the button: the sheet only holds back a new goal (a restart). */
export type ReplanButton = { state: 'hidden' } | { state: 'see'; manual: boolean } | { state: 'ask' };

export interface ReplanInput {
  /** A cycle is running and has sessions left (no setup, no briefing pending). */
  cycleActive: boolean;
  workoutOpen: boolean;
  /** A reached / off-track request, waiting or ready. */
  open: Pick<PlanChange, 'status'> | null;
  /** A manual request, waiting or ready. */
  openManual: Pick<PlanChange, 'status'> | null;
}

export function replanButton(i: ReplanInput): ReplanButton {
  if (!i.cycleActive) return { state: 'hidden' };
  if (i.open) return { state: 'see', manual: false };
  if (i.openManual) return { state: 'see', manual: true };
  return { state: 'ask' };
}

/** True when a plan was applied inside the last REPLAN_RULES.recentDays days (undone plans don't count). */
export function recentPlan(changes: readonly Pick<PlanChange, 'status' | 'appliedAt'>[], now: number): boolean {
  const from = now - REPLAN_RULES.recentDays * 24 * 3600_000;
  return changes.some((c) => c.status === 'applied' && c.appliedAt !== null && c.appliedAt > from);
}

/**
 * Has the owner answered this cycle's `kind`/`reason` event? An applied or dismissed "reached" plan
 * answers everything; otherwise the same kind and reason must have been answered. A manual plan is
 * neither: it never resolves a pending reached or off-track event.
 */
export function isResolved(mine: readonly Pick<PlanChange, 'status' | 'event' | 'reason'>[], kind: string, reason: string): boolean {
  return mine.some((c) => (c.status === 'applied' || c.status === 'dismissed') && (c.event === 'reached' || (c.event === kind && c.reason === reason)));
}

/**
 * Story 37 (C1): the same question, with the quiet period. An answered off-track prompt of any reason
 * speaks for all of them for `offtrackQuietDays`; a confirmed plan (applied) resolves the cycle outright,
 * because a new plan resets the pace baseline from today.
 */
export function isAnswered(
  mine: readonly Pick<PlanChange, 'status' | 'event' | 'reason' | 'at' | 'appliedAt'>[],
  kind: string,
  reason: string,
  now: number,
): boolean {
  if (isResolved(mine, kind, reason)) return true;
  if (kind !== 'offtrack') return false;
  const from = now - REPLAN_RULES.offtrackQuietDays * 24 * 3600_000;
  return mine.some((c) => c.event === 'offtrack' && (c.status === 'applied' || c.status === 'dismissed') && (c.appliedAt ?? c.at) > from);
}

/** Story 37 (C1): a request still open, and not left behind days ago. */
export function isOpenRequest(c: Pick<PlanChange, 'status' | 'at'>, now: number): boolean {
  if (c.status !== 'waiting' && c.status !== 'ready') return false;
  return c.at > now - REPLAN_RULES.staleRequestDays * 24 * 3600_000;
}
