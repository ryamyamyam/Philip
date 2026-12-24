/** Story 36 (OBS-8C73DF): the goal-body countdown. */
import { describe, expect, it } from 'vitest';
import { goalBodyEta, goalBodyRow, goalLiftKg, leanKg } from './goalBody';
import type { PlannedLine } from './e1rm';

const line: PlannedLine = { lift: 'bench', start: 100, startDate: '2026-12-01', target: 110, targetDate: '2027-03-01', perWeek: 1 };

describe('what the goal body lifts', () => {
  it('lean mass is weight less the fat', () => {
    expect(leanKg(70, 18)).toBeCloseTo(57.4, 3);
  });

  it('the same lean mass asks for the same lift', () => {
    expect(goalLiftKg(100, 66, 66)).toBe(100);
  });

  it('more lean mass asks for more, but less than in proportion', () => {
    const target = goalLiftKg(100, 66, 69.3)!; // +5 % lean
    expect(target).toBeGreaterThan(100);
    expect(target).toBeLessThan(105); // allometric, not linear
    expect(target).toBeCloseTo(103.3, 0);
  });

  it('a date comes off the planned line, and being there already says so', () => {
    const eta = goalBodyEta(line, 104, '2026-12-25');
    expect(eta.kind).toBe('date');
    expect(eta.kind === 'date' && eta.days).toBeGreaterThan(0);
    expect(goalBodyEta(line, 90, '2026-12-25')).toEqual({ kind: 'reached' });
  });

  it('a plan that does not climb gives no date', () => {
    expect(goalBodyEta({ ...line, perWeek: 0 }, 120, '2026-12-25')).toEqual({ kind: 'flat' });
  });

  it('a missing number means no row, never a guess', () => {
    const base = { nowKg: 100, nowWeightKg: 70, nowBodyFatPct: 18, goalWeightKg: 74, goalBodyFatPct: 14, line, today: '2026-12-25' as const };
    expect(goalBodyRow(base)).not.toBeNull();
    expect(goalBodyRow({ ...base, nowBodyFatPct: null })).toBeNull();
    expect(goalBodyRow({ ...base, goalBodyFatPct: null })).toBeNull();
    expect(goalBodyRow({ ...base, line: null })).toBeNull();
  });
});
