/**
 * Story 26 (D-049, PB-6.1 update): the one smoothed weight trend. Pure, tested, tiny (eager).
 *
 * Every screen and engine that needs "his weight now" or "how fast it moves" reads this, so Home,
 * Progress, Goals, the weigh-in review, measured maintenance (PB-2.4) and Philip's brief agree.
 *
 * Method (research for the idea, practice for the numbers): an exponentially weighted linear fit over
 * the last 28 days, half-life 7 days. Weigh-ins are voluntary and uneven (PB-6.2, ~2 a week), so the
 * weights follow the calendar, not the count of entries. A fit, unlike a plain moving average, does
 * not lag behind a steady bulk or cut. Same-day weigh-ins are averaged first, and readings far off the
 * line are down-weighted (Huber, 0.5 kg), so one salty day or typo can't swing it.
 *
 * - kg: the fit's value on the latest weigh-in day (never extrapolated past it). With fewer than 3
 *   weigh-ins or under 10 days between first and last, the weighted mean instead (no slope to trust).
 * - kgPerWeek: the fit's slope, with 2+ weigh-ins spanning 7+ days.
 * - Null without 2+ weigh-ins in the last 7 days (the owner's "about twice a week", unchanged from the
 *   old 7-day average), so one stale reading never stands in for "now". The slope still uses all 28 days.
 * - confidence: 'solid' with 4+ weigh-ins in the last 14 days, else 'rough' (PB-6.2 wording).
 */
import type { YMD } from '../db/types';
import { addDays, daysBetween } from './date';

export const TREND_RULES = {
  windowDays: 28,
  halfLifeDays: 7,
  /** A "now" value needs `recentMin` weigh-in days within the last `recentDays` days. */
  recentDays: 7,
  recentMin: 2,
  /** A slope needs this many days between the first and last weigh-in. */
  slopeSpanDays: 7,
  /** The fitted value (rather than the weighted mean) needs this many points and days. */
  fitPoints: 3,
  fitSpanDays: 10,
  solidIn14: 4,
  /** Readings further than this from the line (kg) are down-weighted (Huber). PB-6.1: daily swings 0.5–2 kg. */
  huberKg: 0.5,
  /**
   * Story 39 (G-A3): a lone reading this far (kg) from the rest of the window waits for a second one
   * before it leads the trend.
   *
   * Huber weighting alone could not catch this. With 80, 80.1, 80.2 and then 88, the fit simply tilts:
   * a steep line passes close to all four, so no reading looks like an outlier and the trend came out
   * at 87.7 kg and called itself solid. A typo and a real 8 kg week look identical to a line fit, so
   * the question is not how far the point is from the line but whether anything else agrees with it.
   */
  outlierKg: 2.5,
  /** A second reading within this many days, within `outlierKg` of it, confirms the jump. */
  outlierConfirmDays: 4,
} as const;

export interface WeightPoint {
  date: string;
  weightKg: number;
}

export interface WeightTrend {
  /** Smoothed weight on `asOf` (kg). */
  kg: number;
  /** Signed kg per week, or null with too short a span. */
  kgPerWeek: number | null;
  /** Signed % of body weight per week, or null. */
  pctPerWeek: number | null;
  /** The latest weigh-in day the value describes. */
  asOf: YMD;
  /** Weigh-in days in the last 14 days up to `date`. */
  n14: number;
  confidence: 'solid' | 'rough';
  /**
   * Story 39 (G-A3): weigh-in days left out of the fit as unconfirmed outliers. They stay in the log
   * and on the chart; they just do not lead the trend until a second reading agrees with them.
   */
  ignored: YMD[];
}

/** The trend as of `date` (inclusive), or null (see file comment). */
export function weightTrend(entries: readonly WeightPoint[], date: string): WeightTrend | null {
  return fitTrend(entries, date, true);
}

/**
 * The slope alone (kg/week), without the "2 in the last 7 days" rule: one weigh-in a week still shows
 * which way he's moving. Same fit, same 28 days.
 */
export function trendSlope(entries: readonly WeightPoint[], date: string): number | null {
  return fitTrend(entries, date, false)?.kgPerWeek ?? null;
}

function fitTrend(entries: readonly WeightPoint[], date: string, needRecent: boolean): WeightTrend | null {
  const from = addDays(date, -(TREND_RULES.windowDays - 1));
  const byDay = new Map<string, { s: number; n: number }>();
  for (const e of entries) {
    if (e.date < from || e.date > date || !Number.isFinite(e.weightKg)) continue;
    const d = byDay.get(e.date) ?? { s: 0, n: 0 };
    d.s += e.weightKg;
    d.n += 1;
    byDay.set(e.date, d);
  }
  const all = [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([d, v]) => ({ d, y: v.s / v.n }));
  const { kept: pts, ignored } = withoutLoneOutliers(all);
  const recentFrom = addDays(date, -(TREND_RULES.recentDays - 1));
  // Story 39 (G-A3): he did weigh in, so the "is this recent enough" rule counts every reading. Only
  // the fit leaves an unconfirmed outlier out -- otherwise one typo would mean no trend at all.
  if (pts.length < 2 || (needRecent && all.filter((p) => p.d >= recentFrom).length < TREND_RULES.recentMin)) return null;
  const last = pts[pts.length - 1]!;
  const xs = pts.map((p) => daysBetween(last.d, p.d)); // ≤ 0, latest = 0
  const base = xs.map((x) => 0.5 ** (-x / TREND_RULES.halfLifeDays));
  // Huber reweighting (10 rounds, converged): a reading far off the line (a salty day, a typo) counts less,
  // so the newest weigh-in can't drag the trend by itself.
  let ws = base;
  let mx = 0;
  let my = 0;
  let sxx = 0;
  let slopeRaw = 0;
  for (let round = 0; round < 10; round++) {
    const W = ws.reduce((a, b) => a + b, 0);
    mx = xs.reduce((a, x, i) => a + x * ws[i]!, 0) / W;
    my = pts.reduce((a, p, i) => a + p.y * ws[i]!, 0) / W;
    sxx = xs.reduce((a, x, i) => a + ws[i]! * (x - mx) ** 2, 0);
    const sxy = xs.reduce((a, x, i) => a + ws[i]! * (x - mx) * (pts[i]!.y - my), 0);
    slopeRaw = sxx > 0 ? sxy / sxx : 0;
    const [b, cx, cy] = [slopeRaw, mx, my];
    ws = base.map((w0, i) => {
      const r = Math.abs(pts[i]!.y - (cy + b * (xs[i]! - cx)));
      return r > TREND_RULES.huberKg ? (w0 * TREND_RULES.huberKg) / r : w0;
    });
  }
  const span = -xs[0]!;
  const slope = span >= TREND_RULES.slopeSpanDays && sxx > 0 ? slopeRaw : null; // kg/day
  const fit = slope !== null && pts.length >= TREND_RULES.fitPoints && span >= TREND_RULES.fitSpanDays;
  const kg = fit ? my + slope * (0 - mx) : my;
  const n14 = pts.filter((p) => p.d > addDays(date, -14)).length;
  const kgPerWeek = slope === null ? null : r2(slope * 7);
  return {
    kg: Math.round(kg * 100) / 100,
    kgPerWeek,
    pctPerWeek: kgPerWeek === null || kg <= 0 ? null : r2((slope! * 7 * 100) / kg),
    asOf: last.d as YMD,
    n14,
    confidence: n14 >= TREND_RULES.solidIn14 ? 'solid' : 'rough',
    ignored,
  };
}

/**
 * Story 39 (G-A3): drops readings that nothing else agrees with.
 *
 * A reading counts as lone when it sits more than `outlierKg` from the median of the others and no
 * other reading within `outlierConfirmDays` is within `outlierKg` of it. Two readings that agree with
 * each other are a real change and both stay, however big the step. Never drops below two readings.
 */
function withoutLoneOutliers<T extends { d: string; y: number }>(pts: readonly T[]): { kept: T[]; ignored: YMD[] } {
  if (pts.length < 3) return { kept: [...pts], ignored: [] };
  const ignored: YMD[] = [];
  const kept = pts.filter((p) => {
    const others = pts.filter((o) => o !== p);
    const ys = others.map((o) => o.y).sort((a, b) => a - b);
    const mid = ys.length % 2 ? ys[(ys.length - 1) / 2]! : (ys[ys.length / 2 - 1]! + ys[ys.length / 2]!) / 2;
    if (Math.abs(p.y - mid) <= TREND_RULES.outlierKg) return true;
    const confirmed = others.some(
      (o) => Math.abs(daysBetween(o.d, p.d)) <= TREND_RULES.outlierConfirmDays && Math.abs(o.y - p.y) <= TREND_RULES.outlierKg,
    );
    if (confirmed) return true;
    ignored.push(p.d as YMD);
    return false;
  });
  return kept.length >= 2 ? { kept, ignored } : { kept: [...pts], ignored: [] };
}

/** The smoothed weight on `date`, or null. */
export const trendKg = (entries: readonly WeightPoint[], date: string): number | null => weightTrend(entries, date)?.kg ?? null;

const r2 = (n: number) => Math.round(n * 100) / 100;
