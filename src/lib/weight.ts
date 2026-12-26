/**
 * Weight log helpers for the Progress tab (OBS-F047E3).
 *
 * Expected line: starts at the plan's starting weight on its effectiveFrom date and moves by the
 * weekly rate (the same capped rate the calculator used), stopping at the goal weight.
 * Like the calculator, this is a rough linear projection, not a prediction.
 */
import type { Goal, Profile, TargetPlan, WeightEntry, YMD } from '../db/types';
import { addDays, daysBetween } from './date';
import { resolveRate } from './targets';
import { trendSlope, weightTrend } from './weightTrend';

export interface WeightPlanLine {
  startDate: YMD;
  startKg: number;
  /** Signed kg/week: negative = loss. */
  rateKg: number;
  targetKg: number | null;
}

const GOALS: readonly Goal[] = ['lose', 'maintain', 'gain'];
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * The expected-weight line for the plan active on `today`: the newest calculated plan with a
 * starting weight in its inputs. Manual plans have no starting weight, so they produce no line.
 */
export function weightPlanLine(plans: readonly TargetPlan[], profile: Pick<Profile, 'weeklyRateKg' | 'targetWeightKg' | 'goal'>, today: YMD): WeightPlanLine | null {
  const plan = [...plans]
    .filter((p) => p.method === 'calculated' && p.effectiveFrom <= today && isNum(p.inputsSnapshot?.weightKg))
    .sort((a, b) => (a.effectiveFrom === b.effectiveFrom ? b.createdAt - a.createdAt : a.effectiveFrom < b.effectiveFrom ? 1 : -1))[0];
  if (!plan || !plan.inputsSnapshot) return null;
  const snap = plan.inputsSnapshot;
  // OBS-3037F2: a plan refreshed after a weigh-in keeps the line it replaced, so the status stays honest.
  const keepsLine = isNum(snap.lineStartKg) && typeof snap.lineStartDate === 'string';
  const startKg = keepsLine ? (snap.lineStartKg as number) : (snap.weightKg as number);
  const startDate = keepsLine ? (snap.lineStartDate as YMD) : plan.effectiveFrom;
  const goal: Goal = typeof snap.goal === 'string' && (GOALS as readonly string[]).includes(snap.goal) ? (snap.goal as Goal) : (profile.goal ?? 'maintain');
  const requested = profile.weeklyRateKg != null ? Math.abs(profile.weeklyRateKg) : isNum(snap.weeklyRateKg) ? snap.weeklyRateKg : null;
  const { rateKg } = resolveRate(goal, startKg, requested);
  const sign = goal === 'lose' ? -1 : goal === 'gain' ? 1 : 0;
  const targetKg = isNum(snap.targetWeightKg) ? snap.targetWeightKg : profile.targetWeightKg;
  return { startDate, startKg, rateKg: sign * rateKg, targetKg: goal === 'maintain' ? null : targetKg ?? null };
}

/** Expected weight on a date. Flat before the start; never moves past the goal weight. */
export function expectedWeightOn(line: WeightPlanLine, date: YMD): number {
  const days = Math.max(0, daysBetween(line.startDate, date));
  const raw = line.startKg + (line.rateKg * days) / 7;
  if (line.targetKg == null || line.rateKg === 0) return round1(raw);
  return round1(line.rateKg < 0 ? Math.max(raw, line.targetKg) : Math.min(raw, line.targetKg));
}

/** Estimated date the goal weight is reached on the expected line, or null if it never is. */
export function goalDate(line: WeightPlanLine): YMD | null {
  if (line.targetKg == null || line.rateKg === 0) return null;
  const delta = line.targetKg - line.startKg;
  if (delta === 0 || Math.sign(delta) !== Math.sign(line.rateKg)) return null;
  return addDays(line.startDate, Math.ceil((Math.abs(delta / line.rateKg) * 7)));
}

/** Most recent entry on or before a date. */
export function latestWeight(entries: readonly WeightEntry[], onOrBefore?: YMD): WeightEntry | null {
  let best: WeightEntry | null = null;
  for (const e of entries) if ((!onOrBefore || e.date <= onOrBefore) && (!best || e.date > best.date)) best = e;
  return best;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Accepted body-weight range for the log (kg), same as the calculator's input check. */
export const WEIGHT_LOG_RANGE = { min: 35, max: 300 } as const;

export type WeightStatus = 'onTrack' | 'ahead' | 'behind' | 'off' | 'reached' | 'needMore';

export interface WeightProgress {
  status: WeightStatus;
  /** Latest actual minus the plan on that date (kg, signed). Null without a plan or an entry. */
  diffKg: number | null;
  /** Actual trend in kg/week (the smoothed trend's slope), or null with too little data. */
  actualRateKg: number | null;
  /** Plan value for today (kg), or null without a plan. */
  expectedTodayKg: number | null;
  /**
   * Story 39 (G-B11): the weight the status above was measured from -- the smoothed trend where there is
   * one, else the latest weigh-in. "Ahead of plan by 1.6 kg" read as a contradiction of the headline,
   * which shows the last weigh-in, because the two are different numbers.
   */
  basisKg: number | null;
  /** True when `basisKg` is the smoothed trend rather than a single weigh-in. */
  basisIsTrend: boolean;
}

/** Within this distance of the plan line counts as on track. Body weight moves ~0.5 kg day to day. */
export const ON_TRACK_KG = 0.5;

/** Trend in kg/week (Story 26: the one smoothed trend's slope, `lib/weightTrend.ts`), or null. */
export function weeklyTrend(entries: readonly WeightEntry[], today: YMD): number | null {
  return trendSlope(entries, today);
}

/**
 * "Am I growing at the rate I want?" — compares the latest weigh-in with the plan line.
 * Ahead/behind are relative to the plan's direction (gaining faster than planned on a bulk = ahead).
 */
export function weightProgress(entries: readonly WeightEntry[], line: WeightPlanLine | null, today: YMD): WeightProgress {
  const latest = latestWeight(entries, today);
  const actualRateKg = weeklyTrend(entries, today);
  const expectedTodayKg = line ? expectedWeightOn(line, today) : null;
  if (!latest || !line) return { status: 'needMore', diffKg: null, actualRateKg, expectedTodayKg, basisKg: null, basisIsTrend: false };
  // Story 26: judged on the smoothed trend when there is one, else the latest weigh-in.
  const tr = weightTrend(entries, today);
  const nowKg = tr ? tr.kg : latest.weightKg;
  const nowDate = tr ? tr.asOf : latest.date;
  const diffKg = round1(nowKg - expectedWeightOn(line, nowDate));
  const dir = Math.sign(line.rateKg);
  const basis = { basisKg: round1(nowKg), basisIsTrend: !!tr };
  if (line.targetKg != null && dir !== 0 && (nowKg - line.targetKg) * dir >= 0) {
    return { status: 'reached', diffKg, actualRateKg, expectedTodayKg, ...basis };
  }
  let status: WeightStatus;
  if (Math.abs(diffKg) <= ON_TRACK_KG) status = 'onTrack';
  else if (dir === 0) status = 'off';
  else status = diffKg * dir > 0 ? 'ahead' : 'behind';
  return { status, diffKg, actualRateKg, expectedTodayKg, ...basis };
}
