/**
 * Story 38 (0.37.6): PB_BACKUP.afterImport was a rule with nothing behind it. `backupUrgency` branched on
 * `importedSince`, but nothing ever set it, so an import never asked for a backup. All figures are invented.
 */
import { describe, expect, it } from 'vitest';
import { freshDb } from '../test/helpers';
import { META, getMeta } from '../db/repo';
import { createBackup, parseBackup, restoreBackup } from './backup';
import { backupUrgency, importedSince, PB_BACKUP } from './backupHealth';

const DAY = 86_400_000;

describe('history that arrived since the last export', () => {
  it('counts an import made after the last backup', () => {
    expect(importedSince(2_000, 1_000)).toBe(true);
  });

  it('does not count one made before it', () => {
    expect(importedSince(1_000, 2_000)).toBe(false);
  });

  it('counts an import when there has never been a backup', () => {
    expect(importedSince(1_000, null)).toBe(true);
  });

  it('reads an unknown import time as no import', () => {
    expect(importedSince(null, 1_000)).toBe(false);
    expect(importedSince(undefined, undefined)).toBe(false);
  });

  it('insists even when the last backup is only minutes old', () => {
    const now = 10 * DAY;
    const state = { lastAt: now - 60_000, entries: 40 };
    expect(backupUrgency(state, now)).toBe('fine');
    expect(backupUrgency({ ...state, importedSince: true }, now)).toBe('insist');
    expect(PB_BACKUP.afterImport).toBe(true);
  });
});

describe('a restore is an import', () => {
  it('stamps the import time on the device that restored', async () => {
    const source = await freshDb();
    const text = JSON.stringify(await createBackup(source, { includeApiKey: false }));

    const target = await freshDb();
    expect(await getMeta<number>(META.lastImportAt, target)).toBeUndefined();

    const before = Date.now();
    await restoreBackup(target, parseBackup(text).file, 'replace');
    const stamped = await getMeta<number>(META.lastImportAt, target);

    expect(typeof stamped).toBe('number');
    expect(stamped as number).toBeGreaterThanOrEqual(before);
  });
});
