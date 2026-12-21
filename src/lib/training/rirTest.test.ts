/**
 * PB-4.14 (Story 33, OBS-31490F): "it's very hard to imagine how many clean sets I can do more". The
 * calibration set answers it with his own numbers: due every few weeks, read as the gap between what he
 * got and where his order said the set would end.
 */
import { describe, expect, it } from 'vitest';
import type { Prescribed } from './session';
import type { SessionExercise, WorkoutSession } from '../../db/types';
import { dueForTest, lastTestDate } from './rirTest';
import { biasVerdict, testGap, testedExercise } from './rirGap';
import { PB_RIR } from '../playbook/rules';

const order = (o: number, targetReps: number, rir: number, kind: Prescribed['kind'] = 'accessory'): Prescribed => ({
  order: o,
  kind,
  kg: 100,
  pct: null,
  repMin: targetReps,
  repMax: targetReps + 3,
  timed: false,
  perSide: false,
  rir,
  restSec: 120,
  targetReps,
});

const ex = (over: Partial<SessionExercise> = {}, reps = 12): SessionExercise => ({
  slot: 'main',
  exerciseId: 'squat',
  swappedFrom: null,
  note: '',
  prescription: [order(0, 5, 0, 'warmup'), order(1, 12, 1)],
  actual: [
    { order: 0, kg: 60, reps: 5, done: true, pain: false, copiedFromOrder: false },
    { order: 1, kg: 100, reps, done: true, pain: false, copiedFromOrder: false },
  ],
  ...over,
});

const session = (date: string, over: Partial<WorkoutSession> = {}, exercises = [ex()]): WorkoutSession =>
  ({ id: date, date, status: 'done', cycle: 1, week: 1, day: 1, block: 'A', startedAt: 1, exercises, ...over }) as unknown as WorkoutSession;

describe('PB-4.14 when a test is due', () => {
  it('not before he has trained the lift, then every testEveryWeeks weeks', () => {
    expect(dueForTest([], 'squat', '2026-12-21')).toBe(false);
    // Trained once, never tested: due.
    expect(dueForTest([session('2026-12-14')], 'squat', '2026-12-21')).toBe(true);
    // Tested recently: not due again yet.
    const tested = session('2026-12-14', {}, [ex({ rirTest: true })]);
    expect(dueForTest([tested], 'squat', '2026-12-21')).toBe(false);
    // Four weeks on: due.
    expect(dueForTest([tested], 'squat', '2027-01-11')).toBe(true);
    expect(lastTestDate([tested], 'squat')).toBe('2026-12-14');
    // Another lift's test doesn't count for this one.
    expect(dueForTest([tested], 'bench', '2027-01-11')).toBe(false);
  });
});

describe('PB-4.14 reading the gap', () => {
  it('compares what he got with the failure point the order implied', () => {
    // Ordered 12 reps leaving 1 in the tank, so the order pointed at 13. He got 18.
    const got = testGap(ex({ rirTest: true }, 18))!;
    expect(got).toEqual({ got: 18, predicted: 13, diff: 5 });
    expect(biasVerdict(got)).toBe('under');
    // He ran out early.
    expect(biasVerdict(testGap(ex({ rirTest: true }, 10))!)).toBe('over');
    // Within a rep: his gauge is fine, say nothing clever.
    expect(biasVerdict(testGap(ex({ rirTest: true }, 13))!)).toBe('close');
    // Not a test set: nothing to read.
    expect(testGap(ex({}, 18))).toBeNull();
    // Wildly off: that wasn't the set that was asked for.
    expect(testGap(ex({ rirTest: true }, 13 + PB_RIR.biasMaxReps + 1))).toBeNull();
  });

  it('finds the tested exercise in a finished session', () => {
    expect(testedExercise(session('2026-12-21'))).toBeNull();
    expect(testedExercise(session('2026-12-21', {}, [ex({ rirTest: true })]))?.exerciseId).toBe('squat');
  });
});
