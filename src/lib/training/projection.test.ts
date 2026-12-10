import { describe, expect, it } from 'vitest';
import type { CycleRecord, TmRecord, TrainingProgram, WorkoutSession } from '../../db/types';
import { buildSession } from './session';
import { collapse, groupsFromPrescription, projectSessions, type ProjectedSession } from './projection';
import { buildEstimateTable, exportDates, exportFileName, groupText, toCsv, workoutCsvRows, type CsvLabels } from './estimateTable';
import { DAY_LIFT, tmIncrement, workSets, type Day, type Week } from './program';
import { lastSetsFor } from './sessionLog';
import { loadFor } from './plates';

// 2026-11-30 is a Monday. Philip's pick: Mon, Tue, Thu, Fri.
const TODAY = '2026-11-30';
const TMS = { squat: 120, bench: 80, rdl: 110, ohp: 50 };

const program = (over: Partial<TrainingProgram> = {}): TrainingProgram => ({
  id: 'me',
  startedAt: 0,
  bar: { barKg: 20, plateUnit: 'kg', plates: [25, 20, 15, 10, 5, 2.5, 1.25] },
  weightUnit: 'kg',
  unavailableEquipment: [],
  currentCycle: 1,
  createdAt: 0,
  updatedAt: 0,
  ...over,
});

const cycle = (over: Partial<CycleRecord> = {}): CycleRecord => ({
  index: 1,
  block: 'A',
  startedAt: new Date('2026-11-30T08:00:00').getTime(),
  phase: 'maintain',
  tms: TMS,
  goal: { startWeightKg: 80, endWeightKg: 80, weeklyRatePct: 0, bfLinePct: null, source: 'philip', targetPlanId: null } as unknown as CycleRecord['goal'],
  ...over,
});

const tmHistory: TmRecord[] = (Object.entries(TMS) as [keyof typeof TMS, number][]).map(([lift, tmKg], i) => ({
  id: i + 1,
  lift,
  tmKg,
  effectiveCycle: 1,
  reason: 'setup',
  createdAt: 1,
}));

function doneSession(date: string, week: Week, day: Day, cycleIndex = 1): WorkoutSession {
  const plan = buildSession({ cycle: cycleIndex, week, day, phase: 'maintain', tms: TMS });
  return {
    id: `s-${date}`,
    date,
    cycle: cycleIndex,
    block: plan.block,
    week,
    day,
    status: 'done',
    estMinutes: plan.estMinutes,
    startedAt: new Date(`${date}T09:00:00`).getTime(),
    finishedAt: new Date(`${date}T10:00:00`).getTime(),
    exercises: plan.exercises.map((e) => ({
      slot: e.slot,
      exerciseId: e.exerciseId,
      swappedFrom: null,
      note: '',
      prescription: e.prescription,
      actual: e.prescription.map((p) => ({ order: p.order, kg: p.kg ?? 30, reps: p.targetReps ?? p.repMax, done: true, pain: false, copiedFromOrder: true })),
    })),
  };
}

const run = (over: { sessions?: WorkoutSession[]; program?: Partial<TrainingProgram>; cycle?: Partial<CycleRecord>; from?: string; to?: string; today?: string } = {}) =>
  projectSessions({
    today: over.today ?? TODAY,
    from: over.from ?? TODAY,
    to: over.to ?? '2026-12-27',
    program: program(over.program),
    cycles: [cycle(over.cycle)],
    sessions: over.sessions ?? [],
    tmHistory,
  });

describe('Story 18 projection (D-041)', () => {
  it('lays the 16 sessions on training days, then projects the next cycle with the TM step', () => {
    const list = run({ to: '2027-01-31' });
    const c1 = list.filter((s) => s.cycle === 1);
    expect(c1).toHaveLength(16);
    expect(c1[0]).toMatchObject({ date: TODAY, week: 1, day: 1, status: 'planned' });
    expect(c1.filter((s) => s.deload)).toHaveLength(4);
    const c2 = list.filter((s) => s.cycle === 2);
    expect(c2.length).toBeGreaterThan(0);
    expect(c2.every((s) => s.status === 'projected' && s.block === 'B')).toBe(true);
    // Next cycle's squat = TM + the maintain step. Story 25: block B week 1 is 4 × 8; its first cycle on the
    // corrected tables phases in half way from 65 % to 77 % of TM (PB-4.11).
    expect(workSets('B', 1, 'squat', 'phaseIn')[0]!.pct).toBe(0.71);
    const sq = c2.find((s) => s.day === 1 && s.week === 1)!;
    const tm = TMS.squat + tmIncrement('squat', 'maintain');
    const work = sq.exercises[0]!.groups.filter((g) => !g.warmup);
    expect(work).toHaveLength(1);
    expect(work[0]).toMatchObject({ reps: 8, sets: 4 });
    expect(work[0]!.kg).toBe(loadFor(tm * 0.71, program().bar).totalKg);
  });

  it('matches the session screen’s orders for the next session exactly', () => {
    const first = run()[0]!;
    const plan = buildSession({ cycle: 1, week: 1, day: 1, phase: 'maintain', tms: TMS, lastSets: () => null, bar: program().bar, weightUnit: 'kg', restBonusSec: 0, bodyWeightKg: null });
    expect(first.exercises.map((e) => e.groups)).toEqual(plan.exercises.map((e) => groupsFromPrescription(e.prescription)));
  });

  it('marks warm-ups and keeps the AMRAP plus (block A week 1)', () => {
    const main = run()[0]!.exercises[0]!;
    expect(main.groups.filter((g) => g.warmup).length).toBeGreaterThan(0);
    const last = main.groups.at(-1)!;
    expect(last).toMatchObject({ plus: true, warmup: false, sets: 1 });
    const text = main.groups.map((g) => groupText(g, 'plain', 'kg'));
    expect(text.slice(0, 3).every((x) => x.endsWith('*'))).toBe(true);
    expect(text.at(-1)).toMatch(/^\d+(\.\d)?×5\+$/);
  });

  it('logged sessions show what he lifted; running ones keep their frozen orders', () => {
    const done = doneSession(TODAY, 1, 1);
    done.exercises[0]!.actual[3]!.kg = 77.5;
    done.exercises[0]!.actual[3]!.reps = 6;
    const list = run({ sessions: [done], today: '2026-12-01' , from: TODAY });
    const mon = list.find((s) => s.date === TODAY)!;
    expect(mon.status).toBe('done');
    expect(mon.exercises[0]!.groups.some((g) => g.kg === 77.5 && g.reps === 6)).toBe(true);
    // The next planned one is week 1 day 2 on Tuesday.
    const tue = list.find((s) => s.date === '2026-12-01')!;
    expect(tue).toMatchObject({ week: 1, day: 2, status: 'planned' });
  });

  it('accessories progress as if each order is hit: reps first, then a weight step', () => {
    const list = run({ to: '2027-01-31' });
    const a1 = (s: ProjectedSession) => s.exercises.find((e) => e.slot === 'A1')!;
    const day1 = list.filter((s) => s.day === 1 && !s.deload && s.cycle === 1);
    const tops = day1.map((s) => a1(s).groups[0]!);
    // Never lighter, and something moves between week 1 and week 3.
    for (let i = 1; i < tops.length; i++) expect((tops[i]!.kg ?? 0) >= (tops[i - 1]!.kg ?? 0)).toBe(true);
    expect(tops.some((g, i) => i > 0 && (g.reps !== tops[i - 1]!.reps || g.kg !== tops[i - 1]!.kg))).toBe(true);
  });

  it('uses real history for the first session, simulated after that', () => {
    const done = doneSession('2026-11-27', 1, 1);
    const id = done.exercises.find((e) => e.slot === 'A1')!.exerciseId;
    const real = lastSetsFor([done], id as never);
    expect(real).not.toBeNull();
    const list = run({ sessions: [done] });
    const next = list.find((s) => s.status !== 'done' && s.exercises.some((e) => e.exerciseId === id))!;
    const plan = buildSession({ cycle: 1, week: next.week, day: next.day, phase: 'maintain', tms: TMS, lastSets: (x) => lastSetsFor([done], x), bar: program().bar, weightUnit: 'kg', restBonusSec: 0, bodyWeightKg: null });
    expect(next.exercises.find((e) => e.exerciseId === id)!.groups).toEqual(groupsFromPrescription(plan.exercises.find((e) => e.exerciseId === id)!.prescription));
  });

  it('is read-only: inputs are not changed', () => {
    const sessions = [doneSession('2026-11-27', 1, 1)];
    const before = JSON.stringify({ sessions, tmHistory });
    run({ sessions, to: '2027-01-31' });
    expect(JSON.stringify({ sessions, tmHistory })).toBe(before);
  });

  it('a missing TM leaves the day without numbers', () => {
    const list = projectSessions({ today: TODAY, from: TODAY, to: '2026-12-06', program: program(), cycles: [cycle()], sessions: [], tmHistory: tmHistory.filter((r) => r.lift !== 'ohp') });
    expect(list.every((s) => s.needsTm && s.exercises.length === 0)).toBe(true);
  });

  it('follows a lift-day rotation', () => {
    const list = run({ program: { dayRotation: [2, 1, 3, 4] }, to: '2026-12-06' });
    expect(list.map((s) => DAY_LIFT[s.day])).toEqual(['bench', 'squat', 'rdl', 'ohp']);
  });
});

describe('Story 18 set groups', () => {
  it('collapses identical consecutive sets only', () => {
    const g = (kg: number, reps: number) => ({ kind: 'main' as const, kg, reps, plus: false, warmup: false, timed: false });
    expect(collapse([g(100, 5), g(100, 5), g(100, 5), g(90, 5), g(100, 5)]).map((x) => [x.kg, x.sets])).toEqual([
      [100, 3],
      [90, 1],
      [100, 1],
    ]);
  });

  it('writes dumbbells per hand, bodyweight, assist, timed and lb', () => {
    const base = { kind: 'accessory' as const, plus: false, warmup: false, timed: false };
    expect(groupText({ ...base, kg: 22, reps: 10, sets: 3 }, 'pair', 'kg')).toBe('2×22×10×3');
    expect(groupText({ ...base, kg: null, reps: 8, sets: 3 }, 'bodyweight', 'kg')).toBe('BW×8×3');
    expect(groupText({ ...base, kg: 5, reps: 8, sets: 3 }, 'bodyweight', 'kg')).toBe('BW+5×8×3');
    expect(groupText({ ...base, kg: 20, reps: 8, sets: 2 }, 'assist', 'kg')).toBe('assist 20×8×2');
    expect(groupText({ ...base, kg: null, reps: 45, sets: 3, timed: true }, 'plain', 'kg')).toBe('?×45s×3');
    expect(groupText({ ...base, kg: 102.0583, reps: 5, sets: 1 }, 'plain', 'lb')).toBe('225×5');
    expect(groupText({ ...base, kg: 62.5, reps: 5, sets: 1, kind: 'warmup', warmup: true }, 'plain', 'kg')).toBe('62.5×5*');
  });
});

describe('Story 18 estimate table', () => {
  it('has four calendar weeks, the deload week reads deload, main lifts first', () => {
    const table = buildEstimateTable(run(), TODAY, program());
    expect(table.weeks.map((w) => w.from)).toEqual(['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21']);
    expect(table.weeks[3]!.deload).toBe(true);
    for (const r of table.rows) expect(r.cells[3]).toEqual({ kind: 'deload' });
    const firstAcc = table.rows.findIndex((r) => !r.main);
    expect(table.rows.slice(0, firstAcc).every((r) => r.main)).toBe(true);
    expect(table.rows.slice(firstAcc).every((r) => !r.main)).toBe(true);
    const squat = table.rows[0]!;
    expect(squat.cells[0]).toMatchObject({ kind: 'sets' });
  });

  it('flags projected weeks and mixed units', () => {
    const p = { bar: { barKg: 20, plateUnit: 'lb' as const, plates: [45] }, trainingDays: [1, 2, 4, 5, 6] as TrainingProgram['trainingDays'] };
    const table = buildEstimateTable(run({ program: p }), TODAY, program(p));
    expect(table.weeks.some((w) => w.projected)).toBe(true);
    expect(table.mixedUnits).toBe(true);
  });
});

const LABELS: CsvLabels = {
  header: ['Date', 'Weekday', 'Week', 'Day lift', 'Exercise', 'Set group', 'Weight', 'Unit', 'Reps', 'Sets', 'Status'],
  weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  kind: { warmup: 'Warm-up', main: 'Work', amrap: 'AMRAP', top: 'Top', backoff: 'Back-off', accessory: 'Accessory' },
  status: { done: 'done', planned: 'planned', deload: 'deload', projected: 'projected', skipped: 'skipped' },
  unitHand: '{unit} per hand',
  unitAdded: '{unit} added',
  unitAssist: '{unit} assist',
  bodyweight: 'bodyweight',
  seconds: '{n} s',
};
const names = { exercise: (id: string) => (id === 'x' ? 'Row, "heavy"' : id), dayLift: (d: number, l: string) => `Day ${d} · ${l}` };

describe('Story 18 CSV', () => {
  it('BOM, CRLF and RFC 4180 quoting', () => {
    const csv = toCsv([
      ['a', 'b,c', 'say "hi"'],
      ['line\nbreak', 1, ''],
    ]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toBe('﻿a,"b,c","say ""hi"""\r\n"line\nbreak",1,\r\n');
  });

  it('ranges: today, full week, today onward, 4 weeks', () => {
    const wed = '2026-12-02';
    expect(exportDates('today', wed)).toEqual({ from: wed, to: wed });
    expect(exportDates('weekFull', wed)).toEqual({ from: '2026-11-30', to: '2026-12-06' });
    expect(exportDates('weekRest', wed)).toEqual({ from: wed, to: '2026-12-06' });
    expect(exportDates('4w', wed)).toEqual({ from: wed, to: '2026-12-27' });
    expect(exportFileName('weekRest', wed)).toBe('philip-workout-2026-12-02-week.csv');
    expect(exportFileName('4w', wed)).toBe('philip-workout-2026-12-02-4w.csv');
  });

  it('full week includes done days with actuals; today onward leaves them out', () => {
    const wed = '2026-12-02';
    const sessions = [doneSession('2026-11-30', 1, 1), doneSession('2026-12-01', 1, 2)];
    const full = exportDates('weekFull', wed);
    const rest = exportDates('weekRest', wed);
    const a = run({ sessions, today: wed, ...full });
    const b = run({ sessions, today: wed, ...rest });
    const rowsA = workoutCsvRows(a, wed, program(), LABELS, names);
    const rowsB = workoutCsvRows(b, wed, program(), LABELS, names);
    expect(rowsA[0]).toEqual([...LABELS.header]);
    expect(rowsA.some((r) => r[10] === 'done' && r[0] === '2026-11-30')).toBe(true);
    expect(rowsA.some((r) => r[10] === 'planned')).toBe(true);
    expect(rowsB.some((r) => r[10] === 'done')).toBe(false);
    expect(rowsB.slice(1).every((r) => (r[0] ?? '') >= wed)).toBe(true);
    expect(rowsA.every((r) => r.length === 11)).toBe(true);
    expect(rowsA.slice(1).every((r) => r[2] === 'W1')).toBe(true);
  });

  it('deload and projected statuses, warm-up set group', () => {
    const list = run({ to: '2027-01-31' });
    const rows = workoutCsvRows(list, TODAY, program(), LABELS, names);
    expect(rows.some((r) => r[10] === 'deload')).toBe(true);
    expect(rows.some((r) => r[10] === 'projected')).toBe(true);
    expect(rows.some((r) => r[5] === 'Warm-up')).toBe(true);
    expect(rows.some((r) => r[5] === 'AMRAP' && /\+$/.test(r[8] ?? ''))).toBe(true);
  });
});
