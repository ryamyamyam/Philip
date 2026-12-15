/** Story 29 (D-052): repository changes (transactional session updates). */
import { describe, expect, it } from 'vitest';
import { addCoachMessage, addTm, sameSessionExercise, saveWorkoutSession, setUpTraining, updateTrainingProgram, updateWorkoutSession } from './repo';
import { createBackup, parseBackup, restoreBackup } from '../lib/backup';
import { loadBrief, recentSessions } from './coachBrief';
import { addDays } from '../lib/date';
import { barKgFrom, defaultBarIn, defaultUnit } from '../lib/training/plates';
import { defaultDaysFor } from '../lib/training/schedule';
import { buildSession } from '../lib/training/session';
import { createSession } from '../lib/training/sessionLog';
import { freshDb } from '../test/helpers';
import type { SessionExercise, WorkoutSession } from './types';

const TMS = { squat: 100, bench: 90, rdl: 103.5, ohp: 45 };
const open = (): WorkoutSession => createSession(buildSession({ cycle: 1, week: 1, day: 2, phase: 'gain', tms: TMS, weightUnit: 'kg' }), 's1', '2026-12-15', 10);

/** Logs one set of one exercise on the stored session (as SessionView does). */
const logSet = (ref: SessionExercise, order: number, kg: number, reps: number) => (s: WorkoutSession) => ({
  ...s,
  exercises: s.exercises.map((e) => (sameSessionExercise(e, ref) ? { ...e, actual: e.actual.map((a) => (a.order === order ? { ...a, kg, reps, done: true } : a)) } : e)),
});

describe('Story 29 item 4: updateWorkoutSession', () => {
  it('two quick edits to different sets, the first not awaited, both land', async () => {
    const db = await freshDb();
    const s = open();
    await saveWorkoutSession(s, db);
    const main = s.exercises[0]!;
    const acc = s.exercises[1]!;
    const a = updateWorkoutSession(s.id, logSet(main, main.actual[0]!.order, 60, 5), db);
    const b = updateWorkoutSession(s.id, logSet(acc, acc.actual[0]!.order, 20, 10), db);
    await Promise.all([a, b]);
    const stored = (await db.workoutSessions.get(s.id))!;
    expect(stored.exercises[0]!.actual[0]).toMatchObject({ kg: 60, reps: 5, done: true });
    expect(stored.exercises[1]!.actual[0]).toMatchObject({ kg: 20, reps: 10, done: true });
  });

  it('two edits to two sets of one exercise both land', async () => {
    const db = await freshDb();
    const s = open();
    await saveWorkoutSession(s, db);
    const main = s.exercises[0]!;
    await Promise.all([
      updateWorkoutSession(s.id, logSet(main, main.actual[0]!.order, 50, 5), db),
      updateWorkoutSession(s.id, logSet(main, main.actual[1]!.order, 55, 5), db),
    ]);
    const stored = (await db.workoutSessions.get(s.id))!;
    expect(stored.exercises[0]!.actual[0]!.kg).toBe(50);
    expect(stored.exercises[0]!.actual[1]!.kg).toBe(55);
  });

  it('matches the exercise, not its position, after the day is reordered', async () => {
    const db = await freshDb();
    const s = open();
    await saveWorkoutSession({ ...s, exercises: [...s.exercises].reverse() }, db);
    const main = s.exercises[0]!;
    await updateWorkoutSession(s.id, logSet(main, main.actual[0]!.order, 70, 3), db);
    const stored = (await db.workoutSessions.get(s.id))!;
    const found = stored.exercises.find((e) => sameSessionExercise(e, main))!;
    expect(found.actual[0]!.kg).toBe(70);
    expect(stored.exercises[0]!.slot).not.toBe('main');
  });

  it('keeps the frozen orders', async () => {
    const db = await freshDb();
    const s = open();
    await saveWorkoutSession(s, db);
    const before = s.exercises[0]!.prescription[0]!.kg;
    await updateWorkoutSession(s.id, (x) => ({ ...x, exercises: x.exercises.map((e, i) => (i === 0 ? { ...e, prescription: e.prescription.map((p) => ({ ...p, kg: 999 })) } : e)) }), db);
    expect((await db.workoutSessions.get(s.id))!.exercises[0]!.prescription[0]!.kg).toBe(before);
  });

  it('returns null for a session that is gone', async () => {
    const db = await freshDb();
    expect(await updateWorkoutSession('nope', (x) => x, db)).toBeNull();
  });
});

describe('Story 29 items 9 and 11: setup', () => {
  const base = { bar: { barKg: 20, plateUnit: 'kg' as const, plates: [25, 20] }, weightUnit: 'kg' as const, tms: { squat: 100 } };

  it('fresh device: setup turns the strength board on', async () => {
    const db = await freshDb();
    await setUpTraining(base, db);
    expect((await db.meta.get('extras'))?.value).toEqual({ strengthBoard: true });
  });

  it('an existing extras row is left as it is', async () => {
    const db = await freshDb();
    await db.meta.put({ key: 'extras', value: { strengthBoard: false, gyms: true } });
    await setUpTraining(base, db);
    expect((await db.meta.get('extras'))?.value).toEqual({ strengthBoard: false, gyms: true });
  });

  it('days a week and minutes are saved with the program', async () => {
    const db = await freshDb();
    await setUpTraining({ ...base, time: { days: defaultDaysFor(5), strengthMin: 50, cardioMin: 20 } }, db);
    const p = (await db.trainingProgram.get('me'))!;
    expect(p.trainingDays).toEqual(defaultDaysFor(5));
    expect(p.trainingDays).toHaveLength(5);
    expect(p.availability).toEqual({ strengthMin: 50, cardioMin: 20 });
  });
});

describe('Story 29 item 5: bar in the plate unit', () => {
  it('lb plates + 45 → 20.41 kg; kg + 20 → 20; 100 is not a bar', () => {
    expect(barKgFrom(45, 'lb')).toBe(20.41);
    expect(barKgFrom(20, 'kg')).toBe(20);
    expect(barKgFrom(100, 'kg')).toBeNull();
    expect(barKgFrom(100, 'lb')).toBeNull();
    expect(barKgFrom(null, 'kg')).toBeNull();
  });
  it('one default for both switches: lb in US English, else kg', () => {
    expect(defaultUnit('en-US')).toBe('lb');
    expect(defaultUnit('en-GB')).toBe('kg');
    expect(defaultUnit('zh-TW')).toBe('kg');
    expect(defaultBarIn('lb')).toBe(45);
    expect(defaultBarIn('kg')).toBe(20);
  });
});

describe('Story 29: backups keep the new optional fields (schemaVersion 1)', () => {
  it('outside flags (chat, report, thread), keepScreenOn and an unrated TM survive a round trip', async () => {
    const db = await freshDb();
    await setUpTraining({ bar: { barKg: 20, plateUnit: 'kg', plates: [25] }, weightUnit: 'kg', tms: { squat: 100 } }, db);
    await updateTrainingProgram({ keepScreenOn: false }, db);
    await addTm({ lift: 'squat', tmKg: 100, effectiveCycle: 2, reason: 'unrated' }, db);
    await addCoachMessage({ from: 'philip', text: 'Sauna is fine.', at: 5, outside: true }, db);
    await addCoachMessage({ from: 'philip', text: 'Protein stays.', at: 6 }, db);
    const s = { ...open(), status: 'done' as const, finishedAt: 20 };
    await saveWorkoutSession({ ...s, coach: { report: 'Sleep more.', reportOutside: true, proposals: [], messages: [{ from: 'philip', text: 'Walk more.', at: 7, outside: true }], createdAt: 1, updatedAt: 1 } }, db);
    const text = JSON.stringify(await createBackup(db));
    const parsed = parseBackup(text);
    expect(parsed.file.schemaVersion).toBe(1);
    const b = await freshDb();
    await restoreBackup(b, parsed.file, 'replace');
    const msgs = await b.coachMessages.orderBy('at').toArray();
    expect(msgs.map((m) => m.outside)).toEqual([true, undefined]);
    const thread = (await b.workoutSessions.get(s.id))?.coach;
    expect(thread?.reportOutside).toBe(true);
    expect(thread?.messages[0]?.outside).toBe(true);
    expect((await b.trainingProgram.get('me'))?.keepScreenOn).toBe(false);
    expect((await b.tmHistory.toArray()).some((r) => r.reason === 'unrated')).toBe(true);
  });
});

describe('Story 29 item 17: the brief reads recent sessions through the indexes', () => {
  it('a year of sessions (about 200): same brief, far fewer rows read', async () => {
    const db = await freshDb();
    await setUpTraining({ bar: { barKg: 20, plateUnit: 'kg', plates: [25, 20, 15, 10, 5, 2.5, 1.25] }, weightUnit: 'kg', tms: TMS }, db);
    const start = '2025-12-16';
    let n = 0;
    for (let cycle = 1; cycle <= 13; cycle++) {
      for (const week of [1, 2, 3, 4] as const) {
        for (const day of [1, 2, 3, 4] as const) {
          const date = addDays(start, Math.floor(n * 1.75));
          const plan = buildSession({ cycle, week, day, phase: 'gain', tms: TMS, weightUnit: 'kg' });
          const s = createSession(plan, `y${n}`, date, 1_000 + n);
          const done: WorkoutSession = {
            ...s,
            status: 'done',
            finishedAt: 2_000 + n,
            exercises: s.exercises.map((e) => ({ ...e, actual: e.actual.map((a) => { const p = e.prescription.find((x) => x.order === a.order); return { ...a, kg: p?.kg ?? null, reps: p?.repMin ?? 5, done: true }; }) })),
          };
          await db.workoutSessions.put(done);
          n++;
        }
      }
    }
    expect(n).toBe(208);
    await db.trainingProgram.update('me', { currentCycle: 13 });
    const today = '2026-12-15';
    const recent = await recentSessions(db, 13, today);
    expect(recent.length).toBeLessThan(80);
    const full = await loadBrief(today, { fullHistory: true }, db);
    const indexed = await loadBrief(today, {}, db);
    expect(full).toContain('Main lifts, best set per session, newest first:');
    expect(full).toContain('Recent workouts, newest first:');
    expect(indexed).toBe(full);
  });
});
