/** Story 35 (D-058): the averaged body fat the profile carries. */
import { describe, expect, it } from 'vitest';
import { bodyFatReadings, currentBodyFat, lastBodyFatSource } from './bodyFat';
import type { BodyFatSource, WeightEntry } from '../db/types';

const at = (date: string, pct?: number, source?: BodyFatSource): WeightEntry => ({
  date,
  weightKg: 77.7,
  createdAt: 0,
  updatedAt: 0,
  ...(pct != null ? { bodyFatPct: pct } : {}),
  ...(source ? { bodyFatSource: source } : {}),
});

describe('currentBodyFat', () => {
  it('is null until something is logged', () => {
    expect(currentBodyFat([])).toBeNull();
    expect(currentBodyFat([at('2026-12-01'), at('2026-12-08')])).toBeNull();
  });

  it('takes the first reading on its own', () => {
    const got = currentBodyFat([at('2026-12-01', 15.2, 'scale')]);
    expect(got).toEqual({ pct: 15.2, source: 'scale', from: ['2026-12-01'] });
  });

  it('averages the newest three from one source', () => {
    const got = currentBodyFat([
      at('2026-12-01', 15.0, 'scale'),
      at('2026-12-08', 16.0, 'scale'),
      at('2026-12-15', 14.0, 'scale'),
    ]);
    expect(got?.pct).toBe(15);
    expect(got?.from).toEqual(['2026-12-15', '2026-12-08', '2026-12-01']);
  });

  it('drops the fourth-oldest reading out of the average', () => {
    const got = currentBodyFat([
      at('2026-11-01', 30.0, 'scale'),
      at('2026-12-01', 15.0, 'scale'),
      at('2026-12-08', 16.0, 'scale'),
      at('2026-12-15', 14.0, 'scale'),
    ]);
    expect(got?.pct).toBe(15);
    expect(got?.from).toHaveLength(3);
  });

  it('starts fresh when the method changes, ignoring the older method', () => {
    const got = currentBodyFat([
      at('2026-12-01', 15.0, 'scale'),
      at('2026-12-08', 16.0, 'scale'),
      at('2026-12-15', 11.0, 'dexa'),
    ]);
    expect(got).toEqual({ pct: 11, source: 'dexa', from: ['2026-12-15'] });
  });

  it('averages a method again once it has more than one reading', () => {
    const got = currentBodyFat([
      at('2026-12-01', 15.0, 'scale'),
      at('2026-12-08', 11.0, 'dexa'),
      at('2026-12-15', 12.0, 'dexa'),
    ]);
    expect(got).toEqual({ pct: 11.5, source: 'dexa', from: ['2026-12-15', '2026-12-08'] });
  });

  it('rounds to one decimal', () => {
    const got = currentBodyFat([
      at('2026-12-01', 15.1, 'calipers'),
      at('2026-12-08', 15.2, 'calipers'),
      at('2026-12-15', 15.4, 'calipers'),
    ]);
    expect(got?.pct).toBe(15.2);
  });

  it('reads entries in date order however they arrive', () => {
    const got = currentBodyFat([at('2026-12-15', 14.0, 'scale'), at('2026-12-01', 20.0, 'dexa')]);
    expect(got?.source).toBe('scale');
  });

  it('treats a reading with no source as a guess', () => {
    expect(bodyFatReadings([at('2026-12-01', 15)])[0]?.source).toBe('guess');
  });
});

describe('lastBodyFatSource', () => {
  it('is null before the first reading and otherwise the newest one', () => {
    expect(lastBodyFatSource([at('2026-12-01')])).toBeNull();
    expect(lastBodyFatSource([at('2026-12-01', 15, 'scale'), at('2026-12-08', 11, 'dexa')])).toBe('dexa');
  });
});
