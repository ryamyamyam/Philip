/**
 * Story 26 (D-049): the automated PB-2.4 weekly calibration. Pure, tested, lazy (never on the first screen).
 *
 * Every Monday the last two finished Mon–Sun weeks are checked against the planned weekly rate:
 * - A week counts only with enough food logged and enough weigh-ins, no time away, and the same target
 *   plan in force for both weeks (so a fresh plan change gets two clean weeks first). Thresholds:
 *   PB_CALIBRATE (practice, owner-approved 2026-12-10).
 * - A week's rate = the smoothed weight trend's slope over the 21 days up to its Sunday, as % of body
 *   weight a week (`lib/weightTrend.ts`).
 * - Both weeks more than `tolerancePct` off the planned rate, on the same side → Philip offers a change
 *   of ±150 kcal a day (±200 when the gap is worth ≥ 200 kcal a day). Faster than planned = fewer kcal.
 * - The change keeps protein as it is (PB-2.4: never protein) and moves carbs and fat in their current
 *   ratio (owner, 2026-12-10). Never below the calorie floor (PB-7.1) or the fat floor (PB-3.2); never
 *   above the calculator's ceiling. Safety constants in `lib/targets.ts` are not touched.
 * - Nothing changes without his Yes. The new plan is appended (target plans are append-only) and keeps
 *   the old plan line, carb days (re-split) and the running total of calibration (`calibrationKcal`) so a
 *   later weigh-in refresh keeps the learned offset.
 */
import type { CycleRecord, Macros, Profile, Sex, TargetPlan, Weekday, YMD } from '../../db/types';
import { addDays, daysBetween, startOfWeek } from '../date';
import { planForDate } from '../nutrition';
import { fatFloorG, KCAL_PER_KG, PB_CALIBRATE, PB_GUARD } from '../playbook/rules';
import { SAFETY } from '../targets';
import { weightPlanLine } from '../weight';
import { trendSlope, type WeightPoint } from '../weightTrend';
import { measuredMaintenance, type IntakeRow } from './maintenance';

export interface CalibWeek {
  start: YMD;
  end: YMD;
  loggedDays: number;
  weighIns: number;
  /** Signed % of body weight a week, or null when the week doesn't count. */
  ratePct: number | null;
  /** Why the week doesn't count. */
  skip: 'food' | 'weighIns' | 'away' | 'noTrend' | null;
}

export type CalibReason = 'noPlan' | 'noRate' | 'freshPlan' | 'weeks' | 'onTarget' | 'split' | 'snoozed' | 'answered' | 'floor';

export interface CalibOffer {
  kind: 'offer';
  /** Monday of the check (one offer per week). */
  week: YMD;
  planId: number | null;
  plannedPct: number;
  /** Older week first. */
  weeks: [CalibWeek, CalibWeek];
  /** Signed kcal a day. */
  deltaKcal: number;
  from: Macros;
  to: Macros;
  maintenanceKcal: number | null;
}

export type CalibCheck = CalibOffer | { kind: 'none'; reason: CalibReason; weeks?: [CalibWeek, CalibWeek] };

export interface CalibState {
  /** Weeks (Mondays) already answered. */
  answered?: Record<YMD, 'yes' | 'no'>;
  /** Last "Not now" (date): no new offer for `snoozeDays`. */
  lastNo?: YMD | null;
}

type CycleLike = Pick<CycleRecord, 'phase' | 'goal'> & Partial<Pick<CycleRecord, 'breaks' | 'endedEarly'>>;

export interface CalibInput {
  today: YMD;
  weights: readonly WeightPoint[];
  food: readonly IntakeRow[];
  plans: readonly TargetPlan[];
  /** The running cycle (its goal's weekly rate is the plan), or null. */
  cycle: CycleLike | null;
  profile: Pick<Profile, 'weeklyRateKg' | 'targetWeightKg' | 'goal'> & { sex: Sex | null; weightKg: number | null };
  /** Reference weight for the fat floor (kg). */
  refKg: number | null;
  /** Other days away (logged breaks outside the cycle). */
  away?: (d: YMD) => boolean;
  state?: CalibState | null;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Planned weekly rate (% body weight, signed): the running cycle's goal, else the calculated plan's line. */
export function plannedRatePct(i: Pick<CalibInput, 'cycle' | 'plans' | 'profile' | 'today'>): number | null {
  const c = i.cycle && !i.cycle.endedEarly ? i.cycle : null;
  if (c) return c.phase === 'maintain' ? 0 : (c.phase === 'gain' ? 1 : -1) * Math.abs(c.goal.weeklyRatePct);
  const line = weightPlanLine(i.plans, i.profile, i.today);
  if (!line || !(line.startKg > 0)) return null;
  return r2((line.rateKg / line.startKg) * 100);
}

function weekFacts(i: CalibInput, start: YMD, away: (d: YMD) => boolean, planFrom: YMD | null = null): CalibWeek {
  const end = addDays(start, 6);
  const inWeek = (d: YMD) => d >= start && d <= end;
  let anyAway = false;
  for (let d = start; d <= end; d = addDays(d, 1)) if (away(d)) anyAway = true;
  const kcal = new Map<YMD, number>();
  for (const f of i.food) if (inWeek(f.date)) kcal.set(f.date, (kcal.get(f.date) ?? 0) + f.calories);
  const loggedDays = [...kcal.values()].filter((k) => k >= PB_CALIBRATE.forgottenDayKcal).length;
  const weighIns = new Set(i.weights.filter((w) => inWeek(w.date)).map((w) => w.date)).size;
  const base = { start, end, loggedDays, weighIns };
  if (anyAway) return { ...base, ratePct: null, skip: 'away' };
  if (loggedDays < PB_CALIBRATE.weekLoggedDays) return { ...base, ratePct: null, skip: 'food' };
  if (weighIns < PB_CALIBRATE.weekWeighIns) return { ...base, ratePct: null, skip: 'weighIns' };
  /**
   * Story 39 (G-A6): the rate window never reaches back past the plan it is judging.
   *
   * The window is 21 days and a plan only has to be 14 days old to be checked, so after a switch
   * between cutting and bulking up to a week of the old phase was averaged into the new plan's pace --
   * a cut's last week dragged a fresh bulk's rate down and Philip offered to feed it more. With too
   * few readings since the switch the week reports no trend, which is the honest answer.
   */
  const windowFrom = addDays(end, -(PB_CALIBRATE.rateWindowDays - 1));
  const from = planFrom && planFrom > windowFrom ? planFrom : windowFrom;
  const ws = i.weights.filter((w) => w.date >= from && w.date <= end);
  const slope = trendSlope(ws, end);
  const kg = ws.length ? ws.reduce((a, w) => a + w.weightKg, 0) / ws.length : 0;
  if (slope === null || !(kg > 0)) return { ...base, ratePct: null, skip: 'noTrend' };
  return { ...base, ratePct: r2((slope / kg) * 100), skip: null };
}

/** The weekly check for `today` (pure). */
export function calibrationCheck(i: CalibInput): CalibCheck {
  const mon = startOfWeek(i.today);
  const st = i.state ?? {};
  if (st.answered?.[mon]) return { kind: 'none', reason: 'answered' };
  if (st.lastNo && daysBetween(st.lastNo, i.today) < PB_CALIBRATE.snoozeDays) return { kind: 'none', reason: 'snoozed' };
  const plan = planForDate(i.plans, i.today);
  if (!plan) return { kind: 'none', reason: 'noPlan' };
  const planned = plannedRatePct(i);
  if (planned === null) return { kind: 'none', reason: 'noRate' };
  const s2 = addDays(mon, -14);
  // One plan in force for both weeks (and nothing newer since).
  if (plan.effectiveFrom > s2) return { kind: 'none', reason: 'freshPlan' };
  const cycleAway = (d: YMD) => !!i.cycle?.breaks?.some((b) => d >= b.start && d <= b.end);
  const away = (d: YMD) => cycleAway(d) || !!i.away?.(d);
  const weeks: [CalibWeek, CalibWeek] = [weekFacts(i, s2, away, plan.effectiveFrom), weekFacts(i, addDays(mon, -7), away, plan.effectiveFrom)];
  if (weeks.some((w) => w.ratePct === null)) return { kind: 'none', reason: 'weeks', weeks };
  const diffs = weeks.map((w) => (w.ratePct as number) - planned);
  const tol = PB_CALIBRATE.tolerancePct + 1e-9;
  if (diffs.some((d) => Math.abs(d) <= tol)) return { kind: 'none', reason: 'onTarget', weeks };
  if (Math.sign(diffs[0]!) !== Math.sign(diffs[1]!)) return { kind: 'none', reason: 'split', weeks };
  const kg = i.weights.filter((w) => w.date <= weeks[1].end).sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.weightKg ?? i.profile.weightKg ?? 0;
  const meanDiff = (diffs[0]! + diffs[1]!) / 2;
  const gapKcal = Math.abs(((meanDiff / 100) * kg * KCAL_PER_KG) / 7);
  const step = gapKcal >= PB_CALIBRATE.bigGapKcal ? PB_CALIBRATE.bigStepKcal : PB_CALIBRATE.stepKcal;
  const wanted = -Math.sign(meanDiff) * step;
  const from = pick(plan);
  const to = shiftKcal(from, wanted, i.profile.sex, i.refKg);
  if (!to || Math.abs(to.calories - from.calories) < PB_CALIBRATE.stepKcal / 3) return { kind: 'none', reason: 'floor', weeks };
  const m = measuredMaintenance({ today: addDays(mon, -1), food: i.food, weights: i.weights, skip: away });
  return { kind: 'offer', week: mon, planId: plan.id ?? null, plannedPct: planned, weeks, deltaKcal: to.calories - from.calories, from, to, maintenanceKcal: m.kcal };
}

const pick = (m: Macros): Macros => ({ calories: m.calories, proteinG: m.proteinG, fatG: m.fatG, carbsG: m.carbsG });

/**
 * PB-2.4: move a day's calories by `delta`, protein unchanged, carbs and fat in their current ratio.
 * Clamped to the calorie floor and ceiling; fat never under the fat floor (carbs take the rest).
 * Null when no carbs or fat are left to move.
 */
export function shiftKcal(m: Macros, delta: number, sex: Sex | null, refKg: number | null): Macros | null {
  const floor = PB_GUARD.calorieFloor[sex ?? 'female'];
  const target = Math.min(SAFETY.calorieCeiling, Math.max(floor, m.calories + delta));
  const pK = m.proteinG * 4;
  const cfOld = m.fatG * 9 + m.carbsG * 4;
  const cfNew = target - pK;
  if (!(cfOld > 0) || cfNew <= 0) return null;
  const fatShare = (m.fatG * 9) / cfOld;
  let fatG = Math.round((cfNew * fatShare) / 9);
  if (refKg && refKg > 0) fatG = Math.max(fatG, Math.ceil(fatFloorG(target, refKg)));
  const carbsG = Math.round((cfNew - fatG * 9) / 4);
  if (carbsG < 0) return null;
  return { calories: Math.round(pK + fatG * 9 + carbsG * 4), proteinG: m.proteinG, fatG, carbsG };
}

/** Shift every weekday override the same way (plans without carb days); carb-day plans are re-split by the caller. */
export function shiftOverrides(o: TargetPlan['weekdayOverrides'], delta: number, sex: Sex | null, refKg: number | null): TargetPlan['weekdayOverrides'] {
  if (!o) return o ?? null;
  const out: NonNullable<TargetPlan['weekdayOverrides']> = {};
  for (const k of [0, 1, 2, 3, 4, 5, 6] as Weekday[]) {
    const v = o[k];
    if (v) out[k] = shiftKcal(v, delta, sex, refKg) ?? pick(v);
  }
  return out;
}

/** The plan a Yes writes: effective today, the old plan's inputs plus the calibration record. */
export function calibratedPlan(
  offer: CalibOffer,
  old: TargetPlan,
  today: YMD,
  weekdayOverrides: TargetPlan['weekdayOverrides'],
  line: { lineStartKg: number; lineStartDate: YMD } | null,
): Omit<TargetPlan, 'id' | 'createdAt'> {
  const snap = old.inputsSnapshot;
  const prior = typeof snap?.calibrationKcal === 'number' ? snap.calibrationKcal : 0;
  return {
    effectiveFrom: today,
    ...offer.to,
    method: old.method,
    inputsSnapshot: snap
      ? {
          ...snap,
          ...(line ?? {}),
          source: 'calibrate',
          calibrationKcal: prior + offer.deltaKcal,
          calibration: { week: offer.week, deltaKcal: offer.deltaKcal, plannedPct: offer.plannedPct, ratePct: offer.weeks.map((w) => w.ratePct), maintenanceKcal: offer.maintenanceKcal },
        }
      : null,
    weekdayOverrides,
  };
}

