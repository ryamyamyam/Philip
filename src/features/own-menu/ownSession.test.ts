import { describe, expect, it } from 'vitest';
import type { ActualSet, WorkoutSession } from '../../db/types';
import { sessionE1rm, mainIds } from '../../lib/strength/e1rm';
import { nextSessionRef } from '../../lib/training/progress';
import { parseTraining } from '../../lib/training/trainingBackup';
import { addSet, finishOwn, lastLog, newOwnSession, ownExercise, ownRange, recentExercises, removeSet } from './ownSession';

const set = (order: number, kg: number | null, reps: number | null, done = true): ActualSet => ({ order, kg, reps, done, pain: false, copiedFromOrder: false });

function past(date: string, exerciseId: string, sets: ActualSet[], over: Partial<WorkoutSession> = {}): WorkoutSession {
  const s = newOwnSession(`s-${date}-${exerciseId}`, date, Date.parse(`${date}T10:00:00`));
  const { ex } = ownExercise([], exerciseId, 'kg', false);
  return { ...s, status: 'done', finishedAt: s.startedAt + 3600_000, exercises: [{ ...ex, actual: sets }], ...over };
}

describe('Story 28 own menu', () => {
  it('a new own session sits outside the program', () => {
    const s = newOwnSession('x', '2026-12-15', 1);
    expect(s).toMatchObject({ cycle: 0, own: true, status: 'in_progress', exercises: [] });
    // The program's next day ignores it (cycle 0).
    expect(nextSessionRef([{ ...s, status: 'done' }], 1, null)).toEqual(nextSessionRef([], 1, null));
  });

  it('rep ranges: Big 4 heavier, accessories 8–12', () => {
    expect(ownRange(mainIds('squat')[0] as string)).toEqual({ repMin: 5, repMax: 8 });
    expect(ownRange('db-lateral-raise')).toEqual({ repMin: 8, repMax: 12 });
  });

  it('first time: no weight, three sets at the bottom of the range', () => {
    const { ex, step } = ownExercise([], 'db-lateral-raise', 'kg');
    expect(step).toBe('first');
    expect(ex.prescription).toHaveLength(3);
    expect(ex.actual.every((a) => a.kg === null && !a.done)).toBe(true);
  });

  it('double progression from last time', () => {
    const top = past('2026-12-10', 'db-lateral-raise', [set(1, 10, 12), set(2, 10, 12), set(3, 10, 12)]);
    const r1 = ownExercise([top], 'db-lateral-raise', 'kg');
    expect(r1.step).toBe('add');
    expect(r1.ex.actual[0]?.kg).toBe(12.5);
    expect(r1.ex.prescription[0]?.targetReps).toBe(8);
    const mid = past('2026-12-10', 'db-lateral-raise', [set(1, 10, 10), set(2, 10, 9), set(3, 10, 9)]);
    const r2 = ownExercise([mid], 'db-lateral-raise', 'kg');
    expect(r2.step).toBe('hold');
    expect(r2.ex.actual[0]?.kg).toBe(10);
    expect(r2.ex.prescription[0]?.targetReps).toBe(10);
    // Four sets last time → four today.
    const four = past('2026-12-10', 'db-lateral-raise', [set(1, 10, 10), set(2, 10, 10), set(3, 10, 10), set(4, 10, 10)]);
    expect(ownExercise([four], 'db-lateral-raise', 'kg').ex.prescription).toHaveLength(4);
  });

  it('last log is the newest finished one, any mode', () => {
    const a = past('2026-12-01', 'db-lateral-raise', [set(1, 8, 10)]);
    const b = past('2026-12-08', 'db-lateral-raise', [set(1, 9, 10)]);
    expect(lastLog([a, b], 'db-lateral-raise')?.date).toBe('2026-12-08');
    expect(lastLog([a, b], 'db-lateral-raise', b.id)?.date).toBe('2026-12-01');
    expect(recentExercises([a, b])).toEqual(['db-lateral-raise']);
  });

  it('add and remove sets; finishing drops empty exercises', () => {
    const { ex } = ownExercise([], 'db-lateral-raise', 'kg');
    const more = addSet(ex);
    expect(more.actual).toHaveLength(4);
    expect(removeSet(more).actual).toHaveLength(3);
    const s = { ...newOwnSession('x', '2026-12-15', 1), exercises: [{ ...ex, actual: [set(1, 10, 10)] }, ex] };
    const done = finishOwn(s, 5);
    expect(done).toMatchObject({ status: 'done', finishedAt: 5 });
    expect(done.exercises).toHaveLength(1);
  });

  it('own sets count for the Big 4 e1RM (no key sets needed)', () => {
    const squat = mainIds('squat')[0] as string;
    const s = past('2026-12-10', squat, [set(1, 100, 5)]);
    expect(sessionE1rm(s, mainIds('squat'), true)).toBeGreaterThan(100);
  });

  it('survives a backup round trip (cycle 0 only with own)', () => {
    const s = past('2026-12-10', 'db-lateral-raise', [set(1, 10, 10)]);
    const back = parseTraining(JSON.parse(JSON.stringify({ sessions: [s] }))).sessions[0];
    expect(back).toMatchObject({ own: true, cycle: 0 });
    const { own: _own, ...plain } = s;
    void _own;
    expect(() => parseTraining({ sessions: [plain] })).toThrow();
  });
});
