/**
 * Story 37 (D-060): the trace that explains a stuck number. The first group is the one that matters most —
 * a trace that disagrees with the app would be worse than no trace at all, so every verdict is checked
 * against the function the app actually decides with.
 */
import { describe, expect, it } from 'vitest';
import type { ActualSet, CycleRecord, SessionExercise, TmRecord, WorkoutSession } from '../../db/types';
import { buildSession } from '../training/session';
import { createSession } from '../training/sessionLog';
import { cycleOutcomes } from '../training/progress';
import { progressionFor } from '../training/nextCycle';
import { combinedStrengthDate } from '../strength/e1rm';
import { PB_LOADS } from '../playbook/rules';
import { tmIncrement, type Block, type EffortMode, type Week } from '../training/program';
import { traceRecord, traceStrengthDate, traceTm } from './trace';

const TMS = { squat: 130, bench: 85, rdl: 100, ohp: 57.5 };

let n = 0;
/** A done main-lift day with every work set done as ordered unless `edit` says otherwise (as story25.test). */
function doneDay(block: Block, cycle: number, week: Week, day: 1 | 2 | 3 | 4, effort: EffortMode, edit: (a: ActualSet, i: number, last: boolean) => Partial<ActualSet> = () => ({})): WorkoutSession {
  const plan = buildSession({ cycle, week, day, phase: 'gain', tms: TMS, effort });
  const s = createSession(plan, `s${++n}`, `2026-12-${String((n % 28) + 1).padStart(2, '0')}`, 1_000 + n);
  const main = s.exercises.find((e) => e.slot === 'main')!;
  const work = main.prescription.filter((p) => p.kind !== 'warmup').map((p) => p.order);
  main.actual = main.actual.map((a) => {
    const p = main.prescription.find((x) => x.order === a.order)!;
    const i = work.indexOf(a.order);
    const base: ActualSet = { ...a, kg: p.kg, reps: p.repMin, done: true };
    return i < 0 ? base : { ...base, ...edit(base, i, i === work.length - 1) };
  });
  return { ...s, status: 'done', block, finishedAt: 2_000 + n, exercises: [main] };
}

const cycleRec = (index: number, block: Block, effort?: 'phaseIn' | 'full'): CycleRecord => ({
  index,
  block,
  startedAt: Date.UTC(2026, 11, 1),
  phase: 'gain',
  tms: TMS,
  goal: { startWeightKg: 80, startBfPct: 18, endWeightKg: 82, weeklyRatePct: 0.25, bfLinePct: null, source: 'philip', targetPlanId: null },
  ...(effort ? { effort } : {}),
});

const tm = (cycle: number, tmKg = 140): TmRecord[] => [{ lift: 'squat', tmKg, effectiveCycle: cycle, reason: 'cycle', createdAt: 1 }];

/** An accessory done before the main lift, so PB-5.4's "main after other work" applies. */
const afterWork = (s: WorkoutSession): WorkoutSession => ({
  ...s,
  exercises: [
    { slot: 'A1', exerciseId: 'cable-row', swappedFrom: null, note: '', prescription: [{ order: 1, kind: 'accessory', kg: 40, pct: null, repMin: 10, repMax: 12, timed: false, perSide: false, rir: 2, restSec: 90 }], actual: [{ order: 1, kg: 40, reps: 10, done: true, pain: false, copiedFromOrder: false }] } as SessionExercise,
    ...s.exercises,
  ],
});

describe('the trace never disagrees with the app', () => {
  it('every cycle verdict matches cycleOutcomes and every step matches progressionFor', () => {
    const sessions = [1, 2, 3].map((w) => doneDay('B', 2, w as Week, 1, 'full'));
    const cycles = [cycleRec(2, 'B', 'full'), cycleRec(3, 'C', 'full')];
    const rows = traceTm({ sessions, cycles, tmHistory: tm(2), lift: 'squat' });
    for (const row of rows) {
      expect(row.outcome).toBe(cycleOutcomes(sessions, row.cycle).squat);
    }
    const closed = rows.find((r) => r.cycle === 2)!;
    const applied = progressionFor(tm(2), sessions, { index: 2, phase: 'gain' }, 3).rows.find((r) => r.lift === 'squat')!;
    expect(closed.wouldStepToKg).toBe(applied.tmKg);
    expect(closed.reason).toBe(applied.reason);
  });

  it('the strength-date verdict is the app’s own', () => {
    const sessions = [1, 2, 3].map((w) => doneDay('B', 5, w as Week, 1, 'full'));
    const cycles = [cycleRec(5, 'B', 'full')];
    const t = traceStrengthDate(sessions, cycles, cycles[0]!, '2026-12-20');
    expect(t.verdict).toEqual(combinedStrengthDate(sessions, cycles, cycles[0]!, '2026-12-20'));
  });
});

describe('a training max that should step, and one that should not', () => {
  it('three full weeks of Block B step the TM by one banked step, and the trace shows the earnings', () => {
    const sessions = [1, 2, 3].map((w) => doneDay('B', 6, w as Week, 1, 'full'));
    const row = traceTm({ sessions, cycles: [cycleRec(6, 'B', 'full'), cycleRec(7, 'C', 'full')], tmHistory: tm(6), lift: 'squat' }).find((r) => r.cycle === 6)!;
    expect(row.outcome).toBe('hit');
    // Story 37: 2.5 % of 140 earned, capped under the old flat increment, stepping by PB_PROGRESS.minStepKg.
    expect(row.earnedKg).toBe(3.5);
    // Story 38: what one clean cycle earns from here, for the summary above the rows. A hit cycle earns it.
    expect(row.earnsIfHitKg).toBe(row.earnedKg);
    expect(row.wouldStepToKg).toBe(142.5);
    expect(row.bankKg).toBe(1);
    expect(row.share).toBe('full');
    expect(row.wouldStepToKg).toBeLessThan(140 + tmIncrement('squat', 'gain'));
    expect(row.closed).toBe(true);
    expect(row.deciding).toBeGreaterThan(0);
  });

  it('a single rated week holds, and the trace says the rating was short, not the lifting', () => {
    const sessions = [doneDay('B', 8, 1, 1, 'full')];
    const row = traceTm({ sessions, cycles: [cycleRec(8, 'B', 'full'), cycleRec(9, 'C', 'full')], tmHistory: tm(8), lift: 'squat' }).find((r) => r.cycle === 8)!;
    expect(row.outcome).toBe('unrated');
    expect(row.wouldStepToKg).toBe(140);
    expect(row.reason).toBe('unrated');
    expect(row.deciding).toBeLessThan(row.minRated);
  });

  it('an open cycle is marked open, so a TM that has not stepped yet is not read as a hold', () => {
    const sessions = [1, 2, 3].map((w) => doneDay('B', 10, w as Week, 1, 'full'));
    const row = traceTm({ sessions, cycles: [cycleRec(10, 'B', 'full')], tmHistory: tm(10), lift: 'squat' }).find((r) => r.cycle === 10)!;
    expect(row.closed).toBe(false);
    expect(row.appliedKg).toBeNull();
  });

  it('PB-5.4: a short key set after other work is dropped, and a cycle left with none holds without a miss', () => {
    const sessions = [1, 2, 3].map((w) => afterWork(doneDay('C', 11, w as Week, 1, 'full', (_a, _i, last) => (last ? { reps: 1 } : { reps: 1 }))));
    const row = traceTm({ sessions, cycles: [cycleRec(11, 'C', 'full'), cycleRec(12, 'D', 'full')], tmHistory: tm(11), lift: 'squat' }).find((r) => r.cycle === 11)!;
    expect(row.sets.some((s) => s.drop === 'fatiguedShort')).toBe(true);
    expect(row.outcome).not.toBe('miss');
    expect(row.wouldStepToKg).toBe(140);
  });

  it('a recorded step that the rule disagrees with is flagged as a mismatch', () => {
    const sessions = [doneDay('B', 13, 1, 1, 'full')];
    const history: TmRecord[] = [...tm(13), { lift: 'squat', tmKg: 150, effectiveCycle: 14, reason: 'cycle', createdAt: 2 }];
    const row = traceTm({ sessions, cycles: [cycleRec(13, 'B', 'full'), cycleRec(14, 'C', 'full')], tmHistory: history, lift: 'squat' }).find((r) => r.cycle === 13)!;
    expect(row.appliedKg).toBe(150);
    expect(row.mismatch).toBe(true);
  });
});

describe('why the strength date reads as it does', () => {
  it('too few sessions names the gate, with the count it wanted', () => {
    const sessions = [doneDay('B', 18, 1, 1, 'full')];
    const cycles = [cycleRec(18, 'B', 'full')];
    const t = traceStrengthDate(sessions, cycles, cycles[0]!, '2026-12-20');
    const squat = t.lifts.find((l) => l.lift === 'squat')!;
    expect(squat.needed).toBe(PB_LOADS.minSessionsForDate);
    if (t.verdict.kind === 'notEnough') expect(squat.drop === 'tooFewSessions' || squat.drop === 'noLine').toBe(true);
  });

  it('a lift with no logged session at all is reported as missing, not as off pace', () => {
    const cycles = [cycleRec(19, 'B', 'full')];
    const t = traceStrengthDate([], cycles, cycles[0]!, '2026-12-20');
    expect(t.lifts.every((l) => l.points === 0)).toBe(true);
    expect(t.lifts.every((l) => l.drop === 'tooFewSessions' || l.drop === 'noLine')).toBe(true);
  });
});

describe('the panel before the first cycle', () => {
  it('answers with no points rather than hiding the chart section', () => {
    const t = traceRecord({ lift: 'bench', sessions: [], tmHistory: [], program: null, profile: null, today: '2026-12-25' });
    expect(t.points).toEqual([]);
    expect(t.sessions).toBe(0);
    expect(t.evidence).toBe(0);
    // The growth rate comes from his training age, not from a program, so it still reads.
    expect(t.weeklyPct).toBeGreaterThan(0);
  });
});
