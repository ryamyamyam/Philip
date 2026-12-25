/**
 * Story 20 (D-043): telling Philip about a gap after the fact, PB-9.2 (does the deload still make sense
 * after a break?) and PB-4.9 (Focus). Owner's real case: off 11/17–11/26, back for 4 workouts, told on 12/1
 * with the deload next.
 */
import { describe, expect, it } from 'vitest';
import { freshDb } from '../test/helpers';
import { saveWorkoutSession, setTrainingDays, setUpTraining, startCycle } from './repo';
import { logBreak, previewBreak, dismissGap } from './breakRepo';
import { answerDeload, canUndoSkip, undoDeloadSkip } from './deloadRepo';
import { saveFocus } from './focusRepo';
import { createBackup, parseBackup, restoreBackup } from '../lib/backup';
import { buildSession } from '../lib/training/session';
import { createSession } from '../lib/training/sessionLog';
import { gapToAsk, pastGaps } from '../lib/training/breaks';
import { breakCountsAsDeload, deloadQuestion } from '../lib/training/deload';
import { progressionFor } from '../lib/training/nextCycle';
import { nextSessionRef, workoutCardState } from '../lib/training/progress';
import { projectSessions } from '../lib/training/projection';
import { carbDayTarget } from '../lib/goal/gymDays';
import { PB_BREAK } from '../lib/playbook/rules';
import type { LiftId } from '../lib/training/program';
import type { TargetPlan, WorkoutSession } from './types';

const TMS = { squat: 135, bench: 90, rdl: 103.5, ohp: 45 };
const DAYS = [1, 2, 4, 5] as const; // Mon Tue Thu Fri
const TODAY = '2026-12-01';
const GAP = { start: '2026-11-17', end: '2026-11-26' };

/** A done session; every set logged as ordered. `short` lifts miss their + set by 2 reps. */
function done(date: string, week: 1 | 2 | 3 | 4, day: 1 | 2 | 3 | 4, short: readonly LiftId[] = []): WorkoutSession {
  const s = createSession(buildSession({ cycle: 1, week, day, phase: 'gain', tms: TMS, weightUnit: 'kg' }), `s-${date}`, date, 1);
  const lift = (['squat', 'bench', 'rdl', 'ohp'] as const)[day - 1]!;
  return {
    ...s,
    status: 'done',
    finishedAt: 2,
    exercises: s.exercises.map((e) => ({
      ...e,
      actual: e.prescription.map((p, i) => ({ ...(e.actual[i] ?? { order: p.order, pain: false, copiedFromOrder: false }), order: p.order, kg: p.kg, reps: e.slot === 'main' && p.kind === 'amrap' && short.includes(lift) ? Math.max(0, p.repMin - 2) : p.repMin, done: true, pain: false })),
    })),
  };
}

// Weeks 1–2, week 3 day 1 on the 16th; gone 17th–26th; week 3 days 2–4 and … back from the 27th.
const LOG = [
  done('2026-11-02', 1, 1), done('2026-11-03', 1, 2), done('2026-11-05', 1, 3), done('2026-11-06', 1, 4),
  done('2026-11-09', 2, 1), done('2026-11-10', 2, 2), done('2026-11-12', 2, 3), done('2026-11-16', 2, 4),
  done('2026-11-27', 3, 1), done('2026-11-28', 3, 2, ['bench']), done('2026-11-29', 3, 3), done('2026-11-30', 3, 4, ['ohp']),
];

async function withCycle(log: readonly WorkoutSession[] = LOG) {
  const db = await freshDb();
  await setUpTraining({ bar: { barKg: 20, plateUnit: 'kg', plates: [25, 20, 15, 10, 5, 2.5, 1.25] }, weightUnit: 'kg', tms: TMS }, db);
  await setTrainingDays([...DAYS], db);
  await startCycle({ index: 1, block: 'A', startedAt: new Date('2026-11-02T08:00:00').getTime(), phase: 'gain', tms: TMS, goal: { startWeightKg: 73, startBfPct: 15, endWeightKg: 74, weeklyRatePct: 0.3, bfLinePct: 16, source: 'philip', targetPlanId: null, deadline: '2026-12-06' } }, db);
  for (const s of log) await saveWorkoutSession(s, db);
  return db;
}

const gapInput = (sessions: readonly WorkoutSession[], extra: object = {}) => ({ today: TODAY, sessions, cycleStart: '2026-11-02', trainingDays: DAYS, breaks: [], ...extra });

describe('Story 20 §2: Philip asks about past gaps by himself', () => {
  it('finds the owner’s gap; today’s check sees nothing right before today', () => {
    // Story 27 (PB-9.1 at 2 days): the 3-day gap with a missed training day before it counts too.
    expect(pastGaps(gapInput(LOG))).toEqual([GAP, { start: '2026-11-13', end: '2026-11-15' }]);
    expect(gapToAsk(gapInput(LOG))).toBeNull();
  });
  it('asks once per gap, and never for gaps a break touches or short ones', () => {
    expect(pastGaps(gapInput(LOG, { dismissed: [GAP.start, '2026-11-13'] }))).toEqual([]);
    expect(pastGaps(gapInput(LOG, { dismissed: ['2026-11-13'], breaks: [{ start: '2026-11-20', end: '2026-11-22' }] }))).toEqual([]);
    expect(pastGaps(gapInput(LOG.filter((s) => s.date !== '2026-11-16')))).toEqual([{ start: '2026-11-13', end: '2026-11-26' }]);
  });
  it('"No" is remembered for every gap (breakAskDismissedAll)', async () => {
    const db = await withCycle();
    await dismissGap(GAP.start, db);
    await dismissGap('2026-11-07', db);
    expect((await db.cycles.get(1))?.breakAskDismissedAll).toEqual(['2026-11-07', GAP.start]);
  });
});

describe('Story 20 §2: already back', () => {
  it('the preview says 4 workouts since, no lighter week, shift only; the goal date moves by the days away', async () => {
    const db = await withCycle();
    const p = await previewBreak({ ...GAP, activity: 'none', choice: 'keep' }, db, TODAY);
    expect(p).toMatchObject({ back: 4, reentry: null, tmPct: null, days: 10, deadlineFrom: '2026-12-06', deadlineTo: '2026-12-16', skipCount: expect.any(Number) });
  });
  it('confirming never skips upcoming sessions (Keep my dates is ignored) and changes no TM', async () => {
    const db = await withCycle();
    const before = await db.workoutSessions.count();
    const tmBefore = await db.tmHistory.count();
    const rec = await logBreak({ ...GAP, activity: 'none', choice: 'keep' }, db, TODAY);
    expect(rec).toMatchObject({ choice: 'shift', reentry: null, confessed: { back: 4 } });
    expect(await db.workoutSessions.count()).toBe(before);
    expect(await db.tmHistory.count()).toBe(tmBefore);
    expect((await db.cycles.get(1))?.goal.deadline).toBe('2026-12-16');
  });
  it('food: confessed days keep their targets (breaks never feed the gym-day context)', async () => {
    const db = await withCycle();
    const plan = { id: 1, effectiveFrom: '2026-11-01', calories: 2600, proteinG: 160, fatG: 70, carbsG: 330, method: 'calculated', inputsSnapshot: { carbDays: true }, weekdayOverrides: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, [1, 2, 4, 5].includes(d) ? { calories: 2800, proteinG: 160, fatG: 70, carbsG: 380 } : { calories: 2333, proteinG: 160, fatG: 70, carbsG: 263 }])), createdAt: 1 } as unknown as TargetPlan;
    const sessions = await db.workoutSessions.toArray();
    const ctx = { today: TODAY, trainingDays: [...DAYS], sessions };
    const target = carbDayTarget(plan, '2026-11-30', ctx);
    await logBreak({ ...GAP, activity: 'none', choice: 'shift' }, db, TODAY);
    expect(carbDayTarget(plan, '2026-11-30', { ...ctx, sessions: await db.workoutSessions.toArray() })).toEqual(target);
    expect(carbDayTarget(plan, '2026-11-18', { ...ctx, sessions: await db.workoutSessions.toArray() })).toBeNull(); // past weeks: as stored
  });
});

describe('PB-9.2: does the deload still make sense after a break?', () => {
  it(`counts a ${PB_BREAK.deloadSkip.minDays}+ day break as the deload when it comes within ${PB_BREAK.deloadSkip.withinWeeks} weeks of coming back`, () => {
    expect(breakCountsAsDeload(GAP, '2026-12-01')).toBe(true);
    expect(breakCountsAsDeload(GAP, '2026-12-18')).toBe(true); // 21 days after the 27th
    expect(breakCountsAsDeload(GAP, '2026-12-19')).toBe(false);
    expect(breakCountsAsDeload({ start: '2026-11-17', end: '2026-11-20' }, '2026-12-01')).toBe(false); // 4 days
  });
  it('asks before the deload, with only the lifts whose + sets hit since coming back stepping up', async () => {
    const db = await withCycle();
    await logBreak({ ...GAP, activity: 'none', choice: 'shift' }, db, TODAY);
    const program = (await db.trainingProgram.get('me'))!;
    const cycle = (await db.cycles.get(1))!;
    const sessions = await db.workoutSessions.toArray();
    expect(nextSessionRef(sessions, 1, program)).toEqual({ week: 4, day: 1 });
    expect(deloadQuestion({ today: TODAY, cycle, sessions, program })).toEqual({ since: GAP.end, days: 10, deloadDate: TODAY, stepLifts: ['squat', 'rdl'] });
    // No break → no question.
    expect(deloadQuestion({ today: TODAY, cycle: { ...cycle, breaks: [] }, sessions, program })).toBeNull();
  });
  it('Skip ends the cycle (deload closed, not shown as missed), the next cycle steps only the hit lifts, appended; Undo puts the deload back', async () => {
    const db = await withCycle();
    await logBreak({ ...GAP, activity: 'none', choice: 'shift' }, db, TODAY);
    const call = await answerDeload('skip', db, TODAY, 1_000);
    expect(call).toMatchObject({ choice: 'skip', stepLifts: ['squat', 'rdl'] });
    const sessions = await db.workoutSessions.toArray();
    expect(sessions.filter((s) => s.skipReason === 'deload')).toHaveLength(4);
    const program = (await db.trainingProgram.get('me'))!;
    expect(workoutCardState(program, sessions, TODAY).kind).toBe('cycleDone');
    const cycle = (await db.cycles.get(1))!;
    expect(canUndoSkip(cycle, 1, 2_000)).toBe(true);
    const tmHistory = await db.tmHistory.toArray();
    const { rows } = progressionFor(tmHistory, sessions, cycle, 2);
    // Story 37: a hit lift steps by one 2.5 kg step, not the flat increment.
    expect(Object.fromEntries(rows.map((r) => [r.lift, r.tmKg]))).toEqual({ squat: 137.5, bench: 90, rdl: 106, ohp: 45 });
    // Projection: the next cycle starts from the same numbers.
    const proj = projectSessions({ today: TODAY, from: TODAY, to: '2026-12-31', program, cycles: [cycle], sessions, tmHistory });
    const benchDay = proj.find((p) => p.cycle === 2 && p.lift === 'bench');
    const squatDay = proj.find((p) => p.cycle === 2 && p.lift === 'squat');
    const topKg = (p: typeof benchDay) => Math.max(...(p?.exercises.find((e) => e.slot === 'main')?.groups.map((g) => g.kg ?? 0) ?? [0]));
    expect(topKg(benchDay)).toBe(topKg(projectSessions({ today: TODAY, from: TODAY, to: '2026-12-31', program, cycles: [{ ...cycle, deloadCall: { ...call!, stepLifts: ['squat', 'rdl'] } }], sessions, tmHistory }).find((p) => p.cycle === 2 && p.lift === 'bench')));
    const allStep = projectSessions({ today: TODAY, from: TODAY, to: '2026-12-31', program, cycles: [{ ...cycle, deloadCall: { ...call!, stepLifts: ['squat', 'bench', 'rdl', 'ohp'] } }], sessions, tmHistory });
    // Story 25: Block B week 1 phases in at 0.71 TM, where 2.5 kg plate rounding puts TM 90 and 92.5 on the
    // same 65 kg bar, so compare every bench day of cycle 2: stepping bench must make the cycle heavier.
    const benchLoad = (ps: typeof proj) => ps.filter((p) => p.cycle === 2 && p.lift === 'bench').reduce((sum, p) => sum + topKg(p), 0);
    expect(benchLoad(allStep)).toBeGreaterThan(benchLoad(proj));
    expect(topKg(squatDay)).toBe(topKg(allStep.find((p) => p.cycle === 2 && p.lift === 'squat')));

    expect(await undoDeloadSkip(1, db, 2_000)).toBe(true);
    expect((await db.workoutSessions.toArray()).some((s) => s.skipReason === 'deload')).toBe(false);
    expect((await db.cycles.get(1))?.deloadCall).toBeUndefined();
  });
  it('Undo is gone after 24 h; Keep only records the answer', async () => {
    const db = await withCycle();
    await logBreak({ ...GAP, activity: 'none', choice: 'shift' }, db, TODAY);
    await answerDeload('skip', db, TODAY, 1_000);
    expect(await undoDeloadSkip(1, db, 1_000 + 24 * 3600 * 1000 + 1)).toBe(false);
    const db2 = await withCycle();
    await logBreak({ ...GAP, activity: 'none', choice: 'shift' }, db2, TODAY);
    const n = await db2.workoutSessions.count();
    expect(await answerDeload('keep', db2, TODAY, 1)).toMatchObject({ choice: 'keep', stepLifts: [], skippedIds: [] });
    expect(await db2.workoutSessions.count()).toBe(n);
    const cycle = (await db2.cycles.get(1))!;
    expect(deloadQuestion({ today: TODAY, cycle, sessions: await db2.workoutSessions.toArray(), program: (await db2.trainingProgram.get('me'))! })).toBeNull();
  });
});

describe('Story 20: backups keep the new optional fields (schemaVersion 1)', () => {
  it('round-trips confessed, breakAskDismissedAll, deloadCall, skipReason and focus', async () => {
    const db = await withCycle();
    await logBreak({ ...GAP, activity: 'none', choice: 'shift' }, db, TODAY);
    await dismissGap('2026-11-07', db);
    await answerDeload('skip', db, TODAY, 5);
    const { planFocus, settingFor } = await import('../lib/training/focus');
    const setting = settingFor(planFocus({ upperChest: 'more', core: 'more', quads: 'maintain', hamsGlutes: 'maintain', calves: 'maintain' }, { phase: 'gain' }), { cycle: 2, week: 1 }, 9);
    await saveFocus(setting, db);
    const backup = await createBackup(db);
    expect(backup.schemaVersion).toBe(1);
    const parsed = parseBackup(JSON.stringify(backup));
    const db2 = await freshDb();
    await restoreBackup(db2, parsed.file, 'replace');
    const c = (await db2.cycles.get(1))!;
    expect(c.breaks?.[0]?.confessed).toEqual({ back: 4 });
    expect(c.breakAskDismissedAll).toEqual(['2026-11-07']);
    expect(c.deloadCall).toMatchObject({ choice: 'skip', since: GAP.end, stepLifts: ['squat', 'rdl'] });
    expect((await db2.workoutSessions.toArray()).filter((s) => s.skipReason === 'deload')).toHaveLength(4);
    expect((await db2.trainingProgram.get('me'))?.focus).toEqual(setting);
  });
});
