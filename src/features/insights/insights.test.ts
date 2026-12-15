import { describe, expect, it } from 'vitest';
import type { ActualSet, WorkoutSession } from '../../db/types';
import { mainIds } from '../../lib/strength/e1rm';
import { newOwnSession, ownExercise } from '../own-menu/ownSession';
import { computeInsight, insightPrompt, insightText, parseInsightReply, periodRange, type InsightInput } from './insights';

const set = (order: number, kg: number, reps: number): ActualSet => ({ order, kg, reps, done: true, pain: false, copiedFromOrder: false });
function squatDay(date: string, kg: number): WorkoutSession {
  const id = mainIds('squat')[0] as string;
  const s = newOwnSession(`s-${date}`, date, 0);
  const { ex } = ownExercise([], id, 'kg', false);
  return { ...s, status: 'done', finishedAt: 1, exercises: [{ ...ex, actual: [set(1, kg, 5)] }] };
}

const TODAY = '2026-12-15'; // a Tuesday
const base = (over: Partial<InsightInput> = {}): InsightInput => ({
  period: 'week',
  today: TODAY,
  goalStart: '2026-11-01',
  foods: [],
  target: () => ({ calories: 2500, proteinG: 180 }),
  sessions: [],
  weights: [],
  trainingDays: [1, 3, 5],
  goalKgPerWeek: 0.25,
  ...over,
});

describe('Story 28 insights', () => {
  it('ranges: 7 days, 30 days, since the goal (capped at a year)', () => {
    expect(periodRange('week', TODAY, null, null)).toEqual({ from: '2026-12-09', to: TODAY });
    expect(periodRange('month', TODAY, null, null)).toEqual({ from: '2026-11-16', to: TODAY });
    expect(periodRange('long', TODAY, '2026-11-01', null)).toEqual({ from: '2026-11-01', to: TODAY });
    expect(periodRange('long', TODAY, '2020-01-01', null).from).toBe('2025-12-16');
  });

  it('food averages count logged days only; protein days at 90%', () => {
    const x = computeInsight(base({ foods: [{ date: '2026-12-14', calories: 2400, proteinG: 170 }, { date: '2026-12-15', calories: 2600, proteinG: 150 }, { date: '2026-12-01', calories: 9999, proteinG: 0 }] }));
    expect(x.food).toEqual({ logged: 2, avgKcal: 2500, avgTargetKcal: 2500, avgProteinG: 160, avgTargetProteinG: 180, proteinDays: 1 });
  });

  it('workouts against his training weekdays', () => {
    // Dec 9–15: Wed 9, Fri 11, Mon 14 are training days.
    const x = computeInsight(base({ sessions: [squatDay('2026-12-11', 100), squatDay('2026-12-14', 105)] }));
    expect(x.training).toEqual({ done: 2, planned: 3 });
  });

  it('Big 4 from before the range to the latest', () => {
    const x = computeInsight(base({ sessions: [squatDay('2026-12-01', 100), squatDay('2026-12-14', 105)] }));
    expect(x.lifts).toHaveLength(1);
    expect(x.lifts[0]?.toKg).toBeGreaterThan(x.lifts[0]?.fromKg ?? 0);
    expect(computeInsight(base({ sessions: [squatDay('2026-12-01', 100)] })).lifts).toEqual([]);
  });

  it('text and prompt carry only the numbers; the reply is parsed and labelled', () => {
    const x = computeInsight(base());
    expect(insightText(x)).toContain('No food logged');
    const p = insightPrompt(x, 'BRIEF');
    expect(p).toContain('weekly check-in');
    expect(p).toContain('BRIEF');
    expect(parseInsightReply({ message: 'Good week.', next: ['a', 'b', 'c', 'd'], replan: true })).toEqual({ message: 'Good week.', outside: false, next: ['a', 'b', 'c'], replan: true });
    // Story 29 (PB-0.3): flagged, not prefixed.
    expect(parseInsightReply({ message: 'Try creatine.', next: [], outside: true })).toMatchObject({ message: 'Try creatine.', outside: true });
    expect(parseInsightReply({ message: '' })).toBeNull();
  });
});
