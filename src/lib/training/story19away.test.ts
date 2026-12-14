/** Story 19 (D-042, PB-9.1): time away. Pure parts. */
import { describe, expect, it } from 'vitest';
import type { CycleRecord, WorkoutSession } from '../../db/types';
import { goalEvent } from '../goal/goalCheck';
import { PB_BREAK } from '../playbook/rules';
import { activeReentry, applyReentry, breakDays, gapToAsk, inBreak, pb9For, shiftedDeadline, type CycleBreak } from './breaks';
import { buildSession } from './session';
import { createSession } from './sessionLog';
import { planDates } from './schedule';

const TMS = { squat: 135, bench: 90, rdl: 103.5, ohp: 45 };
const DAYS = [1, 2, 4, 5] as const; // Mon Tue Thu Fri

function done(date: string, week: 1 | 2 | 3 | 4, day: 1 | 2 | 3 | 4): WorkoutSession {
  return { ...createSession(buildSession({ cycle: 1, week, day, phase: 'gain', tms: TMS, weightUnit: 'kg' }), `s-${date}`, date, 1), status: 'done', finishedAt: 2 };
}
// Ryan's example: last workout on the 10th, away 11th–19th, back on the 20th.
const LOG = [done('2026-11-02', 1, 1), done('2026-11-03', 1, 2), done('2026-11-05', 1, 3), done('2026-11-06', 1, 4), done('2026-11-09', 2, 1), done('2026-11-10', 2, 2)];
const AWAY = { start: '2026-11-11', end: '2026-11-19' };

describe('PB-9.1 tiers (PB §9 + Story 19)', () => {
  it('≤7 days is the deload; 8–14 one week at 90%; 15–20 at 85%; 21–28 two weeks ~78%; >28 also resets the TM to 90%', () => {
    expect(pb9For(7, 'none')).toMatchObject({ tier: 'deload', loadPct: 1, weeks: 0 });
    expect(pb9For(8, 'none')).toMatchObject({ tier: 'week90', loadPct: 0.9, volume: 0.7, weeks: 1 });
    expect(pb9For(14, 'none').tier).toBe('week90');
    expect(pb9For(15, 'none')).toMatchObject({ tier: 'week85', loadPct: 0.85 });
    expect(pb9For(21, 'none')).toMatchObject({ tier: 'reentry2', weeks: 2 });
    expect(pb9For(28, 'none').tier).toBe('reentry2');
    expect(pb9For(29, 'none')).toMatchObject({ tier: 'reset', tmPct: 0.9 });
  });
  it('light activity or training elsewhere counts one tier softer', () => {
    expect(pb9For(9, 'light').tier).toBe('deload');
    expect(pb9For(29, 'trained').tier).toBe('reentry2');
    expect(pb9For(3, 'trained').tier).toBe('deload');
  });
  it('the example is 9 days', () => expect(breakDays(AWAY)).toBe(9));
});

describe('"Were you away?"', () => {
  const base = { sessions: LOG, cycleStart: '2026-11-02', trainingDays: DAYS, breaks: [] };
  it('asks once back after the gap, with the dates prefilled', () => {
    expect(gapToAsk({ ...base, today: '2026-11-20' })).toEqual(AWAY);
  });
  it('does not ask for a short gap, after "No", or when a break already covers it', () => {
    expect(gapToAsk({ ...base, today: '2026-11-12' })).toBeNull(); // 1 day
    expect(gapToAsk({ ...base, today: '2026-11-20', dismissedFrom: '2026-11-11' })).toBeNull();
    expect(gapToAsk({ ...base, today: '2026-11-20', breaks: [AWAY] })).toBeNull();
    expect(gapToAsk({ ...base, today: '2026-11-20', cycleStart: null })).toBeNull();
  });
  it(`threshold is PB_BREAK.askAfterDays (${PB_BREAK.askAfterDays})`, () => {
    // Story 27 (OBS-999EE1): 2 days with a missed training day (Thu) is enough now (was 5).
    expect(gapToAsk({ ...base, today: '2026-11-13' })).toEqual({ start: '2026-11-11', end: '2026-11-12' });
    expect(gapToAsk({ ...base, today: '2026-11-12' })).toBeNull();
    // A weekend off is not a gap: no training day was missed.
    expect(gapToAsk({ ...base, sessions: LOG.slice(0, 4), today: '2026-11-09' })).toBeNull();
  });
});

describe('schedule', () => {
  it('no workout is planned inside a break; the rest moves after it', () => {
    const before = planDates({ today: '2026-11-11', trainingDays: DAYS, sessions: LOG, cycle: 1 });
    const after = planDates({ today: '2026-11-11', trainingDays: DAYS, sessions: LOG, cycle: 1, breaks: [AWAY] });
    expect(before[0]?.date).toBe('2026-11-12');
    expect(after[0]?.date).toBe('2026-11-20');
    expect(after.every((p) => !inBreak(p.date, [AWAY]))).toBe(true);
    expect(after.length).toBe(before.length);
  });
  it('Shift everything moves the goal date by the days away', () => {
    expect(shiftedDeadline('2026-11-29', AWAY)).toBe('2026-12-08');
    expect(shiftedDeadline(null, AWAY)).toBeNull();
  });
});

describe('re-entry', () => {
  const brk: CycleBreak = { ...AWAY, activity: 'none', choice: 'shift', tier: 'week90', reentry: { sessions: 4, loadPct: 0.9, volume: 0.7 }, createdAt: 1, undo: { deadline: null, skippedIds: [], tmBefore: [] } };
  it('covers the next 4 workouts after the break, then stops', () => {
    expect(activeReentry([brk], LOG, '2026-11-20')).toMatchObject({ loadPct: 0.9, left: 4 });
    const back = [...LOG, done('2026-11-20', 2, 3), done('2026-11-23', 2, 4), done('2026-11-24', 3, 1)];
    expect(activeReentry([brk], back, '2026-11-26')?.left).toBe(1);
    expect(activeReentry([brk], [...back, done('2026-11-26', 3, 2)], '2026-11-27')).toBeNull();
    expect(activeReentry([brk], LOG, '2026-11-15')).toBeNull(); // still away
  });
  it('loads × 90% rounded down to the step, ~70% of the work sets, warm-ups and the key set kept', () => {
    const plan = buildSession({ cycle: 1, week: 2, day: 3, phase: 'gain', tms: TMS, weightUnit: 'kg' });
    const lighter = applyReentry(plan, { loadPct: 0.9, volume: 0.7 }, 'kg');
    const main = plan.exercises[0]!;
    const main2 = lighter.exercises[0]!;
    const work = main.prescription.filter((p) => p.kind !== 'warmup');
    const work2 = main2.prescription.filter((p) => p.kind !== 'warmup');
    expect(work2.length).toBe(Math.max(1, Math.round(work.length * 0.7)));
    expect(main2.prescription.filter((p) => p.kind === 'warmup').length).toBe(main.prescription.filter((p) => p.kind === 'warmup').length);
    if (work.some((p) => p.kind === 'amrap' || p.kind === 'top')) expect(work2.some((p) => p.kind === 'amrap' || p.kind === 'top')).toBe(true);
    for (const p of work2) if (p.kg !== null) expect(p.kg % 2.5).toBe(0);
    const top = Math.max(...work.map((p) => p.kg ?? 0));
    const top2 = Math.max(...work2.map((p) => p.kg ?? 0));
    expect(top2).toBeLessThanOrEqual(top * 0.9 + 1e-9);
    expect(main2.prescription.map((p) => p.order)).toEqual(main2.prescription.map((_, i) => i));
  });
});

describe('no off-track nudge while away', () => {
  it('goalEvent stays quiet on a break day', () => {
    const cycle = { index: 1, phase: 'gain', startedAt: new Date('2026-10-01T12:00:00').getTime(), goal: { startWeightKg: 73, startBfPct: null, endWeightKg: 76, weeklyRatePct: 0.25, bfLinePct: null, source: 'philip', targetPlanId: null } } as unknown as CycleRecord;
    const weights = Array.from({ length: 50 }, (_, i) => ({ id: i, date: new Date(new Date('2026-10-01T12:00:00').getTime() + i * 864e5).toISOString().slice(0, 10), weightKg: 73, createdAt: i }));
    const today = '2026-11-15';
    expect(goalEvent(cycle, weights as never, null, today)?.kind).toBe('offtrack');
    expect(goalEvent({ ...cycle, breaks: [{ ...AWAY } as CycleBreak] }, weights as never, null, today)).toBeNull();
  });
});
