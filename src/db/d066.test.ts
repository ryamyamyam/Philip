/**
 * D-066 (0.42.3): a TM row written by the day review, a coach proposal or a log-delete undo keeps the lift's
 * bank (Story 38). Before, those rows carried no `bankKg`, and `bankFor` reads the newest row, so the bank
 * a cycle had earned toward its next step was emptied by an unrelated change.
 */
import { describe, expect, it } from 'vitest';
import { allTmHistory, applyReview, deleteWorkoutSession, saveWorkoutSession, setUpTraining, startCycle } from './repo';
import { buildSession } from '../lib/training/session';
import { bankFor } from '../lib/training/nextCycle';
import { tmsForCycle } from '../lib/training/progress';
import { freshDb } from '../test/helpers';
import type { CycleRecord, WorkoutSession } from './types';

const TMS = { squat: 140, bench: 92.5, rdl: 104, ohp: 52 };

const cycleRecord: CycleRecord = {
  index: 1,
  block: 'A',
  startedAt: 1,
  phase: 'gain',
  tms: TMS,
  goal: { startWeightKg: 78.7, startBfPct: 16, endWeightKg: 80, weeklyRatePct: 0.15, bfLinePct: 14, source: 'user', targetPlanId: null },
};

function session(id: string): WorkoutSession {
  const plan = buildSession({ cycle: 1, week: 1, day: 2, phase: 'gain', tms: TMS });
  return {
    id, date: '2027-01-04', cycle: 1, block: plan.block, week: 1, day: 2, status: 'done', estMinutes: plan.estMinutes, startedAt: 10, finishedAt: 20,
    exercises: plan.exercises.map((e) => ({
      slot: e.slot, exerciseId: e.exerciseId, swappedFrom: null, note: '', prescription: e.prescription,
      actual: e.prescription.map((p) => ({ order: p.order, kg: null, reps: null, done: false, pain: false, copiedFromOrder: false })),
    })),
  };
}

async function setup() {
  const db = await freshDb();
  await setUpTraining({ bar: { barKg: 20, plateUnit: 'kg', plates: [25, 20, 15, 10, 5, 2.5, 1.25] }, weightUnit: 'kg', tms: TMS }, db);
  await startCycle(cycleRecord, db);
  // The bench has 2.3 kg banked toward its next step, as the owner's would after cycle 2 under D-066.
  await db.tmHistory.add({ lift: 'bench', tmKg: 92.5, effectiveCycle: 1, reason: 'cycle', createdAt: Date.now(), bankKg: 2.3 });
  return db;
}

describe('D-066: every TM row keeps the bank', () => {
  it('a raise from the day review moves the TM and keeps the bank', async () => {
    const db = await setup();
    await saveWorkoutSession(session('s1'), db);
    const applied = await applyReview('s1', [{ kind: 'tm', lift: 'bench', factor: 97 / 92.5 }], db);
    expect(applied.tm).toEqual([{ lift: 'bench', fromKg: 92.5, toKg: 97 }]);
    const history = await allTmHistory(db);
    expect(tmsForCycle(history, 1).bench).toBe(97);
    expect(bankFor(history, 'bench', 1)).toBe(2.3);
  });

  it('deleting the reviewed log undoes the raise and still keeps the bank', async () => {
    const db = await setup();
    await saveWorkoutSession(session('s1'), db);
    await applyReview('s1', [{ kind: 'tm', lift: 'bench', factor: 97 / 92.5 }], db);
    await deleteWorkoutSession('s1', db);
    const history = await allTmHistory(db);
    expect(tmsForCycle(history, 1).bench).toBe(92.5);
    expect(bankFor(history, 'bench', 1)).toBe(2.3);
  });
});
