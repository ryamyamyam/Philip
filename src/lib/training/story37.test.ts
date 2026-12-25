/**
 * Story 37 (D-060): the progression corrections, each pinned to an example case.
 */
import { describe, expect, it } from 'vitest';
import type { ActualSet, WorkoutSession } from '../../db/types';
import { PB_STRENGTH, weeklyGainPct } from '../playbook/rules';
import { buildSession } from './session';
import { createSession } from './sessionLog';
import { cycleOutcomes } from './progress';
import { PB_PROGRESS, cycleOutcome, nextTmBanked, ratedOrders, stepShare, tmIncrement, tooHardForOrder, type Block, type EffortMode, type LoggedMainSet, type Week } from './program';

const TMS = { squat: 130, bench: 85, rdl: 100, ohp: 57.5 };
const set = (extra: Partial<LoggedMainSet>): LoggedMainSet => ({ kind: 'main', targetReps: 8, actualReps: 8, done: true, pain: false, orderedRir: 2, ...extra });

let n = 0;
function doneDay(block: Block, cycle: number, week: Week, day: 1 | 2 | 3 | 4, effort: EffortMode, edit: (a: ActualSet, i: number, last: boolean) => Partial<ActualSet> = () => ({})): WorkoutSession {
  const plan = buildSession({ cycle, week, day, phase: 'gain', tms: TMS, effort });
  const s = createSession(plan, `s37-${++n}`, `2026-12-${String((n % 28) + 1).padStart(2, '0')}`, 1_000 + n);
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

/** A log frozen before Story 25 deployed: the same session with every `rated` flag stripped. */
const unflagged = (s: WorkoutSession): WorkoutSession => ({
  ...s,
  exercises: s.exercises.map((e) => ({ ...e, prescription: e.prescription.map(({ rated: _drop, ...p }) => p) })),
});

describe('A: a full-rep deciding set is never a miss', () => {
  it('all 7 of 7 reps with nothing left in the tank is a hit, not a miss', () => {
    // Block B on the legacy loads: ordered "leave 5+", he did every rep and logged 0 left.
    const sets = [set({ rated: true, rir: 0, orderedRir: 5, targetReps: 7, actualReps: 7 }), set({ rated: true, rir: 2, orderedRir: 5 })];
    expect(cycleOutcome(sets)).toBe('hit');
  });

  it('the effort read still sees the same set as harder than ordered', () => {
    expect(tooHardForOrder(set({ rated: true, rir: 0, orderedRir: 5 }))).toBe(true);
  });

  it('a set short of its reps stays a miss', () => {
    // 5 of 7 reps. Reps decide, and the correction does not touch that.
    expect(cycleOutcome([set({ rated: true, rir: 0, orderedRir: 5, targetReps: 7, actualReps: 5 })])).toBe('miss');
  });
});

describe('B: a log frozen before the rated flag still has a deciding set', () => {
  it('three Block B sessions without the flag give three deciding sets, not one', () => {
    const flagged = [1, 2, 3].map((w) => doneDay('B', 40, w as Week, 1, 'full'));
    const old = flagged.map(unflagged);
    expect(old.every((s) => s.exercises[0]!.prescription.every((p) => !p.rated))).toBe(true);
    // Before the fix this was 'unrated': no flag anywhere, so no set could decide.
    expect(cycleOutcomes(old, 40).squat).toBe('hit');
    expect(cycleOutcomes(flagged, 40).squat).toBe('hit');
  });

  it('the fallback picks the block’s last work set, and only for B and D', () => {
    const b = unflagged(doneDay('B', 41, 1, 1, 'full'));
    const work = b.exercises[0]!.prescription.filter((p) => p.kind !== 'warmup' && !p.timed);
    expect([...ratedOrders(b.exercises[0]!.prescription, 'B')]).toEqual([work.at(-1)!.order]);
    expect(ratedOrders(b.exercises[0]!.prescription, 'A').size).toBe(0);
    expect(ratedOrders(b.exercises[0]!.prescription, 'C').size).toBe(0);
  });

  it('a prescription that carries the flag is trusted as it stands', () => {
    const b = doneDay('B', 42, 1, 1, 'full');
    const flagged = b.exercises[0]!.prescription.filter((p) => p.rated).map((p) => p.order);
    expect([...ratedOrders(b.exercises[0]!.prescription, 'B')]).toEqual(flagged);
  });

  it('the deload gains no deciding set, flag or no flag', () => {
    const deload = unflagged(doneDay('B', 43, 4, 1, 'full', () => ({ rir: 5 })));
    expect(ratedOrders(deload.exercises[0]!.prescription, 'B', 4).size).toBe(0);
    expect(cycleOutcomes([deload], 43).squat).toBe('none');
  });
});

describe('C: the training-age curve decays instead of falling off a cliff', () => {
  it('year one is unchanged and the thirteenth month no longer collapses', () => {
    expect(weeklyGainPct(0)).toBeCloseTo(PB_STRENGTH.yearOneGainPct / 52, 6);
    const atOneYear = weeklyGainPct(1);
    const justAfter = weeklyGainPct(1.05);
    // The old rule dropped from 10 %/yr to 1.1 %/yr the day training passed twelve months.
    expect(atOneYear).toBeGreaterThan(weeklyGainPct(null));
    expect(justAfter).toBeGreaterThan(weeklyGainPct(null));
    expect(atOneYear - justAfter).toBeLessThan(atOneYear * 0.1);
  });

  it('it never models anyone slower than the rate that shipped before', () => {
    for (const y of [0, 0.5, 1, 2, 3, 4, 5, 10, 25]) expect(weeklyGainPct(y)).toBeGreaterThanOrEqual(weeklyGainPct(null) - 1e-12);
  });

  it('the decay is monotonic and lands on the floor past about year three', () => {
    const years = [0, 1, 2, 3, 4, 5];
    const rates = years.map(weeklyGainPct);
    for (let i = 1; i < rates.length; i++) expect(rates[i]!).toBeLessThanOrEqual(rates[i - 1]!);
    expect(weeklyGainPct(5)).toBeCloseTo(weeklyGainPct(null), 10);
  });

  it('a never-answered training age keeps the later rate', () => {
    expect(weeklyGainPct(null)).toBeCloseTo((PB_STRENGTH.laterGainPctPerYear / 52) * PB_STRENGTH.energyMultiplier, 10);
  });
});

describe('the step is a percentage of the lift, earned and banked', () => {
  it('lifts of different sizes stop stepping at wildly different rates', () => {
    // Before: a flat increment was a far bigger share of a light lift than of a heavy one.
    const pct = (tm: number) => ((nextTmBanked(tm, 'squat', 'gain', 'hit', false, 'full', 0).tmKg - tm) / tm) * 100;
    for (const tm of [50, 85, 110, 130]) expect(pct(tm)).toBeLessThanOrEqual(PB_PROGRESS.stepMaxPct + 1e-9);
  });

  it('never steps further than the old flat increment', () => {
    for (const lift of ['squat', 'bench', 'rdl', 'ohp'] as const) {
      const tm = 300; // 2.5 % would be 7.5 kg, well past the flat rule
      const step = nextTmBanked(tm, lift, 'gain', 'hit', false, 'full', 0);
      expect(step.earnedKg).toBeLessThanOrEqual(tmIncrement(lift, 'gain'));
    }
  });

  it('earnings below one step are kept, not lost', () => {
    // A 52 kg training max earns 1.3 kg a cycle: no step this time, a step next time.
    const first = nextTmBanked(52, 'ohp', 'gain', 'hit', false, 'full', 0);
    expect(first.tmKg).toBe(52);
    expect(first.earnedKg).toBe(1.3);
    expect(first.bankKg).toBe(1.3);
    const second = nextTmBanked(52, 'ohp', 'gain', 'hit', false, 'full', first.bankKg);
    expect(second.tmKg).toBe(54.5);
    expect(second.bankKg).toBeCloseTo(0.1, 6);
  });

  it('a ground-out cycle earns half', () => {
    const full = nextTmBanked(140, 'squat', 'gain', 'hit', false, 'full', 0);
    const half = nextTmBanked(140, 'squat', 'gain', 'hit', false, 'half', 0);
    // Earnings sit on a 0.1 kg grid, so half of 3.5 records as 1.8.
    expect(half.earnedKg).toBe(1.8);
    expect(half.earnedKg).toBeLessThan(full.earnedKg);
    expect(half.tmKg).toBe(140); // 1.75 kg earned is under one step, so it banks
  });

  it('the share comes from the deciding sets', () => {
    const made = (rir: number): LoggedMainSet[] => [set({ rated: true, rir, orderedRir: 5, targetReps: 7, actualReps: 7 })];
    expect(stepShare(made(0))).toBe('half');
    expect(stepShare(made(1))).toBe('half');
    expect(stepShare(made(2))).toBe('full');
    expect(stepShare(made(4))).toBe('full');
    expect(stepShare([set({ rated: true })])).toBe('full'); // nothing logged: no argument for halving
  });

  it('every outcome but a hit behaves exactly as before and leaves the bank alone', () => {
    for (const outcome of ['miss', 'pain', 'unrated', 'none'] as const) {
      const r = nextTmBanked(140, 'squat', 'gain', outcome, false, 'full', 1.8);
      expect(r.bankKg).toBe(1.8);
      expect(r.earnedKg).toBe(0);
      expect(r.tmKg).toBe(140);
    }
    expect(nextTmBanked(140, 'squat', 'gain', 'miss', true, 'full', 1.8).tmKg).toBe(126); // second miss still drops to 90 %
  });
});
