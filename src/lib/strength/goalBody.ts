/**
 * Story 36 (OBS-8C73DF): how long until he lifts what his goal body lifts.
 *
 * There is no research that turns a body composition into an absolute lift, so nothing here is
 * read off a population table. It is built from his own numbers: strength tracks lean mass, and
 * across people it scales with lean mass to a power well under 1 (allometric scaling - a heavier
 * lifter lifts more in total and less for each kilogram he carries). PB_GOAL_BODY.leanExponent
 * holds that power. So the lift expected of him at his goal body is the lift he has now, scaled by
 * how much more lean mass the goal body carries.
 *
 * It is a model of his own trend, not a promise, and the panel says so.
 */
import { PB_GOAL_BODY } from '../playbook/rules';
import { addDays, daysBetween } from '../date';
import type { YMD } from '../../db/types';
import { plannedAt, type PlannedLine } from './e1rm';

/** Lean mass (kg) from a weight and a body-fat percentage. */
export function leanKg(weightKg: number, bodyFatPct: number): number {
  return weightKg * (1 - bodyFatPct / 100);
}

/**
 * The e1RM expected at the goal body: what he lifts now scaled by the lean-mass ratio raised to
 * the allometric power. Equal lean mass gives back the same number.
 */
export function goalLiftKg(nowKg: number, nowLeanKg: number, goalLeanKg: number): number | null {
  if (!(nowKg > 0) || !(nowLeanKg > 0) || !(goalLeanKg > 0)) return null;
  return Math.round(nowKg * (goalLeanKg / nowLeanKg) ** PB_GOAL_BODY.leanExponent * 10) / 10;
}

export type GoalBodyEta =
  | { kind: 'reached' }
  /** The plan does not climb (a cut holds the line), so no date can be read off it. */
  | { kind: 'flat' }
  | { kind: 'date'; date: YMD; days: number };

/**
 * When the planned e1RM line reaches that lift. The same line the Big 4 charts draw, so the date
 * agrees with what he sees there.
 */
export function goalBodyEta(line: PlannedLine, target: number, today: YMD): GoalBodyEta {
  const now = plannedAt(line, today);
  if (now >= target) return { kind: 'reached' };
  if (!(line.perWeek > 0)) return { kind: 'flat' };
  const days = Math.ceil(((target - now) / line.perWeek) * 7);
  if (days > PB_GOAL_BODY.maxDays) return { kind: 'flat' };
  return { kind: 'date', date: addDays(today, days), days };
}

export interface GoalBodyRow {
  target: number;
  eta: GoalBodyEta;
}

/** One lift's row, or null when a number it needs is missing. Nothing is guessed. */
export function goalBodyRow(input: {
  nowKg: number | null;
  nowWeightKg: number | null;
  nowBodyFatPct: number | null;
  goalWeightKg: number | null;
  goalBodyFatPct: number | null;
  line: PlannedLine | null;
  today: YMD;
}): GoalBodyRow | null {
  const { nowKg, nowWeightKg, nowBodyFatPct, goalWeightKg, goalBodyFatPct, line, today } = input;
  if (nowKg == null || nowWeightKg == null || nowBodyFatPct == null || goalWeightKg == null || goalBodyFatPct == null || !line) return null;
  const target = goalLiftKg(nowKg, leanKg(nowWeightKg, nowBodyFatPct), leanKg(goalWeightKg, goalBodyFatPct));
  if (target === null) return null;
  return { target, eta: goalBodyEta(line, target, today) };
}

/** Days between two dates, for callers that want the number without the date. */
export const daysTo = (today: YMD, date: YMD): number => daysBetween(today, date);
