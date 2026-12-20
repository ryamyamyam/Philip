/** Story 31 (D-054): "When did you start lifting?" parsing. */
import { describe, expect, it } from 'vitest';
import { startFromDate, startFromYears, yearsBetween } from './TrainingStart';
import { profileYears, trainingYearsOn } from '../lib/playbook/rules';

describe('When did you start lifting?', () => {
  it('years ago saves the matching date', () => {
    const d = startFromYears('1.5', '2026-12-20')!;
    expect(yearsBetween(d, '2026-12-20')).toBeCloseTo(1.5, 2);
  });
  it('a date in range is kept; future and > 60 years are refused', () => {
    expect(startFromDate('2024-03-01', '2026-12-20')).toBe('2024-03-01');
    expect(startFromDate('2027-01-01', '2026-12-20')).toBeNull();
    expect(startFromDate('1950-01-01', '2026-12-20')).toBeNull();
    expect(startFromYears('61', '2026-12-20')).toBeNull();
    expect(startFromYears('-1', '2026-12-20')).toBeNull();
  });
  it('an old answer with no start date keeps working', () => {
    expect(profileYears({ trainingYears: 2 }, '2026-12-20')).toBe(2);
    expect(trainingYearsOn({ trainingYears: 2 }, '2027-11-07', '2026-11-07')).toBeCloseTo(3, 2);
    expect(profileYears({ trainingStart: '2025-12-20', trainingYears: 2 }, '2026-12-20')).toBeCloseTo(1, 2);
  });
});
