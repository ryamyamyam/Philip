/**
 * D-066 (0.42.3): sanity checks found in the owner's backup (Jan 2027). Each case mirrors a logged one.
 */
import { describe, expect, it } from 'vitest';
import type { WorkoutSession } from '../../db/types';
import { continuation } from '../goal/deadline';
import { PB_GUARD } from '../playbook/rules';
import { LEAVE_ASK_MIN, loggedMinutes } from './machines';
import { muchLighter, repsTypo } from './setCheck';

describe('D-066: a rep count far above the order is asked about', () => {
  it('asks about a warm-up of 5 logged as 54', () => {
    expect(repsTypo({ kind: 'warmup', repMax: 5 }, { reps: 54 })).toBe(true);
  });
  it('leaves normal overshoots, + sets and timed sets alone', () => {
    expect(repsTypo({ kind: 'main', repMax: 5 }, { reps: 8 })).toBe(false);
    expect(repsTypo({ kind: 'accessory', repMax: 15 }, { reps: 25 })).toBe(false);
    expect(repsTypo({ kind: 'accessory', repMax: 15 }, { reps: 31 })).toBe(true);
    expect(repsTypo({ kind: 'amrap', repMax: 1 }, { reps: 12 })).toBe(false);
    expect(repsTypo({ kind: 'accessory', repMax: 30, timed: true }, { reps: 90 })).toBe(false);
    expect(repsTypo({ kind: 'main', repMax: 5 }, { reps: null })).toBe(false);
  });
});

describe('D-066: an accessory set at under half its order is asked about', () => {
  it('asks about 15.9 kg done on a 38.6 kg walking-lunge order', () => {
    expect(muchLighter({ kind: 'accessory', kg: 38.6 }, { kg: 15.9, done: true })).toBe(true);
  });
  it('not for a set that is only a bit lighter, not done, assisted, or a main lift', () => {
    expect(muchLighter({ kind: 'accessory', kg: 38.6 }, { kg: 20.4, done: true })).toBe(false);
    expect(muchLighter({ kind: 'accessory', kg: 38.6 }, { kg: 15.9, done: false })).toBe(false);
    expect(muchLighter({ kind: 'accessory', kg: 38.6, assist: true }, { kg: 10, done: true })).toBe(false);
    expect(muchLighter({ kind: 'main', kg: 100 }, { kg: 40, done: true })).toBe(false);
  });
});

const log = (minutes: number, stamped: boolean): Pick<WorkoutSession, 'startedAt' | 'finishedAt' | 'exercises'> =>
  ({
    startedAt: 1_000_000,
    finishedAt: 1_000_000 + minutes * 60_000,
    exercises: [{ actual: [{ order: 0, kg: 50, reps: 5, done: true, pain: false, copiedFromOrder: false, ...(stamped ? { doneAt: 1_000_000 + 60_000 } : {}) }] }],
  }) as unknown as Pick<WorkoutSession, 'startedAt' | 'finishedAt' | 'exercises'>;

describe('D-066: a timer left running is not a session length', () => {
  it('reads an unstamped log past 2.5 h as unknown (Dec 2: 358 min)', () => {
    expect(loggedMinutes(log(358, false))).toBeNull();
    expect(loggedMinutes(log(LEAVE_ASK_MIN + 1, false))).toBeNull();
  });
  it('keeps a normal log, and a long one he confirmed with set stamps', () => {
    expect(loggedMinutes(log(73, false))).toBe(73);
    expect(loggedMinutes(log(170, true))).toBe(170);
  });
  it('reads an unfinished log as unknown', () => {
    expect(loggedMinutes({ ...log(60, true), finishedAt: null } as never)).toBeNull();
  });
});

describe('D-066: a goal carried into the next cycle keeps a safe pace', () => {
  const last = { phase: 'gain' as const, goal: { endWeightKg: 80, bfLinePct: 14, deadline: '2026-12-17', source: 'user' as const } };

  it('78.6 to 80 kg in the week left moves the date out to the gain cap instead of 1.85 % a week', () => {
    const c = continuation(last, 78.6, 14, 'gain', '2026-12-10');
    expect(c).not.toBeNull();
    expect(c!.endWeightKg).toBe(80);
    expect(c!.weeklyRatePct).toBeLessThanOrEqual(PB_GUARD.maxGainPct);
    expect(c!.deadline > '2026-12-17').toBe(true);
    // 1.4 kg at 0.5 % of 78.6 kg a week = 3.56 weeks, rounded up to whole days: 25 days.
    expect(c!.deadline).toBe('2027-01-04');
  });

  it('a goal already at a safe pace keeps its date', () => {
    const slow = { ...last, goal: { ...last.goal, deadline: '2027-03-27' } };
    expect(continuation(slow, 78.7, 16.4, 'gain', '2026-12-26')).toMatchObject({ deadline: '2027-03-27' });
  });

  it('a cut is held to the loss cap the same way', () => {
    const cut = { phase: 'lose' as const, goal: { endWeightKg: 70, bfLinePct: null, deadline: '2026-12-31', source: 'user' as const } };
    const c = continuation(cut, 78, 18, 'lose', '2026-12-10');
    expect(Math.abs(c!.weeklyRatePct)).toBeLessThanOrEqual(PB_GUARD.maxLossPct);
  });
});
