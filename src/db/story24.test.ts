/** Story 24 (D-047): tape measurements on weigh-ins survive a backup; the goal pace line. */
import { describe, expect, it } from 'vitest';
import { freshDb } from '../test/helpers';
import { logWeight } from './repo';
import { createBackup, parseBackup, restoreBackup } from '../lib/backup';
import { rateText } from '../views/goal/rateText';

describe('Story 24: measurements', () => {
  it('saved with a weigh-in, kept by a later weigh-in that day, and through a backup', async () => {
    const a = await freshDb();
    await logWeight('2026-12-10', 77.7, a, { waistCm: 80.04, shoulderCm: 118 });
    await logWeight('2026-12-10', 77.9, a);
    expect(await a.weightEntries.get('2026-12-10')).toMatchObject({ weightKg: 77.9, waistCm: 80, shoulderCm: 118 });
    const b = await freshDb();
    await restoreBackup(b, parseBackup(JSON.stringify(await createBackup(a))).file, 'replace');
    expect(await b.weightEntries.get('2026-12-10')).toMatchObject({ waistCm: 80, shoulderCm: 118 });
  });
  it('rejects a measurement out of range', () => {
    const bad = { format: 'philip-backup', schemaVersion: 1, exportedAt: '2026-12-10T00:00:00Z', data: { weightEntries: [{ date: '2026-12-10', weightKg: 77, createdAt: 1, updatedAt: 1, waistCm: 5 }] } };
    expect(() => parseBackup(JSON.stringify(bad))).toThrow();
  });
});

describe('Story 24: goal pace', () => {
  it('says too fast or too slow against the band, cuts by size', () => {
    expect(rateText(0.78, { min: 0.1, max: 0.2 })).toContain('0.78 % a week');
    expect(rateText(0.78, { min: 0.1, max: 0.2 })).toContain('mostly lands as fat');
    expect(rateText(-0.3, { min: -0.75, max: -0.5 })).toContain('slower');
    expect(rateText(-1.2, { min: -0.75, max: -0.5 })).toContain('0.5–0.75');
  });
});
