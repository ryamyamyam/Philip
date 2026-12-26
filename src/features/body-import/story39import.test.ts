/**
 * Story 39 (0.39.1): the body-import points from the outside check of 0.37.5. All figures are invented.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../db/db';
import { logWeight } from '../../db/repo';
import { parseBodyText } from './parseBody';
import { importRows, loadStamp, removeImport } from './store';

const rows = [
  { date: '2001-03-01', weightKg: 61.1, bodyFatPct: 21.2, phase: null },
  { date: '2001-03-08', weightKg: 61.4, bodyFatPct: 21.1, phase: null },
];

/**
 * Only `Date` is faked: Dexie and fake-indexeddb need real timers to settle, and these tests turn on
 * one weigh-in being written after another, which is a clock question rather than a scheduling one.
 */
const atTime = (iso: string) => vi.setSystemTime(new Date(iso));

beforeEach(async () => {
  await db.weightEntries.clear();
  await db.meta.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  atTime('2001-03-10T00:00:00Z');
});
afterEach(() => vi.useRealTimers());

describe('S-A5: Remove leaves a day he weighed in on again', () => {
  it('keeps his later weigh-in and does not put the import\'s reading back over it', async () => {
    expect(await importRows(rows, false)).toBe(2);
    // A week later he steps on the scale again on a day the import had written.
    atTime('2001-03-17T00:00:00Z');
    const his = await logWeight('2001-03-01', 62.5);

    const removed = await removeImport();

    expect(removed).toBe(1); // only the day the import still owned
    expect(await db.weightEntries.get('2001-03-01')).toEqual(his);
    expect(await db.weightEntries.get('2001-03-08')).toBeUndefined();
  });

  it('a second import does not claim that day back', async () => {
    await importRows(rows, false);
    atTime('2001-03-17T00:00:00Z');
    const his = await logWeight('2001-03-01', 62.5);

    atTime('2001-03-18T00:00:00Z');
    await importRows(rows, true); // "replace" and all

    expect(await db.weightEntries.get('2001-03-01')).toEqual(his);
    expect((await loadStamp())!.dates).not.toContain('2001-03-01');
  });

  it('still removes a day the import does own', async () => {
    await importRows(rows, false);
    expect(await removeImport()).toBe(2);
    expect(await db.weightEntries.count()).toBe(0);
  });

  it('still puts back a weigh-in the import wrote over, when he has not touched it since', async () => {
    const mine = await logWeight('2001-03-01', 60.2);
    await importRows(rows, true);
    await removeImport();
    expect(await db.weightEntries.get('2001-03-01')).toEqual(mine);
  });
});

describe('S-B2: a second paste keeps the first paste\'s blocks', () => {
  it('holds both spans, in date order', async () => {
    await importRows(
      [
        { date: '2001-01-05', weightKg: 60, phase: 'gain' as const },
        { date: '2001-02-05', weightKg: 62, phase: 'gain' as const },
      ],
      false,
    );
    await importRows(
      [
        { date: '2001-05-05', weightKg: 62, phase: 'lose' as const },
        { date: '2001-06-05', weightKg: 60, phase: 'lose' as const },
      ],
      false,
    );
    const blocks = (await loadStamp())!.blocks;
    expect(blocks.map((b) => b.phase)).toEqual(['gain', 'lose']);
  });

  it('does not stack the same span twice when a paste is repeated', async () => {
    const same = [
      { date: '2001-01-05', weightKg: 60, phase: 'gain' as const },
      { date: '2001-02-05', weightKg: 62, phase: 'gain' as const },
    ];
    await importRows(same, false);
    await importRows(same, true);
    expect((await loadStamp())!.blocks).toHaveLength(1);
  });
});

describe('S-B3: the paste reads its own units, and says what it found', () => {
  const today = '2001-12-31';

  it('reads a line in pounds as pounds', () => {
    const { rows: got } = parseBodyText('2001\n3/01 165 lb\n', today);
    expect(got).toHaveLength(1);
    expect(got[0]!.weightKg).toBeCloseTo(74.8, 1);
  });

  it('still reads a line with no unit as kilograms', () => {
    const { rows: got } = parseBodyText('2001\n3/01 74.8\n', today);
    expect(got[0]!.weightKg).toBe(74.8);
  });

  it('reports the lightest and the heaviest', () => {
    const p = parseBodyText('2001\n3/01 60.5\n3/08 62.5\n3/15 61.5\n', today);
    expect(p.lowKg).toBe(60.5);
    expect(p.highKg).toBe(62.5);
  });

  it('names a date that appears twice, and still lets the last line win', () => {
    const p = parseBodyText('2001\n3/01 60.5\n3/01 61.5\n', today);
    expect(p.duplicates).toEqual(['2001-03-01']);
    expect(p.rows).toHaveLength(1);
    expect(p.rows[0]!.weightKg).toBe(61.5);
  });

  it('says nothing about duplicates when there are none', () => {
    expect(parseBodyText('2001\n3/01 60.5\n3/08 61.5\n', today).duplicates).toEqual([]);
  });
});
