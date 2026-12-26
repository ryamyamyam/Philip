/**
 * Story 35 (D-058): the body fat the app coaches from.
 *
 * Body fat is logged with the weigh-in, so it has a history like body weight does. The profile's
 * single `bodyFatPct` (what `targets.ts`, `weighIn.ts`, `replan.ts` and the cycle goal all read) is
 * the mean of the newest readings rather than the last one, because every method is noisy day to day.
 *
 * Only readings that share the newest reading's source are averaged: a scale, a caliper pinch and a
 * DEXA scan do not measure the same thing, so blending them would move the profile for no physical
 * reason. Switching method therefore starts a fresh average from that method alone.
 */
import type { BodyFatSource, WeightEntry, YMD } from '../db/types';
import { addDays } from './date';

/** How many readings from one source the average spans. */
export const BF_AVERAGE_OVER = 3;
/**
 * Story 39 (G-B4): how far back the average reaches. It used to take the newest three whatever their
 * dates, so a reading from three months ago still pulled on today's number and a real change took
 * three weigh-ins to show. Outside the window the newest reading stands on its own.
 */
export const BF_AVERAGE_DAYS = 28;

export interface BodyFatReading {
  pct: number;
  source: BodyFatSource;
  date: YMD;
}

export interface CurrentBodyFat {
  /** Mean of the readings in `from`, to one decimal. */
  pct: number;
  source: BodyFatSource;
  /** The dates that fed the mean, newest first. */
  from: YMD[];
}

/** Every weigh-in that carries a body-fat reading, oldest first. */
export function bodyFatReadings(entries: readonly WeightEntry[]): BodyFatReading[] {
  return entries
    .filter((e): e is WeightEntry & { bodyFatPct: number } => typeof e.bodyFatPct === 'number')
    .map((e) => ({ pct: e.bodyFatPct, source: e.bodyFatSource ?? 'guess', date: e.date }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** The source last used, so the weigh-in form can offer it again. Null before the first reading. */
export function lastBodyFatSource(entries: readonly WeightEntry[]): BodyFatSource | null {
  const all = bodyFatReadings(entries);
  return all[all.length - 1]?.source ?? null;
}

/**
 * The profile's body fat: the mean of the newest `BF_AVERAGE_OVER` readings that share the newest
 * reading's source. Fewer than that from the source means the mean spans what exists, so the very
 * first reading of a new method takes effect at once.
 */
export function currentBodyFat(entries: readonly WeightEntry[]): CurrentBodyFat | null {
  const all = bodyFatReadings(entries);
  const newest = all[all.length - 1];
  if (!newest) return null;
  const source = newest.source;
  // Story 39 (G-B4): the window is measured back from the newest reading, so the average is a window
  // on his recent readings rather than on the day he happens to open the app.
  const from = addDays(newest.date, -BF_AVERAGE_DAYS);
  const same = all.filter((r) => r.source === source && r.date >= from).slice(-BF_AVERAGE_OVER);
  const mean = same.reduce((sum, r) => sum + r.pct, 0) / same.length;
  return {
    pct: Math.round(mean * 10) / 10,
    source,
    from: same.map((r) => r.date).reverse(),
  };
}
