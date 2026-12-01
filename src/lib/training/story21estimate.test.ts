/** Story 21 (D-044): skipped days read n/a; the Est. 1RM view of Progress estimation; skipped in the CSV. */
import { describe, expect, it } from 'vitest';
import type { CycleRecord, TmRecord, TrainingProgram, WorkoutSession } from '../../db/types';
import { buildSession } from './session';
import { orderedE1rm, projectSessions } from './projection';
import { buildEstimateTable, workoutCsvRows, type CsvLabels } from './estimateTable';
import type { Day, Week } from './program';

const TODAY = '2026-11-30'; // Monday
const TMS = { squat: 120, bench: 80, rdl: 110, ohp: 50 };
const program: TrainingProgram = {
  id: 'me', startedAt: 0, bar: { barKg: 20, plateUnit: 'kg', plates: [25, 20, 15, 10, 5, 2.5, 1.25] }, weightUnit: 'kg',
  unavailableEquipment: [], currentCycle: 1, createdAt: 0, updatedAt: 0,
} as TrainingProgram;
const cycle = {
  index: 1, block: 'A', startedAt: new Date('2026-11-30T08:00:00').getTime(), phase: 'maintain', tms: TMS,
  goal: { startWeightKg: 80, endWeightKg: 80, weeklyRatePct: 0, bfLinePct: null, source: 'philip', targetPlanId: null },
} as unknown as CycleRecord;
const tmHistory = (Object.entries(TMS) as [keyof typeof TMS, number][]).map(([lift, tmKg], i) => ({ id: i + 1, lift, tmKg, effectiveCycle: 1, reason: 'setup', createdAt: 1 })) as TmRecord[];

const session = (date: string, week: Week, day: Day, status: WorkoutSession['status'], extra: Partial<WorkoutSession> = {}): WorkoutSession => {
  const plan = buildSession({ cycle: 1, week, day, phase: 'maintain', tms: TMS });
  return {
    id: `s-${date}`, date, cycle: 1, block: plan.block, week, day, status, estMinutes: plan.estMinutes,
    startedAt: new Date(`${date}T09:00:00`).getTime(), finishedAt: new Date(`${date}T10:00:00`).getTime(),
    exercises: status === 'skipped' ? [] : plan.exercises.map((e) => ({
      slot: e.slot, exerciseId: e.exerciseId, swappedFrom: null, note: '', prescription: e.prescription,
      actual: e.prescription.map((p) => ({ order: p.order, kg: p.kg ?? 30, reps: p.targetReps ?? p.repMax, done: true, pain: false, copiedFromOrder: true })),
    })),
    ...extra,
  };
};
const run = (sessions: WorkoutSession[]) => projectSessions({ today: TODAY, from: TODAY, to: '2026-12-27', program, cycles: [cycle], sessions, tmHistory });

describe('Story 21: skipped days', () => {
  it('a skipped day shows n/a in its lift row and nothing is planned twice', () => {
    const sessions = [session('2026-11-30', 1, 1, 'done'), session('2026-12-01', 1, 2, 'skipped')];
    const list = run(sessions);
    expect(list.filter((s) => s.week === 1 && s.day === 2 && s.cycle === 1)).toHaveLength(1);
    const table = buildEstimateTable(list, TODAY, program);
    const benchRow = table.rows.find((r) => r.lift === 'bench')!;
    expect(benchRow.cells[0]).toEqual({ kind: 'skipped' });
  });
  it('a deload skipped by PB-9.2 is not a missed day', () => {
    const list = run([session('2026-11-30', 4, 1, 'skipped', { skipReason: 'deload' })]);
    expect(list.some((s) => s.status === 'skipped')).toBe(false);
  });
  it('the CSV says skipped, without numbers', () => {
    const labels = { header: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k'], weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      kind: { warmup: 'W', main: 'M', amrap: 'A', top: 'T', backoff: 'B', accessory: 'X' },
      status: { done: 'done', planned: 'planned', deload: 'deload', projected: 'projected', skipped: 'skipped' },
      unitHand: '{unit}/hand', unitAdded: '+{unit}', unitAssist: '{unit} assist', bodyweight: 'BW', seconds: '{n} s' } as CsvLabels;
    const rows = workoutCsvRows(run([session('2026-12-01', 1, 2, 'skipped')]), TODAY, program, labels, { exercise: (id) => id, dayLift: (d) => `D${d}` });
    const skipped = rows.filter((r) => r[10] === 'skipped');
    expect(skipped).toHaveLength(1);
    expect(skipped[0]!.slice(5, 10)).toEqual(['', '', '', '', '']);
  });
});

describe('Story 21: Est. 1RM view', () => {
  it('one number per cell; Big 4 future weeks follow the planned line; done weeks use his sets', () => {
    const list = run([session('2026-11-30', 1, 1, 'done')]);
    const planned = (lift: string, date: string) => (lift === 'bench' ? 100 + Number(date.slice(8)) / 100 : null);
    const t = buildEstimateTable(list, TODAY, program, 'e1rm', { plannedFor: planned as never });
    const bench = t.rows.find((r) => r.lift === 'bench')!;
    const c = bench.cells[0]!;
    expect(c.kind).toBe('e1rm');
    if (c.kind === 'e1rm') expect(c.kg).toBeGreaterThanOrEqual(100);
    const squat = t.rows.find((r) => r.lift === 'squat')!.cells[0]!;
    expect(squat.kind === 'e1rm' && squat.done).toBe(true);
    expect(squat.kind === 'e1rm' && squat.kg).toBeGreaterThan(0);
    // Week 2 shows the change from week 1.
    const w2 = bench.cells[1]!;
    expect(w2.kind === 'e1rm' && w2.delta).not.toBeNull();
  });
  it('an order\'s e1RM: best qualifying work set as ordered, warm-ups out', () => {
    expect(orderedE1rm([
      { order: 1, kind: 'warmup', kg: 60, repMin: 5, repMax: 5, targetReps: 5, rir: 0, timed: false },
      { order: 2, kind: 'amrap', kg: 80, repMin: 5, repMax: 5, targetReps: 5, rir: 0, timed: false },
    ] as never)).toBeCloseTo(93.3, 1);
  });
});

describe('Story 21: custom export dates', async () => {
  const { customDates, customFileName } = await import('./estimateTable');
  it('swaps From after To, stops at the first logged workout and 8 weeks ahead', () => {
    expect(customDates('2026-12-10', '2026-11-20', TODAY, '2026-11-02')).toEqual({ from: '2026-11-20', to: '2026-12-10' });
    expect(customDates('2026-10-01', '2026-11-10', TODAY, '2026-11-02')).toEqual({ from: '2026-11-02', to: '2026-11-10' });
    expect(customDates('2026-12-01', '2027-03-01', TODAY, null)).toEqual({ from: '2026-12-01', to: '2027-01-25' });
    expect(customFileName('2026-11-02', '2026-12-01')).toBe('philip-workout-2026-11-02_to_2026-12-01.csv');
  });
  it('past weeks export what he lifted, numbered from the range start', () => {
    const list = projectSessions({ today: TODAY, from: '2026-11-23', to: '2026-12-06', program, cycles: [cycle], sessions: [session('2026-11-24', 1, 1, 'done')], tmHistory });
    expect(list[0]!.status).toBe('done');
  });
});
