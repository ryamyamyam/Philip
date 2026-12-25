/**
 * Story 38 (0.37.6): a backup check that counted whatever arrays a file happened to hold could call a
 * truncated export healthy. All figures invented.
 */
import { describe, expect, it } from 'vitest';
import { freshDb } from '../test/helpers';
import { createBackup } from './backup';
import { BACKUP_SECTIONS, readBackup } from './backupRead';

const complete = {
  schemaVersion: 1,
  data: { profile: null, targetPlans: [], foodEntries: [], savedFoods: [], weightEntries: [], savedMeals: [], training: {} },
};

describe('an incomplete file is reported, not summarised', () => {
  it('names every section the file does not have', () => {
    const { data, ...rest } = complete;
    const { weightEntries, training, ...rump } = data;
    const r = readBackup(JSON.stringify({ ...rest, data: rump }));
    expect('error' in r).toBe(false);
    expect((r as { missing: string[] }).missing.sort()).toEqual(['training', 'weightEntries']);
  });

  it('reports nothing missing from a whole file', () => {
    const r = readBackup(JSON.stringify(complete));
    expect((r as { missing: string[] }).missing).toEqual([]);
  });

  it('counts a present but empty profile as there', () => {
    const r = readBackup(JSON.stringify(complete));
    expect((r as { missing: string[] }).missing).not.toContain('profile');
  });

  it('still reports an unreadable file as unreadable', () => {
    expect(readBackup('{ not json')).toEqual({ error: 'unreadable' });
  });
});

describe('the expected sections match what an export actually writes', () => {
  it('does not drift from createBackup', async () => {
    const db = await freshDb();
    const backup = await createBackup(db, { includeApiKey: false });
    expect(Object.keys(backup.data).sort()).toEqual([...BACKUP_SECTIONS].sort());
  });
});
