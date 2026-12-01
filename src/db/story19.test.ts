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

describe('PB-9.1: Time away is written on the cycle', async () => {
  const { startCycle, saveWorkoutSession, setTrainingDays } = await import('./repo');
  const { logBreak, previewBreak, undoBreak } = await import('./breakRepo');
  const { buildSession } = await import('../lib/training/session');
  const { createSession } = await import('../lib/training/sessionLog');
  const { planDates } = await import('../lib/training/schedule');
  const { tmsForCycle } = await import('../lib/training/progress');
  const done = (date: string, week: 1 | 2 | 3 | 4, day: 1 | 2 | 3 | 4) => ({
    ...createSession(buildSession({ cycle: 1, week, day, phase: 'gain', tms: TMS, weightUnit: 'kg' }), `s-${date}`, date, 1),
    status: 'done' as const,
    finishedAt: 2,
  });
  const LOG = [done('2026-11-02', 1, 1), done('2026-11-03', 1, 2), done('2026-11-05', 1, 3), done('2026-11-06', 1, 4), done('2026-11-09', 2, 1), done('2026-11-10', 2, 2)];
  const AWAY = { start: '2026-11-11', end: '2026-11-19' };
  const TODAY = '2026-11-20';
  async function withCycle() {
    const db = await setup();
    await setTrainingDays([1, 2, 4, 5], db);
    await startCycle({ index: 1, block: 'A', startedAt: new Date('2026-11-02T08:00:00').getTime(), phase: 'gain', tms: TMS, goal: { startWeightKg: 73, startBfPct: 15, endWeightKg: 74, weeklyRatePct: 0.3, bfLinePct: 16, source: 'philip', targetPlanId: null, deadline: '2026-11-29' } }, db);
    for (const s of LOG) await saveWorkoutSession(s, db);
    return db;
  }
  const remaining = async (db: Awaited<ReturnType<typeof withCycle>>) => {
    const program = (await db.trainingProgram.get('me'))!;
    const cycle = (await db.cycles.get(1))!;
    return planDates({ today: TODAY, trainingDays: program.trainingDays, sessions: await db.workoutSessions.toArray(), cycle: 1, breaks: cycle.breaks ?? [] });
  };

  it('Shift everything: nothing skipped, goal date +9 days, 4 lighter workouts; Undo puts it back', async () => {
    const db = await withCycle();
    const p = await previewBreak({ ...AWAY, activity: 'none', choice: 'shift' }, db, TODAY);
    expect(p).toMatchObject({ days: 9, tier: 'week90', reentry: { sessions: 4, loadPct: 0.9, volume: 0.7 }, deadlineFrom: '2026-11-29', deadlineTo: '2026-12-08', skipCount: 5 });
    const rec = await logBreak({ ...AWAY, activity: 'none', choice: 'shift' }, db, TODAY, 1000);
    expect(rec?.tier).toBe('week90');
    const cycle = (await db.cycles.get(1))!;
    expect(cycle.goal.deadline).toBe('2026-12-08');
    expect(cycle.breaks).toHaveLength(1);
    expect((await remaining(db)).length).toBe(10);
    expect(await undoBreak(1000, db, 2000)).toBe(true);
    const back = (await db.cycles.get(1))!;
    expect(back.goal.deadline).toBe('2026-11-29');
    expect(back.breaks).toEqual([]);
  });

  it('Keep my dates: the 5 workouts in that time are skipped; Undo removes them; no Undo after 24 h', async () => {
    const db = await withCycle();
    await logBreak({ ...AWAY, activity: 'none', choice: 'keep' }, db, TODAY, 1000);
    const skipped = (await db.workoutSessions.toArray()).filter((s) => s.status === 'skipped');
    expect(skipped.map((s) => s.date).sort()).toEqual(['2026-11-12', '2026-11-13', '2026-11-16', '2026-11-17', '2026-11-19']);
    expect((await db.cycles.get(1))!.goal.deadline).toBe('2026-11-29');
    expect((await remaining(db)).length).toBe(5);
    expect(await undoBreak(1000, db, 1000 + 25 * 3600_000)).toBe(false);
    expect(await undoBreak(1000, db, 2000)).toBe(true);
    expect((await db.workoutSessions.toArray()).filter((s) => s.status === 'skipped')).toEqual([]);
  });

  it('over four weeks: TMs appended at 90% (history kept), Undo appends them back; backup keeps the break', async () => {
    const db = await withCycle();
    const long = { start: '2026-11-11', end: '2026-12-15' };
    const at = Date.now() + 1000;
    await logBreak({ ...long, activity: 'none', choice: 'shift' }, db, '2026-12-16', at);
    const hist = await db.tmHistory.toArray();
    expect(tmsForCycle(hist, 1).squat).toBe(121.5);
    expect(hist.length).toBe(8);
    const parsed = parseBackup(JSON.stringify(await createBackup(db)));
    const db2 = await freshDb();
    await restoreBackup(db2, parsed.file, 'replace');
    expect((await db2.cycles.get(1))?.breaks?.[0]).toMatchObject({ ...long, tier: 'reset', choice: 'shift' });
    await undoBreak(at, db, at + 1000);
    expect(tmsForCycle(await db.tmHistory.toArray(), 1).squat).toBe(135);
    expect((await db.tmHistory.toArray()).length).toBe(12);
  });
});
