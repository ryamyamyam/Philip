/**
 * Story 26 (D-049, PB-2.4): measured maintenance from his own logs. Pure, tested.
 *
 *   measured maintenance = average intake on logged days − trend slope (kg/day) × 7,700
 *
 * The slope is the one smoothed weight trend's (`lib/weightTrend.ts`) over the same days, so a single
 * estimated or salty endpoint (e.g. a guessed starting weight) can't skew it, which the old
 * start-to-now difference could. 7,700 kcal per kg is a rough average (PB-2.3).
 *
 * Trusted only when (practice thresholds, PB_CALIBRATE):
 * - at least half the counted days have food logged and 10+ logged days, and
 * - 4+ weigh-ins spanning 10+ days in the window.
 * Days with under 300 kcal are forgotten days, not fasts. Days in `skip` (time away) don't count at all.
 * It still assumes logged days are typical, which is why the engine keeps the formula beside it.
 */
import type { YMD } from '../../db/types';
import { addDays, daysBetween } from '../date';
import { KCAL_PER_KG, PB_CALIBRATE } from '../playbook/rules';
import { trendSlope, type WeightPoint } from '../weightTrend';

export interface IntakeRow {
  date: YMD;
  calories: number;
}

export interface MaintenanceInput {
  today: YMD;
  /** Earliest day to count (e.g. a goal's start). The window is never longer than PB_CALIBRATE.windowDays. */
  from?: YMD;
  /** Food entries or day totals; summed per day. */
  food: readonly IntakeRow[];
  weights: readonly WeightPoint[];
  /** Days to leave out (time away). */
  skip?: (date: YMD) => boolean;
}

export interface Maintenance {
  /** Null when not trusted. */
  kcal: number | null;
  reliable: boolean;
  days: number;
  loggedDays: number;
  avgKcal: number | null;
  kgPerWeek: number | null;
  weighIns: number;
}

export function measuredMaintenance(i: MaintenanceInput): Maintenance {
  /**
   * Story 39 (G-B3): today is left out. A day half logged counted as a whole one, so measured
   * maintenance read low all morning and climbed through the evening as he caught the log up -- and
   * every calorie decision made off it moved with the time of day.
   */
  const last = addDays(i.today, -1);
  const earliest = addDays(last, -(PB_CALIBRATE.windowDays - 1));
  const from = i.from && i.from > earliest ? i.from : earliest;
  const skip = i.skip ?? (() => false);
  const inWin = (d: YMD) => d >= from && d <= last && !skip(d);
  let days = 0;
  for (let d = from; d <= last; d = addDays(d, 1)) if (!skip(d)) days++;
  const byDay = new Map<YMD, number>();
  for (const f of i.food) if (inWin(f.date)) byDay.set(f.date, (byDay.get(f.date) ?? 0) + f.calories);
  const logged = [...byDay.values()].filter((k) => k >= PB_CALIBRATE.forgottenDayKcal);
  const avgKcal = logged.length ? logged.reduce((a, b) => a + b, 0) / logged.length : null;
  const ws = i.weights.filter((w) => w.date >= from && w.date <= i.today);
  const wDays = [...new Set(ws.map((w) => w.date))].sort();
  const span = wDays.length > 1 ? daysBetween(wDays[0]!, wDays[wDays.length - 1]!) : 0;
  const kgPerWeek = trendSlope(ws, i.today);
  const reliable =
    days > 0 &&
    logged.length >= PB_CALIBRATE.minLoggedDays &&
    logged.length / days >= PB_CALIBRATE.minCoverage &&
    wDays.length >= PB_CALIBRATE.minWeighIns &&
    span >= PB_CALIBRATE.minWeighSpanDays &&
    kgPerWeek !== null &&
    avgKcal !== null;
  const kcal = reliable ? Math.round((avgKcal! - ((kgPerWeek! / 7) * KCAL_PER_KG)) / 10) * 10 : null;
  return { kcal, reliable, days, loggedDays: logged.length, avgKcal: avgKcal === null ? null : Math.round(avgKcal), kgPerWeek, weighIns: wDays.length };
}
