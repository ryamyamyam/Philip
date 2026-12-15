/** Story 29 (D-052): repository changes (transactional session updates). */
import { describe, expect, it } from 'vitest';
import { sameSessionExercise, saveWorkoutSession, updateWorkoutSession } from './repo';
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
