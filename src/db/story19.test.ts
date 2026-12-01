/** Story 19 (D-042): database side of the swap options, the Different machine tag and Time away. */
import { describe, expect, it } from 'vitest';
import { freshDb } from '../test/helpers';
import { addCustomExercise, setUpTraining } from './repo';
import { createBackup, parseBackup, restoreBackup } from '../lib/backup';
import { customExercises } from '../lib/training/custom';
import { t } from '../i18n';
import type { StringKey } from '../i18n';

const TMS = { squat: 135, bench: 90, rdl: 103.5, ohp: 45 };

async function setup() {
  const db = await freshDb();
  await setUpTraining({ bar: { barKg: 20, plateUnit: 'lb', plates: [45, 25, 10, 5, 2.5] }, weightUnit: 'kg', tms: TMS }, db);
  return db;
}

describe('OBS-51786D: own exercises are stored on the program', () => {
  it('adds once per row and name, names it everywhere, and survives a backup round trip', async () => {
    const db = await setup();
    const id = await addCustomExercise({ name: '  Banded   hip thrust ', kind: 'machine', row: 'D3-A1' }, db);
    expect(id).toBe('custom-1');
    expect(await addCustomExercise({ name: 'banded hip thrust', kind: 'machine', row: 'D3-A1' }, db)).toBe('custom-1');
    expect(await addCustomExercise({ name: 'x', kind: 'machine', row: 'D3-A1' }, db)).toBeNull();
    expect(customExercises().map((c) => c.name)).toEqual(['Banded hip thrust']);
    expect(t('exercise.custom-1' as StringKey)).toBe('Banded hip thrust');

    const backup = await createBackup(db);
    expect(backup.schemaVersion).toBe(1);
    const parsed = parseBackup(JSON.stringify(backup));
    const db2 = await freshDb();
    await restoreBackup(db2, parsed.file, 'replace');
    expect((await db2.trainingProgram.get('me'))?.customExercises).toEqual([expect.objectContaining({ id: 'custom-1', name: 'Banded hip thrust', kind: 'machine', row: 'D3-A1' })]);
  });
});

describe('OBS-87398C: the Different machine tag is kept in backups', () => {
  it('round-trips otherMachine and heavyOk', async () => {
    const db = await setup();
    const { buildSession } = await import('../lib/training/session');
    const { createSession } = await import('../lib/training/sessionLog');
    const s = createSession(buildSession({ cycle: 1, week: 1, day: 2, phase: 'maintain', tms: TMS, bodyWeightKg: 73, weightUnit: 'kg' }), 's1', '2026-11-10', 1000);
    const tagged = { ...s, status: 'done' as const, finishedAt: 2000, exercises: s.exercises.map((e, i) => (i === 1 ? { ...e, otherMachine: true } : i === 2 ? { ...e, heavyOk: true } : e)) };
    await db.workoutSessions.put(tagged);
    const parsed = parseBackup(JSON.stringify(await createBackup(db)));
    const db2 = await freshDb();
    await restoreBackup(db2, parsed.file, 'replace');
    const back = await db2.workoutSessions.get('s1');
    expect(back?.exercises[1]?.otherMachine).toBe(true);
    expect(back?.exercises[2]?.heavyOk).toBe(true);
    expect(back?.exercises[0]?.otherMachine).toBeUndefined();
  });
});
