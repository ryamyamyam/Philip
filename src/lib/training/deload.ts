/**
 * Story 20 (D-043, PB-9.2): does the deload still make sense after a break? Pure.
 *
 * A break of PB_BREAK.deloadSkip.minDays+ days counts as the deload when the cycle's deload comes within
 * PB_BREAK.deloadSkip.withinWeeks training weeks of coming back. Then, before the deload starts, Philip
 * asks: "Skip the deload" (his pick) or "Keep the deload". Skipping closes the deload sessions and ends
 * the cycle; the next one starts through the usual cycle briefing, where only the lifts whose + sets
 * since coming back hit their target get the usual TM step (the rest repeat their TM).
 */
import type { IsoWeekday, WeekDays, WorkoutSession, YMD } from '../../db/types';
import { addDays, daysBetween } from '../date';
import { PB_BREAK } from '../playbook/rules';
import { breakDays, type CycleBreak } from './breaks';
import { DELOAD_WEEK, LIFTS, type LiftId } from './program';
import { cycleOutcomes, nextSessionRef } from './progress';
import { dayOrderFor, planDates, type DayOrderSource } from './schedule';

export interface DeloadCall {
  choice: 'skip' | 'keep';
  at: number;
  /** Last day of the break the call is about (he came back the day after). */
  since: YMD;
  /** Skip: the lifts that get the usual TM step at the next cycle start. */
  stepLifts: LiftId[];
  /** Skip: the deload sessions closed as skipped (Undo removes them). */
  skippedIds: string[];
}

export interface DeloadQuestion {
  since: YMD;
  /** Days away of that break. */
  days: number;
  /** When the deload would start. */
  deloadDate: YMD;
  /** Lifts whose + sets since coming back hit their target (they step up on Skip). */
  stepLifts: LiftId[];
}

export interface DeloadInput {
  today: YMD;
  cycle: { index: number; breaks?: readonly CycleBreak[] | undefined; deloadCall?: DeloadCall | undefined };
  sessions: readonly WorkoutSession[];
  program: { trainingDays?: readonly IsoWeekday[] | null; weekDays?: WeekDays | null } & DayOrderSource;
}

/** PB-9.2 rule on its own: does a break ending `breakEnd` count as a deload starting `deloadDate`? */
export function breakCountsAsDeload(b: { start: YMD; end: YMD }, deloadDate: YMD): boolean {
  if (breakDays(b) < PB_BREAK.deloadSkip.minDays) return false;
  const back = addDays(b.end, 1);
  return deloadDate >= back && daysBetween(back, deloadDate) <= PB_BREAK.deloadSkip.withinWeeks * 7;
}

/**
 * Lifts whose deciding sets in this cycle after `since` all hit their target (at least one logged).
 *
 * PB-9.2 (update, D-066): in Blocks B and D the deciding set is the rated last set, and `cycleOutcome` needs
 * `PB_PROGRESS.minRated` of them before it calls a cycle a hit. A stretch after a break is short by nature:
 * with one session per lift left before the deload it can only hold one rated set, so it read 'unrated' and
 * the lift repeated its TM however well he lifted (squat 105 x 6 at RIR 2 and bench 72.5 x 6 at RIR 4 on
 * Dec 20-21 held at cycle 3). An 'unrated' stretch means "too few sets to rate on their own", not "missed":
 * every deciding set in it was done at its full reps. It now steps when the whole cycle hit as well. A miss
 * or pain after the break, or anywhere in the cycle, still holds the lift.
 */
export function stepLiftsSince(sessions: readonly WorkoutSession[], cycle: number, since: YMD): LiftId[] {
  const after = cycleOutcomes(sessions.filter((s) => s.date > since), cycle);
  const whole = cycleOutcomes(sessions, cycle);
  return LIFTS.filter((l) => after[l] === 'hit' || (after[l] === 'unrated' && whole[l] === 'hit'));
}

/** The question to ask now, or null: the deload is next, not started, and a qualifying break came before it. */
export function deloadQuestion(i: DeloadInput): DeloadQuestion | null {
  const { cycle, sessions, program, today } = i;
  if (cycle.deloadCall) return null;
  const next = nextSessionRef(sessions, cycle.index, program);
  if (!next || next.week !== DELOAD_WEEK) return null;
  if (sessions.some((s) => s.cycle === cycle.index && s.week === DELOAD_WEEK && s.status !== 'skipped')) return null;
  const planned = planDates({ today, trainingDays: program.trainingDays ?? null, sessions, cycle: cycle.index, weekDays: program.weekDays ?? null, order: program, breaks: cycle.breaks ?? [] });
  const deloadDate = planned.find((p) => p.week === DELOAD_WEEK)?.date;
  if (!deloadDate) return null;
  const b = [...(cycle.breaks ?? [])]
    .filter((x) => x.end < today && breakCountsAsDeload(x, deloadDate))
    .sort((a, c) => (a.end < c.end ? 1 : -1))[0];
  if (!b) return null;
  return { since: b.end, days: breakDays(b), deloadDate, stepLifts: stepLiftsSince(sessions, cycle.index, b.end) };
}

/** The deload sessions Skip closes: every week-4 day not done yet, in the cycle's day order. */
export function deloadRefs(sessions: readonly WorkoutSession[], cycle: number, order: DayOrderSource | null | undefined) {
  const closed = new Set(sessions.filter((s) => s.cycle === cycle && s.week === DELOAD_WEEK).map((s) => s.day));
  return dayOrderFor(order, cycle, DELOAD_WEEK)
    .filter((d) => !closed.has(d))
    .map((day) => ({ week: DELOAD_WEEK, day }));
}

/**
 * The TM step for one lift at the next cycle start after a skipped deload (PB-9.2): the usual step only
 * when `stepLifts` has it; otherwise the TM repeats.
 */
export const stepsAfterSkip = (call: DeloadCall | undefined, lift: LiftId): boolean => !call || call.choice !== 'skip' || call.stepLifts.includes(lift);
