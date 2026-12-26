/**
 * Story 39 (G-A1): where a goal's own clock starts.
 *
 * A goal set through Update goals on day 21 of a cycle keeps the cycle it belongs to, but its start
 * weight and its pace are its own. `goalEvent` measured the change since the new goal's start weight
 * and divided it by the days since the *cycle* began, so a goal one day old was judged over three
 * weeks and Philip said "off the plan" the moment it was confirmed.
 *
 * `goalSpan` already worked this out for the Home line; this is the same answer, in a module light
 * enough for the first screen to import.
 */
import type { YMD } from '../../db/types';
import { addDays, toYmd } from '../date';

export interface GoalStartLike {
  startedAt: number;
  goal: { deadline?: YMD; weeks?: number };
}

export function goalStartDate(cycle: GoalStartLike): YMD {
  const cycleStart = toYmd(new Date(cycle.startedAt));
  const { deadline, weeks } = cycle.goal;
  if (deadline && weeks && weeks > 0) {
    const s = addDays(deadline, -Math.round(weeks * 7));
    if (s > cycleStart) return s;
  }
  return cycleStart;
}
