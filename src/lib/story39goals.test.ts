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
  const cycleStart = Date.UTC(2001, 1, 1);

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
