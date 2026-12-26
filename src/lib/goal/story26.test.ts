/** Story 26 (D-049): one weight trend, measured maintenance, weekly PB-2.4 calibration (pure). */
import { describe, expect, it } from 'vitest';
import type { TargetPlan, WeightEntry } from '../../db/types';
import { addDays } from '../date';
import { PB_CALIBRATE } from '../playbook/rules';
import { trendSlope, weightTrend } from '../weightTrend';
import { calibratedPlan, calibrationCheck, shiftKcal, type CalibInput, type CalibOffer } from './calibrate';
import { measuredMaintenance } from './maintenance';

const w = (date: string, kg: number): WeightEntry => ({ date, weightKg: kg, createdAt: 1, updatedAt: 1 });

/** Weigh-ins every `every` days from `from` to `to`, on a straight line of `perWeek` kg/week. */
function line(from: string, to: string, startKg: number, perWeek: number, every = 3): WeightEntry[] {
  const out: WeightEntry[] = [];
  let d = from;
  let i = 0;
  while (d <= to) {
    out.push(w(d, Math.round((startKg + (perWeek * i) / 7) * 10000) / 10000));
    d = addDays(d, every);
    i += every;
  }
  return out;
}
function food(from: string, to: string, kcal: number) {
  const out: { date: string; calories: number }[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push({ date: d, calories: kcal });
  return out;
}

describe('Story 26: one smoothed weight trend', () => {
  it('a steady line: the trend sits on the latest point and the slope is exact', () => {
    const ws = line('2026-11-16', '2026-12-13', 77, 0.5);
    const tr = weightTrend(ws, '2026-12-13')!;
    expect(tr.kgPerWeek).toBeCloseTo(0.5, 2);
    expect(tr.kg).toBeCloseTo(ws.at(-1)!.weightKg, 1);
    expect(tr.confidence).toBe('solid');
  });

  it('one salty day moves the trend far less than the reading', () => {
    const ws = line('2026-11-16', '2026-12-10', 77, 0);
    const spike = [...ws, w('2026-12-13', 79)];
    const tr = weightTrend(spike, '2026-12-13')!;
    expect(tr.kg).toBeLessThan(77.6);
  });

  it('a real change (several readings) still moves it', () => {
    const ws = [...line('2026-11-16', '2026-12-04', 77, 0), w('2026-12-07', 78), w('2026-12-10', 78), w('2026-12-13', 78)];
    expect(weightTrend(ws, '2026-12-13')!.kg).toBeGreaterThan(77.6);
  });

  it('needs 2 weigh-ins in the last 7 days for a value; the slope only needs 2 over 7+ days', () => {
    const ws = [w('2026-11-20', 77), w('2026-11-27', 77.3), w('2026-12-04', 77.6)];
    expect(weightTrend(ws, '2026-12-06')).toBeNull();
    expect(trendSlope(ws, '2026-12-06')).toBeCloseTo(0.3, 2);
  });

  it('fewer than 4 weigh-ins in 14 days is "rough"', () => {
    const ws = [w('2026-11-20', 77), w('2026-11-28', 77.2), w('2026-12-03', 77.4), w('2026-12-06', 77.5)];
    expect(weightTrend(ws, '2026-12-06')!.confidence).toBe('rough');
  });
});

describe('Story 26: measured maintenance from intake and the trend', () => {
  it('2,900 kcal a day while gaining 0.5 kg/week → about 2,350 kcal', () => {
    const m = measuredMaintenance({ today: '2026-12-13', food: food('2026-11-16', '2026-12-13', 2900), weights: line('2026-11-16', '2026-12-13', 77, 0.5) });
    expect(m.reliable).toBe(true);
    expect(m.kcal).toBe(2350); // 2900 − 0.5 ÷ 7 × 7700
  });

  it('not trusted with too few weigh-ins or food days', () => {
    expect(measuredMaintenance({ today: '2026-12-13', food: food('2026-11-16', '2026-12-13', 2900), weights: [w('2026-12-10', 77), w('2026-12-13', 77.2)] }).kcal).toBeNull();
    expect(measuredMaintenance({ today: '2026-12-13', food: food('2026-12-05', '2026-12-13', 2900), weights: line('2026-11-16', '2026-12-13', 77, 0.5) }).kcal).toBeNull();
  });

  it('forgotten days (under 300 kcal) and days away are left out', () => {
    const f = [...food('2026-11-16', '2026-12-13', 2900).filter((x) => x.date !== '2026-12-01'), { date: '2026-12-01', calories: 100 }];
    const m = measuredMaintenance({ today: '2026-12-13', food: f, weights: line('2026-11-16', '2026-12-13', 77, 0.5), skip: (d) => d >= '2026-11-20' && d <= '2026-11-25' });
    expect(m.days).toBe(28 - 6);
    // Story 39 (G-B3): today is out of the window, so the window ends yesterday and reaches a day
    // before the food log starts. The forgotten day and that day are both unlogged.
    expect(m.loggedDays).toBe(28 - 6 - 2);
    expect(m.avgKcal).toBe(2900);
  });
});

// Monday 14 Dec: checks 30 Nov–6 Dec and 7–13 Dec.
const TODAY = '2026-12-14';
const plan: TargetPlan = { id: 7, effectiveFrom: '2026-11-20', calories: 2900, proteinG: 160, fatG: 80, carbsG: 385, method: 'calculated', inputsSnapshot: { weightKg: 77, goal: 'gain', weeklyRateKg: 0.23 }, createdAt: 1 };
const base = (over: Partial<CalibInput> = {}): CalibInput => ({
  today: TODAY,
  weights: line('2026-11-10', '2026-12-13', 77, 0.462), // +0.6 %/week
  food: food('2026-11-10', '2026-12-13', 2900),
  plans: [plan],
  cycle: { phase: 'gain', goal: { startWeightKg: 77, startBfPct: null, endWeightKg: 80, weeklyRatePct: 0.3, bfLinePct: null, source: 'user', targetPlanId: null } },
  profile: { weeklyRateKg: 0.23, targetWeightKg: 80, goal: 'gain', sex: 'male', weightKg: 77 },
  refKg: 77,
  ...over,
});

describe('Story 26: weekly PB-2.4 calibration', () => {
  it('gaining twice the planned pace two weeks running → 200 kcal less, protein unchanged, carbs:fat kept', () => {
    const c = calibrationCheck(base());
    expect(c.kind).toBe('offer');
    const o = c as CalibOffer;
    expect(o.week).toBe(TODAY);
    expect(o.weeks.map((x) => x.ratePct)).toEqual([expect.closeTo(0.58, 1), expect.closeTo(0.58, 1)]);
    expect(o.deltaKcal).toBeGreaterThanOrEqual(-202);
    expect(o.deltaKcal).toBeLessThanOrEqual(-198);
    expect(o.to.proteinG).toBe(160);
    expect((o.to.fatG * 9) / (o.to.carbsG * 4)).toBeCloseTo((80 * 9) / (385 * 4), 1);
    expect(o.maintenanceKcal).not.toBeNull();
  });

  it('a smaller miss takes the 150 kcal step; losing faster than planned on a cut means more food', () => {
    const cut = base({
      weights: line('2026-11-10', '2026-12-13', 80, -0.56), // −0.7 %/week vs −0.5 planned
      cycle: { phase: 'lose', goal: { startWeightKg: 80, startBfPct: null, endWeightKg: 75, weeklyRatePct: 0.5, bfLinePct: null, source: 'user', targetPlanId: null } },
      plans: [{ ...plan, calories: 2300, carbsG: 235 }],
    });
    const c = calibrationCheck(cut) as CalibOffer;
    expect(c.kind).toBe('offer');
    expect(c.deltaKcal).toBeGreaterThan(0);
    expect(Math.abs(c.deltaKcal - PB_CALIBRATE.stepKcal)).toBeLessThanOrEqual(2);
  });

  it('losing slower than planned on a cut means less food', () => {
    const slow = base({
      weights: line('2026-11-10', '2026-12-13', 80, -0.24), // −0.3 %/week vs −0.5
      cycle: { phase: 'lose', goal: { startWeightKg: 80, startBfPct: null, endWeightKg: 75, weeklyRatePct: 0.5, bfLinePct: null, source: 'user', targetPlanId: null } },
      plans: [{ ...plan, calories: 2300, carbsG: 235 }],
    });
    expect((calibrationCheck(slow) as CalibOffer).deltaKcal).toBeLessThan(0);
  });

  it('on pace → no offer', () => {
    expect(calibrationCheck(base({ weights: line('2026-11-10', '2026-12-13', 77, 0.231) }))).toMatchObject({ kind: 'none', reason: 'onTarget' });
  });

  it('a plan younger than both weeks → wait', () => {
    expect(calibrationCheck(base({ plans: [{ ...plan, effectiveFrom: '2026-12-01' }] }))).toMatchObject({ kind: 'none', reason: 'freshPlan' });
  });

  it('a week with under 5 food days or under 2 weigh-ins, or with time away, does not count', () => {
    const thin = base({ food: food('2026-11-10', '2026-12-09', 2900) });
    expect(calibrationCheck(thin)).toMatchObject({ kind: 'none', reason: 'weeks' });
    const away = calibrationCheck(base({ away: (d) => d === '2026-12-02' }));
    expect(away).toMatchObject({ kind: 'none', reason: 'weeks' });
    if (away.kind === 'none') expect(away.weeks?.[0]?.skip).toBe('away');
  });

  it('answered this week, or "Not now" within 2 weeks → quiet', () => {
    expect(calibrationCheck(base({ state: { answered: { [TODAY]: 'no' } } }))).toMatchObject({ reason: 'answered' });
    expect(calibrationCheck(base({ state: { lastNo: '2026-12-07' } }))).toMatchObject({ reason: 'snoozed' });
    expect(calibrationCheck(base({ state: { lastNo: '2026-11-30' } })).kind).toBe('offer');
  });

  it('without a cycle the calculated plan line gives the planned pace; no line and no cycle → no offer', () => {
    expect(calibrationCheck(base({ cycle: null })).kind).toBe('offer');
    expect(calibrationCheck(base({ cycle: null, plans: [{ ...plan, method: 'manual', inputsSnapshot: null }] }))).toMatchObject({ reason: 'noRate' });
  });
});

describe('Story 26: the change itself', () => {
  it('never under the calorie floor, never under the fat floor', () => {
    expect(shiftKcal({ calories: 1500, proteinG: 150, fatG: 50, carbsG: 112 }, -200, 'male', 75)?.calories).toBeGreaterThanOrEqual(1500);
    const lowFat = shiftKcal({ calories: 2000, proteinG: 150, fatG: 50, carbsG: 237 }, -200, 'male', 90)!;
    expect(lowFat.fatG).toBeGreaterThanOrEqual(54); // 0.6 g/kg × 90
    expect(lowFat.proteinG).toBe(150);
  });

  it('a Yes appends a plan from today that keeps the plan line and adds up the calibration', () => {
    const o = calibrationCheck(base()) as CalibOffer;
    const old = { ...plan, inputsSnapshot: { ...plan.inputsSnapshot, calibrationKcal: 150 } };
    const p = calibratedPlan(o, old, TODAY, null, { lineStartKg: 77, lineStartDate: '2026-11-20' });
    expect(p.effectiveFrom).toBe(TODAY);
    expect(p.calories).toBe(o.to.calories);
    expect(p.inputsSnapshot?.lineStartKg).toBe(77);
    expect(p.inputsSnapshot?.calibrationKcal).toBe(150 + o.deltaKcal);
    expect(p.inputsSnapshot?.source).toBe('calibrate');
  });
});
