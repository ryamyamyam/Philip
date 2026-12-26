/**
 * Story 39 (0.39.4): the workout points from the outside check of 0.37.5. Figures invented.
 */
import { describe, expect, it } from 'vitest';
import { freshDb } from '../test/helpers';
import { applyDueBreaks, logBreak, previewBreak, undoBreak } from './breakRepo';
import { deleteWorkoutSession } from './repo';
import { gapToAsk } from '../lib/training/breaks';
import { workoutCardState } from '../lib/training/progress';
import type { PhilipDB } from './db';
import type { CycleRecord, TrainingProgram, WorkoutSession } from './types';

const PROGRAM: TrainingProgram = {
  id: 'me',
  startedAt: Date.UTC(2001, 0, 1),
  bar: { barKg: 20, plateUnit: 'kg', plates: [20, 10, 5] },
  weightUnit: 'kg',
  unavailableEquipment: [],
  currentCycle: 1,
  trainingDays: [1, 3, 5],
  createdAt: 1,
  updatedAt: 1,
};

const CYCLE: CycleRecord = {
  index: 1,
  block: 'A',
  startedAt: Date.UTC(2001, 0, 1),
  phase: 'gain',
  tms: { squat: 11, bench: 12, rdl: 13, ohp: 14 },
  goal: { startWeightKg: 80, startBfPct: null, endWeightKg: 84, weeklyRatePct: 0.5, bfLinePct: null, source: 'philip', targetPlanId: null, deadline: '2001-03-01' },
};

const session = (over: Partial<WorkoutSession> = {}): WorkoutSession => ({
  id: 'made-up-session',
  date: '2001-01-08',
  cycle: 1,
  block: 'A',
  week: 1,
  day: 1,
  status: 'done',
  estMinutes: 60,
  startedAt: 1,
  finishedAt: 2,
  exercises: [],
  ...over,
});

const setUp = async (db: PhilipDB, cycle: Partial<CycleRecord> = {}) => {
  await db.trainingProgram.put(PROGRAM);
  await db.cycles.put({ ...CYCLE, ...cycle });
  for (const lift of ['squat', 'bench', 'rdl', 'ohp'] as const) {
    await db.tmHistory.add({ lift, tmKg: CYCLE.tms[lift], effectiveCycle: 1, reason: 'setup', createdAt: 1 });
  }
};

describe('W-A1: an own workout can be discarded while a cycle runs', () => {
  it('deletes one, although it sits on cycle 0', async () => {
    const a = await freshDb();
    await setUp(a);
    await a.workoutSessions.put(session({ id: 'own-one', cycle: 0, own: true, status: 'in_progress', finishedAt: null }));
    await deleteWorkoutSession('own-one', a);
    expect(await a.workoutSessions.get('own-one')).toBeUndefined();
  });

  it('deletes a planned workout left open through a reset, whose cycle is gone', async () => {
    const a = await freshDb();
    await setUp(a);
    await a.workoutSessions.put(session({ id: 'orphan', cycle: 1, status: 'in_progress', finishedAt: null }));
    await a.trainingProgram.put({ ...PROGRAM, currentCycle: 2 });
    await deleteWorkoutSession('orphan', a);
    expect(await a.workoutSessions.get('orphan')).toBeUndefined();
  });

  it('still refuses a finished log from a cycle that has moved on', async () => {
    const a = await freshDb();
    await setUp(a);
    await a.workoutSessions.put(session({ id: 'old-done', cycle: 1, status: 'done' }));
    await a.trainingProgram.put({ ...PROGRAM, currentCycle: 2 });
    await expect(deleteWorkoutSession('old-done', a)).rejects.toThrow();
  });
});

describe('W-A5: a break still to come does not lower the training maxes yet', () => {
  const future = { start: '2001-02-01' as const, end: '2001-03-05' as const, activity: 'none' as const, choice: 'shift' as const };

  it('holds the cut until the break is over', async () => {
    const a = await freshDb();
    await setUp(a);
    const before = (await a.tmHistory.toArray()).length;
    await logBreak(future, a, '2001-01-20');
    // Nothing new in the training-max history: the workouts before the trip stay at full weight.
    expect((await a.tmHistory.toArray()).length).toBe(before);
    const rec = (await a.cycles.get(1))!.breaks![0]!;
    expect(rec.pendingTmPct).toBeGreaterThan(0);
  });

  it('applies it once the break has ended', async () => {
    const a = await freshDb();
    await setUp(a);
    await logBreak(future, a, '2001-01-20');
    const before = (await a.tmHistory.toArray()).length;
    expect(await applyDueBreaks(a, '2001-03-06')).toBe(1);
    expect((await a.tmHistory.toArray()).length).toBeGreaterThan(before);
    expect((await a.cycles.get(1))!.breaks![0]!.pendingTmPct).toBeUndefined();
  });

  it('does nothing twice over', async () => {
    const a = await freshDb();
    await setUp(a);
    await logBreak(future, a, '2001-01-20');
    await applyDueBreaks(a, '2001-03-06');
    expect(await applyDueBreaks(a, '2001-03-07')).toBe(0);
  });
});

describe('W-A6: undoing one break leaves another one alone', () => {
  it('subtracts its own days rather than restoring the date it found', async () => {
    const a = await freshDb();
    await setUp(a);
    const first = await logBreak({ start: '2001-01-10', end: '2001-01-17', activity: 'none', choice: 'shift' }, a, '2001-01-18', 1000);
    const afterFirst = (await a.cycles.get(1))!.goal.deadline!;
    await logBreak({ start: '2001-01-20', end: '2001-01-27', activity: 'none', choice: 'shift' }, a, '2001-01-28', 2000);
    const afterSecond = (await a.cycles.get(1))!.goal.deadline!;
    expect(afterSecond > afterFirst).toBe(true);

    expect(await undoBreak(first!.createdAt, a, 1000)).toBe(true);
    const afterUndo = (await a.cycles.get(1))!.goal.deadline!;
    // The second break's shift survives: the date went back by the first break's days only.
    expect(afterUndo > CYCLE.goal.deadline!).toBe(true);
    expect(afterUndo < afterSecond).toBe(true);
  });
});

describe('W-B5: a gap never starts inside a break already logged', () => {
  it('starts the day after the break', () => {
    const got = gapToAsk({
      cycleStart: '2001-01-01',
      today: '2001-01-20',
      sessions: [session({ date: '2001-01-02' })],
      trainingDays: [1, 3, 5],
      weekDays: null,
      breaks: [{ start: '2001-01-03', end: '2001-01-10' }],
    });
    expect(got?.start).toBe('2001-01-11');
  });
});

describe('W-B6 and W-B7: what counts as today\'s workout', () => {
  it('an own workout done today does not hide the planned one', () => {
    const state = workoutCardState(PROGRAM, [session({ date: '2001-01-08', cycle: 0, own: true })], '2001-01-08');
    expect(state.kind).not.toBe('doneToday');
  });

  it('a planned workout done today still does', () => {
    const state = workoutCardState(PROGRAM, [session({ date: '2001-01-08' })], '2001-01-08');
    expect(state.kind).toBe('doneToday');
  });

  it('the next date after one done today steps over time away', () => {
    const away = [{ start: '2001-01-09', end: '2001-01-20' }];
    const state = workoutCardState(PROGRAM, [session({ date: '2001-01-08' })], '2001-01-08', away);
    expect(state.kind).toBe('doneToday');
    if (state.kind === 'doneToday' && state.nextDate) expect(state.nextDate > '2001-01-20').toBe(true);
  });
});

describe('W-B8: confirming a break does not mark the open workout as skipped', () => {
  it('leaves the open session\'s day out', async () => {
    const a = await freshDb();
    await setUp(a);
    await a.workoutSessions.put(session({ id: 'open-now', date: '2001-01-10', status: 'in_progress', finishedAt: null }));
    await logBreak({ start: '2001-01-10', end: '2001-01-14', activity: 'none', choice: 'keep' }, a, '2001-01-10');
    const skipped = (await a.workoutSessions.toArray()).filter((s) => s.status === 'skipped');
    expect(skipped.some((s) => s.date === '2001-01-10')).toBe(false);
    expect((await a.workoutSessions.get('open-now'))!.status).toBe('in_progress');
  });
});

describe('W-B9: two parts of one swapped slot are not the same exercise', () => {
  it('tells them apart by their part id', async () => {
    const { sameSessionExercise } = await import('./repo');
    const base = { slot: 'A1' as const, exerciseId: 'made-up-b', continues: true };
    expect(sameSessionExercise({ ...base, partId: 'p1' }, { ...base, partId: 'p2' })).toBe(false);
    expect(sameSessionExercise({ ...base, partId: 'p1' }, { ...base, partId: 'p1' })).toBe(true);
  });

  it('still matches a pair from before Story 39, which have no ids', async () => {
    const { sameSessionExercise } = await import('./repo');
    const base = { slot: 'A1' as const, exerciseId: 'made-up-b', continues: true };
    expect(sameSessionExercise(base, base)).toBe(true);
    expect(sameSessionExercise(base, { ...base, exerciseId: 'made-up-c' })).toBe(false);
  });
});

describe('W-C1: one further ask once a dismissed gap grows', () => {
  const input = (over: Record<string, unknown> = {}) => ({
    cycleStart: '2001-01-01' as const,
    today: '2001-01-20' as const,
    sessions: [session({ date: '2001-01-05' })],
    trainingDays: [1, 3, 5] as const,
    weekDays: null,
    breaks: [],
    ...over,
  });

  it('asks again at eight days about a gap he waved away while it was short', () => {
    const got = gapToAsk({ ...input(), dismissedAll: ['2001-01-06'], askAgain: ['2001-01-06'] });
    expect(got?.start).toBe('2001-01-06');
  });

  it('stays quiet once he has answered it at that length', () => {
    expect(gapToAsk({ ...input(), dismissedAll: ['2001-01-06'], askAgain: [] })).toBeNull();
  });

  it('stays quiet while the gap is still short', () => {
    const short = input({ today: '2001-01-09', sessions: [session({ date: '2001-01-05' })] });
    expect(gapToAsk({ ...short, dismissedAll: ['2001-01-06'], askAgain: ['2001-01-06'] })).toBeNull();
  });
});

describe('F-B9: a measured treadmill correction does not outlive its dial', () => {
  it('drops it when the answer changes the scale', async () => {
    const { parseTreadmillRead } = await import('../lib/training/treadmill');
    const current = { name: 'A Made-Up Treadmill', scale: 'level' as const, maxLevel: 20, maxMph: 12, source: 'me' as const, calibration: { speedRatio: 1.1, measuredMph: 3.3, fromMph: 3, at: '2001-04-01' as const } };
    const raw = { scale: 'mph', confidence: 'high', note: '' };
    const got = parseTreadmillRead(raw, 'A Made-Up Treadmill', null, null, current);
    expect(got?.treadmill.calibration).toBeUndefined();
  });

  it('keeps it when the same dial comes back', async () => {
    const { parseTreadmillRead } = await import('../lib/training/treadmill');
    const current = { name: 'A Made-Up Treadmill', scale: 'level' as const, maxLevel: 20, maxMph: 12, source: 'me' as const, calibration: { speedRatio: 1.1, measuredMph: 3.3, fromMph: 3, at: '2001-04-01' as const } };
    const raw = { scale: 'level', maxLevel: 20, maxMph: 12, confidence: 'high', note: '' };
    const got = parseTreadmillRead(raw, 'A Made-Up Treadmill', null, null, current);
    expect(got?.treadmill.calibration?.speedRatio).toBe(1.1);
  });
});

describe('F-B14: a level dial is limited by its own top level', () => {
  it('keeps a level above the mph cap', async () => {
    const { clampSpeed } = await import('../lib/training/cardio');
    expect(clampSpeed(16, 40)).toBe(16);
    expect(clampSpeed(41, 40)).toBeNull();
  });

  it('still holds mph to the ordinary limit', async () => {
    const { clampSpeed } = await import('../lib/training/cardio');
    expect(clampSpeed(16, null)).toBeNull();
    expect(clampSpeed(6, null)).toBe(6);
  });
});

describe('W-B2: fixing an old log is not training', () => {
  it('writes no time stamp while editing', async () => {
    const { doneStamp } = await import('../views/workout/ExerciseCard');
    expect(doneStamp(undefined, true, 1_700_000_000_000)).toBeUndefined();
    expect(doneStamp({ done: false }, true, 1_700_000_000_000)).toBeUndefined();
  });

  it('still stamps a set ticked during the workout, and never moves an old stamp', async () => {
    const { doneStamp } = await import('../views/workout/ExerciseCard');
    expect(doneStamp(undefined, false, 1_700_000_000_000)).toBe(1_700_000_000_000);
    // An edit to the weight of a set already ticked keeps the moment it was ticked, editing or not.
    expect(doneStamp({ done: true, doneAt: 123 }, false, 1_700_000_000_000)).toBe(123);
    expect(doneStamp({ done: true, doneAt: 123 }, true, 1_700_000_000_000)).toBe(123);
  });
});

describe('W-B11: time away shows what coming back weighs', () => {
  it('gives the first workout back its lighter top set', async () => {
    const a = await freshDb();
    await setUp(a);
    // Made-up training maxes well above the 20 kg bar, so the cut shows instead of flooring on the bar.
    for (const lift of ['squat', 'bench', 'rdl', 'ohp'] as const) {
      await a.tmHistory.add({ lift, tmKg: 100, effectiveCycle: 1, reason: 'adjust', createdAt: 2 });
    }
    // 16 days off with no training: PB-9.1 cuts the load for the first workouts back.
    const p = await previewBreak({ start: '2001-01-09', end: '2001-01-24', activity: 'none', choice: 'shift' }, a, '2001-01-09');
    expect(p!.reentry).not.toBeNull();
    // Heavier than the empty bar, lighter than the training max: the re-entry holds the load down.
    expect(p!.reentryTopKg!).toBeGreaterThan(PROGRAM.bar.barKg);
    expect(p!.reentryTopKg!).toBeLessThan(100);
  });

  it('offers no top set once he is already back, where the re-entry is behind him', async () => {
    const a = await freshDb();
    await setUp(a);
    await a.workoutSessions.put(session({ id: 'back-1', date: '2001-01-26', status: 'done' }));
    const p = await previewBreak({ start: '2001-01-05', end: '2001-01-20', activity: 'none', choice: 'shift' }, a, '2001-01-29');
    expect(p!.back).toBeGreaterThan(0);
    expect(p!.reentryTopKg).toBeNull();
  });
});
