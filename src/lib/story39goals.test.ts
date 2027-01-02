/**
 * Story 39 (0.39.3): the goals-and-numbers points from the outside check of 0.37.5. Figures invented.
 */
import { describe, expect, it } from 'vitest';
import { weightTrend, TREND_RULES } from './weightTrend';
import { currentBodyFat } from './bodyFat';
import { goalEvent } from './goal/goalCheck';
import { goalStartDate } from './goal/goalStart';
import { philipGoal } from './training/cycleGoal';
import { measuredMaintenance } from './goal/maintenance';
import { BODY_FAT_TARGET } from './targets';
import type { WeightEntry } from '../db/types';

const w = (date: string, weightKg: number): { date: string; weightKg: number } => ({ date, weightKg });

describe('G-A3: one mistyped weigh-in does not lead the trend', () => {
  const steady = [w('2001-03-01', 80), w('2001-03-05', 80.1), w('2001-03-09', 80.2)];

  it('ignores a lone 8 kg jump nothing else agrees with', () => {
    const t = weightTrend([...steady, w('2001-03-12', 88)], '2001-03-12')!;
    expect(t.kg).toBeLessThan(81);
    expect(t.ignored).toEqual(['2001-03-12']);
  });

  it('believes the jump once a second reading agrees with it', () => {
    const t = weightTrend([...steady, w('2001-03-12', 88), w('2001-03-14', 87.8)], '2001-03-14')!;
    expect(t.ignored).toEqual([]);
    expect(t.kg).toBeGreaterThan(83);
  });

  it('leaves an ordinary week alone', () => {
    const t = weightTrend([w('2001-03-01', 80), w('2001-03-05', 80.4), w('2001-03-09', 80.8), w('2001-03-12', 81.1)], '2001-03-12')!;
    expect(t.ignored).toEqual([]);
    expect(t.kg).toBeGreaterThan(80.5);
  });

  it('never leaves fewer than two readings to fit', () => {
    const t = weightTrend([w('2001-03-01', 80), w('2001-03-05', 90), w('2001-03-09', 70)], '2001-03-09');
    expect(t?.ignored).toEqual([]);
  });
});

describe('G-A1: a new goal is judged from its own start', () => {
  // Local midnight, as the app stores a cycle start: `Date.UTC` was Jan 31 on any clock west of Greenwich.
  const cycleStart = new Date(2001, 1, 1).getTime();

  it('counts from the goal start when the goal was set later in the cycle', () => {
    // A 4-week goal ending 2001-03-29 started 2001-03-01, three weeks into a cycle that began 1 Feb.
    expect(goalStartDate({ startedAt: cycleStart, goal: { deadline: '2001-03-29', weeks: 4 } })).toBe('2001-03-01');
  });

  it('falls back to the cycle start when the goal has no span of its own', () => {
    expect(goalStartDate({ startedAt: cycleStart, goal: {} })).toBe('2001-02-01');
  });

  it('says nothing about pace on a goal only days old', () => {
    const cycle = {
      index: 1,
      phase: 'gain' as const,
      startedAt: cycleStart,
      goal: { startWeightKg: 80, startBfPct: null, endWeightKg: 84, weeklyRatePct: 0.5, bfLinePct: null, source: 'philip' as const, targetPlanId: null, weeks: 4, deadline: '2001-03-29' },
    };
    // Three days into the goal, three weeks into the cycle: not enough of the goal to judge.
    const weights = [w('2001-03-01', 80), w('2001-03-03', 80.1), w('2001-03-04', 80.1)];
    expect(goalEvent(cycle, weights as WeightEntry[], null, '2001-03-04')).toBeNull();
  });
});

describe('G-B4: the body-fat average is a window, not the last three whatever their age', () => {
  const e = (date: string, bodyFatPct: number): WeightEntry => ({ date, weightKg: 80, createdAt: 1, updatedAt: 1, bodyFatPct, bodyFatSource: 'scale' });

  it('leaves a reading from months ago out', () => {
    const got = currentBodyFat([e('2001-01-01', 25), e('2001-03-01', 20), e('2001-03-10', 20)]);
    expect(got?.pct).toBe(20);
    expect(got?.from).toEqual(['2001-03-10', '2001-03-01']);
  });

  it('still averages readings inside the window', () => {
    const got = currentBodyFat([e('2001-03-01', 21), e('2001-03-10', 20), e('2001-03-20', 19)]);
    expect(got?.pct).toBe(20);
  });

  it('a single reading stands on its own', () => {
    expect(currentBodyFat([e('2001-03-10', 18)])?.pct).toBe(18);
  });
});

describe('G-C1: the coach gets the same body-fat floor as a typed target', () => {
  it('does not propose a cut below the floor', () => {
    const g = philipGoal(80, BODY_FAT_TARGET.min + 0.4, 'lose');
    expect(g.bfLinePct).toBe(BODY_FAT_TARGET.min);
  });

  it('leaves a cut well above the floor alone', () => {
    expect(philipGoal(80, 22, 'lose').bfLinePct).toBe(21);
  });

  it('does not touch a bulk', () => {
    expect(philipGoal(80, 15, 'gain').bfLinePct).toBe(16);
  });
});

describe('G-B3: today is out of measured maintenance', () => {
  const days = (from: string, to: string, kcal: number) => {
    const out: { date: string; calories: number }[] = [];
    for (let d = new Date(from); d <= new Date(to); d.setUTCDate(d.getUTCDate() + 1)) out.push({ date: d.toISOString().slice(0, 10), calories: kcal });
    return out;
  };

  it('does not count a part-logged today as a whole day', () => {
    const food = [...days('2001-02-01', '2001-02-27', 2900), { date: '2001-02-28', calories: 300 }];
    const weights = [w('2001-02-05', 80), w('2001-02-15', 80.3), w('2001-02-20', 80.5), w('2001-02-27', 80.7)];
    const m = measuredMaintenance({ today: '2001-02-28', food, weights });
    // 300 kcal today would have dragged the average down by about a hundred a day.
    expect(m.avgKcal).toBe(2900);
  });
});

describe('the trend rules stay honest about themselves', () => {
  it('names the outlier thresholds it uses', () => {
    expect(TREND_RULES.outlierKg).toBeGreaterThan(TREND_RULES.huberKg);
    expect(TREND_RULES.outlierConfirmDays).toBeGreaterThan(0);
  });
});

describe('G-A2: Philip never says the targets fit when nothing was checked', () => {
  const profile = { birthDate: '1971-06-15', weeklyRateKg: 0.2, targetWeightKg: 84, goal: 'gain' as const, weightKg: 80, bodyFatPct: null, bodyFatDate: null };
  const entries = [w('2001-03-01', 80), w('2001-03-05', 80.1), w('2001-03-09', 80.2)] as WeightEntry[];
  const plan = (snapshot: Record<string, unknown> | null) => [{
    id: 'made-up-plan', effectiveFrom: '2001-02-20' as const, calories: 2800, proteinG: 170, fatG: 80, carbsG: 330,
    method: 'calculated' as const, inputsSnapshot: snapshot, weekdayOverrides: null, createdAt: 1,
  }];

  it('says so when the plan saved too little to recalculate from', async () => {
    const { reviewWeighIn } = await import('./weighIn');
    // A plan from before Story 39: approved in Update goals, with no sex, height or activity saved.
    const r = reviewWeighIn(plan({ goal: 'gain', weightKg: 80, targetWeightKg: 84, weeklyRateKg: 0.2 }) as never, profile, entries, '2001-03-09');
    expect(r.noPlan).toBe(false);
    expect(r.refresh).toBeNull();
    expect(r.unchecked).toBe(true);
  });

  it('is content when it did check and the numbers hold', async () => {
    const { reviewWeighIn } = await import('./weighIn');
    const full = { sex: 'male', ageYears: 30, heightCm: 180, weightKg: 80.2, activityLevel: 'moderate', trainingDaysPerWeek: 3, goal: 'gain', targetWeightKg: 84, weeklyRateKg: 0.2 };
    const r = reviewWeighIn(plan(full) as never, profile, entries, '2001-03-09');
    expect(r.unchecked).toBe(false);
  });
});

describe('G-B10: a change to the calories says why it happened', () => {
  const profile = { birthDate: '1971-06-15', weeklyRateKg: 0.2, targetWeightKg: 90, goal: 'gain' as const, weightKg: 80, bodyFatPct: null, bodyFatDate: null };
  const snap = (weightKg: number) => ({ sex: 'male', ageYears: 30, heightCm: 180, weightKg, activityLevel: 'moderate', trainingDaysPerWeek: 3, goal: 'gain', targetWeightKg: 90, weeklyRateKg: 0.2 });
  const plan = (weightKg: number) => [{
    id: 'made-up-plan', effectiveFrom: '2001-02-20' as const, calories: 2000, proteinG: 170, fatG: 80, carbsG: 150,
    method: 'calculated' as const, inputsSnapshot: snap(weightKg), weekdayOverrides: null, createdAt: 1,
  }];

  it('blames the trend going up when the weight behind the plan was lower', async () => {
    const { reviewWeighIn } = await import('./weighIn');
    const entries = [w('2001-03-01', 86), w('2001-03-05', 86.1), w('2001-03-09', 86.2)] as WeightEntry[];
    const r = reviewWeighIn(plan(70) as never, profile, entries, '2001-03-09');
    expect(r.refresh?.why).toBe('up');
  });

  it('blames it going down when the weight behind the plan was higher', async () => {
    const { reviewWeighIn } = await import('./weighIn');
    const entries = [w('2001-03-01', 70), w('2001-03-05', 70.1), w('2001-03-09', 70.2)] as WeightEntry[];
    const r = reviewWeighIn(plan(86) as never, profile, entries, '2001-03-09');
    expect(r.refresh?.why).toBe('down');
  });
});

describe('G-B11: the weight log says which weight it measured from', () => {
  it('hands back the trend weight it judged, not the last weigh-in', async () => {
    const { weightProgress, weightPlanLine } = await import('./weight');
    // The last weigh-in is above the others but not so far that G-A3 holds it back from the trend.
    const entries = [w('2001-03-01', 80), w('2001-03-05', 80.2), w('2001-03-09', 80.4), w('2001-03-11', 81.2)] as WeightEntry[];
    const line = weightPlanLine(
      [{ id: 'p', effectiveFrom: '2001-03-01', calories: 2800, proteinG: 170, fatG: 80, carbsG: 330, method: 'calculated', inputsSnapshot: { weightKg: 80, goal: 'gain', targetWeightKg: 84, weeklyRateKg: 0.2 }, weekdayOverrides: null, createdAt: 1 }] as never,
      { weeklyRateKg: 0.2, targetWeightKg: 84, goal: 'gain' },
      '2001-03-11',
    );
    const p = weightProgress(entries, line, '2001-03-11');
    expect(p.basisIsTrend).toBe(true);
    // The trend, not the 81.2 the headline shows for that day.
    expect(p.basisKg!).toBeLessThan(81.2);
    expect(p.basisKg!).toBeGreaterThan(79);
  });
});

describe('G-B8: a plan that cannot take effect does not claim it has', () => {
  const plan = (effectiveFrom: string, createdAt: number) => ({
    id: `made-up-${createdAt}`, effectiveFrom, calories: 2500, proteinG: 170, fatG: 80, carbsG: 250,
    method: 'calculated' as const, inputsSnapshot: null, weekdayOverrides: null, createdAt,
  });

  it('names the later plan that keeps running', async () => {
    const { planShadowing } = await import('./nutrition');
    const over = planShadowing([plan('2001-03-20', 1)] as never, '2001-03-10', '2001-03-25');
    expect(over?.effectiveFrom).toBe('2001-03-20');
  });

  it('stays quiet when the new plan is the one in charge', async () => {
    const { planShadowing } = await import('./nutrition');
    expect(planShadowing([plan('2001-03-01', 1)] as never, '2001-03-20', '2001-03-25')).toBeNull();
    expect(planShadowing([] as never, '2001-03-20', '2001-03-25')).toBeNull();
  });
});

describe('G-B5: a deleted weigh-in can take its targets with it', () => {
  const plan = (effectiveFrom: string, createdAt: number, method: 'calculated' | 'manual' = 'calculated') => ({
    id: `made-up-${createdAt}`, effectiveFrom, calories: 2000 + createdAt, proteinG: 170, fatG: 80, carbsG: 200,
    method, inputsSnapshot: null, weekdayOverrides: null, createdAt,
  });

  it('finds the plan that weigh-in started, and the one before it', async () => {
    const { planStartedOn } = await import('./nutrition');
    const got = planStartedOn([plan('2001-03-01', 1), plan('2001-03-09', 2)] as never, '2001-03-09');
    expect(got?.made.effectiveFrom).toBe('2001-03-09');
    expect(got?.before.effectiveFrom).toBe('2001-03-01');
  });

  it('leaves a plan he set by hand that day alone', async () => {
    const { planStartedOn } = await import('./nutrition');
    expect(planStartedOn([plan('2001-03-01', 1), plan('2001-03-09', 2, 'manual')] as never, '2001-03-09')).toBeNull();
  });

  it('offers nothing when there is no earlier plan to go back to', async () => {
    const { planStartedOn } = await import('./nutrition');
    expect(planStartedOn([plan('2001-03-09', 2)] as never, '2001-03-09')).toBeNull();
  });
});

describe('G-B9: no telling off for a pace the playbook itself would set', () => {
  const cycle = (phase: 'gain' | 'lose', weeklyRatePct: number) => ({
    index: 1,
    phase,
    startedAt: Date.UTC(2001, 1, 1),
    goal: { startWeightKg: 80, startBfPct: null, endWeightKg: phase === 'gain' ? 84 : 76, weeklyRatePct, bfLinePct: null, source: 'philip' as const, targetPlanId: null, weeks: 8, deadline: '2001-03-29' },
  });
  // Eight weeks of a steady gain: about 0.35 %/week, inside the playbook's bulking band.
  const steady = [w('2001-02-01', 80), w('2001-02-08', 80.3), w('2001-02-15', 80.6), w('2001-02-22', 80.8), w('2001-03-01', 81.1), w('2001-03-05', 81.3), w('2001-03-08', 81.4)] as WeightEntry[];

  it('says nothing when the pace beats a modest plan but stays inside the band', () => {
    // The plan asked for 0.1 %/week, so the old rule called this "too fast" at 1.5x -- a pace Philip
    // would have been happy to set himself.
    expect(goalEvent(cycle('gain', 0.1), steady, null, '2001-03-08')).toBeNull();
  });

  it('still speaks up for a pace outside the band', () => {
    const fast = [w('2001-02-01', 80), w('2001-02-08', 81.5), w('2001-02-15', 83), w('2001-02-22', 84.5), w('2001-03-01', 86), w('2001-03-05', 86.6), w('2001-03-08', 87.2)] as WeightEntry[];
    // A goal weight far enough off that the run is judged on pace, not called reached.
    const far = { ...cycle('gain', 0.3), goal: { ...cycle('gain', 0.3).goal, endWeightKg: 95 } };
    const e = goalEvent(far, fast, null, '2001-03-08');
    expect(e?.kind).toBe('offtrack');
    expect(e?.reason).toBe('tooFast');
  });
});

describe('G-A3: a far-off weigh-in is asked about before it is saved', () => {
  const e = (date: string, weightKg: number): WeightEntry => ({ date, weightKg, createdAt: 1, updatedAt: 1 });
  const steady = [e('2001-03-01', 80), e('2001-03-05', 80.1), e('2001-03-09', 80.2)];

  it('asks when the number is further than the outlier threshold from the last weigh-in', async () => {
    const { farOffFrom } = await import('../views/ProgressView');
    expect(farOffFrom(steady, '2001-03-12', 88)?.weightKg).toBe(80.2);
  });

  it('lets an ordinary week-to-week change straight through', async () => {
    const { farOffFrom } = await import('../views/ProgressView');
    expect(farOffFrom(steady, '2001-03-12', 80.6)).toBeNull();
    expect(farOffFrom([], '2001-03-12', 88)).toBeNull();
  });

  it('checks a correction to the same day against the value it replaces', async () => {
    const { farOffFrom } = await import('../views/ProgressView');
    // 89.8 typed today, then retyped as 86: that moves the trend as far as a wrong number on a new day.
    expect(farOffFrom([e('2001-03-12', 89.8)], '2001-03-12', 86)?.weightKg).toBe(89.8);
    expect(farOffFrom([e('2001-03-12', 89.8)], '2001-03-12', 89.6)).toBeNull();
  });
});
