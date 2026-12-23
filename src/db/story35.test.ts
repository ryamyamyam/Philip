/** Story 35 (D-058): body fat and the rest of the tape on a weigh-in. */
import { describe, expect, it } from 'vitest';
import { freshDb } from '../test/helpers';
import { getProfile, logWeight, updateProfile } from './repo';
import { createBackup, parseBackup, restoreBackup } from '../lib/backup';

describe('Story 35: body fat on a weigh-in', () => {
  it('saves the reading and carries the average into the profile', async () => {
    const a = await freshDb();
    await logWeight('2026-12-01', 77.7, a, { bodyFatPct: 15.0, bodyFatSource: 'scale' });
    expect((await getProfile(a)).bodyFatPct).toBe(15);
    await logWeight('2026-12-08', 77.9, a, { bodyFatPct: 16.0, bodyFatSource: 'scale' });
    await logWeight('2026-12-15', 78.1, a, { bodyFatPct: 14.0, bodyFatSource: 'scale' });
    const p = await getProfile(a);
    expect(p.bodyFatPct).toBe(15);
    expect(p.bodyFatDate).toBe('2026-12-15');
    expect(p.weightKg).toBe(78.1);
  });

  it('starts a fresh average when the method changes', async () => {
    const a = await freshDb();
    await logWeight('2026-12-01', 77.7, a, { bodyFatPct: 15, bodyFatSource: 'scale' });
    await logWeight('2026-12-08', 77.9, a, { bodyFatPct: 16, bodyFatSource: 'scale' });
    await logWeight('2026-12-15', 78.1, a, { bodyFatPct: 11, bodyFatSource: 'dexa' });
    expect((await getProfile(a)).bodyFatPct).toBe(11);
  });

  it('leaves the profile alone when the weigh-in carries no reading', async () => {
    const a = await freshDb();
    await logWeight('2026-12-01', 77.7, a);
    expect((await getProfile(a)).bodyFatPct).toBeNull();
    expect((await getProfile(a)).weightKg).toBe(77.7);
  });

  it('lets a manual edit stand until the next reading replaces it', async () => {
    const a = await freshDb();
    await logWeight('2026-12-01', 77.7, a, { bodyFatPct: 15, bodyFatSource: 'scale' });
    await updateProfile({ bodyFatPct: 12 }, a);
    expect((await getProfile(a)).bodyFatPct).toBe(12);
    await logWeight('2026-12-08', 77.9, a, { bodyFatPct: 17, bodyFatSource: 'scale' });
    expect((await getProfile(a)).bodyFatPct).toBe(16);
  });

  it('keeps the day the reading was logged and the day it was not', async () => {
    const a = await freshDb();
    await logWeight('2026-12-10', 77.7, a, { bodyFatPct: 15.04, bodyFatSource: 'calipers', chestCm: 104.2, upperArmCm: 38, thighCm: 58.5 });
    await logWeight('2026-12-10', 77.9, a);
    const e = await a.weightEntries.get('2026-12-10');
    expect(e?.bodyFatPct).toBe(15);
    expect(e?.bodyFatSource).toBe('calipers');
    expect(e?.chestCm).toBe(104.2);
    expect(e?.upperArmCm).toBe(38);
    expect(e?.thighCm).toBe(58.5);
    expect(e?.weightKg).toBe(77.9);
  });

  it('an older date does not move the profile', async () => {
    const a = await freshDb();
    await logWeight('2026-12-15', 78.1, a, { bodyFatPct: 14, bodyFatSource: 'scale' });
    await logWeight('2026-12-01', 77.7, a, { bodyFatPct: 30, bodyFatSource: 'scale' });
    expect((await getProfile(a)).bodyFatPct).toBe(14);
    expect((await getProfile(a)).weightKg).toBe(78.1);
  });

  it('survives a backup round trip with schemaVersion still 1', async () => {
    const a = await freshDb();
    await logWeight('2026-12-10', 77.7, a, {
      bodyFatPct: 15.2, bodyFatSource: 'dexa', waistCm: 80, shoulderCm: 118, chestCm: 104, upperArmCm: 38, thighCm: 58,
    });
    const file = await createBackup(a);
    expect(file.schemaVersion).toBe(1);
    const b = await freshDb();
    await restoreBackup(b, parseBackup(JSON.stringify(file)).file, 'replace');
    expect(await b.weightEntries.get('2026-12-10')).toMatchObject({
      bodyFatPct: 15.2, bodyFatSource: 'dexa', waistCm: 80, shoulderCm: 118, chestCm: 104, upperArmCm: 38, thighCm: 58,
    });
  });

  it('imports an older backup whose weigh-ins carry none of the new fields', async () => {
    const a = await freshDb();
    await logWeight('2026-12-10', 77.7, a);
    const file = await createBackup(a);
    const b = await freshDb();
    await restoreBackup(b, parseBackup(JSON.stringify(file)).file, 'replace');
    const e = await b.weightEntries.get('2026-12-10');
    expect(e?.bodyFatPct).toBeUndefined();
    expect(e?.bodyFatSource).toBeUndefined();
  });

  it('refuses a reading outside 3-60 and a made-up source', async () => {
    const a = await freshDb();
    await logWeight('2026-12-10', 77.7, a, { bodyFatPct: 15, bodyFatSource: 'scale' });
    const file = await createBackup(a);
    const bad = JSON.parse(JSON.stringify(file));
    bad.data.weightEntries[0].bodyFatPct = 61;
    expect(() => parseBackup(JSON.stringify(bad))).toThrow();
    const bad2 = JSON.parse(JSON.stringify(file));
    bad2.data.weightEntries[0].bodyFatSource = 'vibes';
    expect(() => parseBackup(JSON.stringify(bad2))).toThrow();
  });
});
