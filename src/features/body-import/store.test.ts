/** Story 36.6: Remove leaves his own weigh-ins as they were, replaced days included. */
import { beforeEach, expect, it } from 'vitest';
import { db } from '../../db/db';
import { logWeight } from '../../db/repo';
import { importRows, removeImport } from './store';

const rows = [
  { date: '2026-12-15', weightKg: 78.3, bodyFatPct: 18.7, phase: null },
  { date: '2026-12-21', weightKg: 78.1, bodyFatPct: 19.3, phase: null },
];
beforeEach(async () => {
  await db.weightEntries.clear();
  await db.meta.clear();
});

it('keeps his day by default, and Remove does not touch it', async () => {
  const mine = await logWeight('2026-12-15', 77.7);
  expect(await importRows(rows, false)).toBe(1);
  await removeImport();
  expect(await db.weightEntries.toArray()).toEqual([mine]);
});

it('replace, then Remove, puts his own weigh-in back, also after importing twice', async () => {
  const mine = await logWeight('2026-12-15', 77.7);
  await importRows(rows, true);
  expect((await db.weightEntries.get('2026-12-15'))?.weightKg).toBe(78.3);
  await importRows(rows, true);
  await removeImport();
  expect(await db.weightEntries.toArray()).toEqual([mine]);
});
