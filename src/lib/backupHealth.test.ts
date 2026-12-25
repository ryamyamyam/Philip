/**
 * Story 37 (Part A): how safe the record is. The urgency rule and the backup reader, which is what lets him
 * check a file really holds his history before trusting it.
 */
import { describe, expect, it } from 'vitest';
import { BACKUP_MIN_ENTRIES, backupUrgency, daysSinceBackup, PB_BACKUP } from './backupHealth';
import { readBackup } from './backupRead';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 25);

describe('how loudly to ask for a backup', () => {
  it('says nothing until there is data worth protecting', () => {
    expect(backupUrgency({ lastAt: null, entries: BACKUP_MIN_ENTRIES - 1 }, NOW)).toBe('fine');
  });

  it('never backed up, with real data, is its own case', () => {
    expect(backupUrgency({ lastAt: null, entries: 500 }, NOW)).toBe('never');
  });

  it('escalates quietly, then insistently', () => {
    expect(backupUrgency({ lastAt: NOW - 2 * DAY, entries: 500 }, NOW)).toBe('fine');
    expect(backupUrgency({ lastAt: NOW - PB_BACKUP.nudgeDays * DAY, entries: 500 }, NOW)).toBe('nudge');
    expect(backupUrgency({ lastAt: NOW - PB_BACKUP.insistDays * DAY, entries: 500 }, NOW)).toBe('insist');
  });

  it('an import always asks, however fresh the last backup', () => {
    expect(backupUrgency({ lastAt: NOW - DAY, entries: 500, importedSince: true }, NOW)).toBe('insist');
  });

  it('counts whole days, and knows when there is nothing to count', () => {
    expect(daysSinceBackup(NOW - 3 * DAY - 1000, NOW)).toBe(3);
    expect(daysSinceBackup(null, NOW)).toBeNull();
  });
});

describe('reading a backup back', () => {
  const file = JSON.stringify({
    format: 'philip-backup',
    schemaVersion: 1,
    data: {
      profile: { id: 'me', weightKg: 70, bodyFatPct: 18 },
      weightEntries: [
        { date: '2024-04-01', weightKg: 70, musclePct: 40, visceralLevel: 6 },
        { date: '2026-12-23', weightKg: 70, bodyFatPct: 18, bodyFatSource: 'scale', chestCm: 95 },
      ],
      training: { sessions: [{ date: '2026-12-20', exercises: [{ actual: [{ doneAt: 1, rir: 2 }] }] }], tmHistory: [{ tmKg: 140, bankKg: 1 }] },
    },
  });

  it('reports what the file holds, with its date range', () => {
    const r = readBackup(file);
    expect('error' in r).toBe(false);
    if ('error' in r) return;
    expect(r.schemaVersion).toBe(1);
    expect(r.from).toBe('2024-04-01');
    expect(r.to).toBe('2026-12-23');
    expect(r.tables.find((t) => t.name === 'weightEntries')?.rows).toBe(2);
  });

  it('finds the fields added since the schema froze, so a restore can be trusted with them', () => {
    const r = readBackup(file);
    if ('error' in r) throw new Error('should read');
    for (const f of ['bodyFatPct', 'bodyFatSource', 'chestCm', 'musclePct', 'visceralLevel', 'doneAt', 'rir', 'bankKg']) {
      expect(r.newerFields).toContain(f);
    }
  });

  it('says plainly when a file cannot be read, instead of throwing', () => {
    expect(readBackup('not json')).toEqual({ error: 'unreadable' });
    expect(readBackup('null')).toEqual({ error: 'unreadable' });
  });

  it('reads a file with no wrapper too', () => {
    const r = readBackup(JSON.stringify({ weightEntries: [{ date: '2026-01-01' }] }));
    if ('error' in r) throw new Error('should read');
    expect(r.tables[0]?.name).toBe('weightEntries');
    expect(r.schemaVersion).toBeNull();
  });
});
