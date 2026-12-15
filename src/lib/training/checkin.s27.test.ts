/** Story 27: real load choices, the lightest weight, and first-time estimates re-set from the first set. */
import { describe, expect, it } from 'vitest';
import type { SessionExercise } from '../../db/types';
import { applyTodayChange, checkinOptions, remainingWork, type CheckinOption } from './checkin';
import { estimateCalibration, isFirstEstimateSet, lightestOptions, usefulLoadOptions } from './checkinLoads';
import { DEFAULT_BAR_SETUP, KG_PER_LB } from './plates';
import type { Prescribed } from './session';

const lb = (n: number) => n * KG_PER_LB;
const fmtLb = (kg: number) => `${Math.round(kg / KG_PER_LB)} lb`;

function accessory(kgOrder: number, opts: { sets?: number; repMin?: number; repMax?: number; target?: number; estimate?: boolean; id?: string } = {}): SessionExercise {
  const sets = opts.sets ?? 4;
  const prescription: Prescribed[] = Array.from({ length: sets }, (_, order) => ({
    order, kind: 'accessory', kg: kgOrder, pct: null, repMin: opts.repMin ?? 15, repMax: opts.repMax ?? 20, timed: false, perSide: false, rir: 1, restSec: 75,
    targetReps: opts.target ?? 17, ...(opts.estimate ? { estimate: true } : {}),
  }));
  return {
    slot: 'B', exerciseId: opts.id ?? 'cable-lateral-raise', swappedFrom: null, note: '', prescription,
    actual: prescription.map((p) => ({ order: p.order, kg: null, reps: null, done: false, pain: false, copiedFromOrder: false })),
  } as unknown as SessionExercise;
}
const logSet = (ex: SessionExercise, order: number, kg: number, reps: number): SessionExercise => ({
  ...ex, actual: ex.actual.map((a) => (a.order === order ? { ...a, kg, reps, done: true } : a)),
});

describe('Story 27 (OBS-6CDF91): only real load choices', () => {
  const opt = (id: string, previewKg: number, rirDelta = 2): CheckinOption & { previewKg: number } => ({ id, group: 'load', scope: 'exercise', change: { loadFactor: 1, rirDelta, restExtraSec: 0, dropSets: 0 }, previewKg });
  it('drops an option that reads as today’s weight in his unit (45.36 vs 45.4 kg are both "100 lb")', () => {
    const out = usefulLoadOptions([opt('drop', lb(95)), opt('dropSmall', lb(100), 1)], 45.4, fmtLb);
    expect(out.map((o) => o.id)).toEqual(['drop']);
  });
  it('drops duplicates, wrong-direction drops and a drop to nothing', () => {
    const out = usefulLoadOptions([opt('a', lb(95)), opt('b', lb(95) + 0.1), opt('c', lb(105)), opt('d', 0)], lb(100), fmtLb);
    expect(out.map((o) => o.id)).toEqual(['a']);
  });
});

describe('Story 27 (OBS-03B5D8): already on the lightest weight', () => {
  it('offers to stay at the weight with the bottom of the rep range, and an easier swap, when no lighter load is left', () => {
    const ex = logSet(logSet(accessory(lb(10), { target: 16 }), 0, lb(10), 16), 1, lb(10), 12);
    const opts = checkinOptions('heavy', ex, 1, 0, lb(5)).filter((o) => o.group !== 'load');
    const extra = lightestOptions(ex, opts);
    expect(extra.map((o) => o.id)).toEqual(['holdLight', 'swapEasier']);
    expect(extra[0]!.change.targetReps).toBe(15);
    const next = applyTodayChange(ex, extra[0]!.change, DEFAULT_BAR_SETUP, 'lb');
    expect(remainingWork(next).every((p) => p.kg === lb(10) && p.targetReps === 15)).toBe(true);
  });
  it('adds nothing while a lighter load is still on offer', () => {
    const ex = logSet(accessory(lb(20)), 0, lb(20), 12);
    const opts = checkinOptions('heavy', ex, 0, 0, lb(5));
    expect(lightestOptions(ex, opts)).toEqual([]);
  });
  it('too heavy with the reps he got: a set 2+ short re-derives the load from what he lifted', () => {
    const ex = logSet(accessory(lb(100), { repMin: 12, repMax: 15, target: 13 }), 0, lb(100), 9);
    expect(checkinOptions('heavy', ex, 0, 0, lb(5))[0]!.change.fromSet).toEqual({ kg: lb(100), reps: 9 });
  });
});

describe('Story 27 (OBS-62FA80): a first-time estimate is re-set from the first set', () => {
  it('heavier and fewer reps than the guess: the sets left move to the load for the target reps, no "miss"', () => {
    const ex = logSet(accessory(lb(10), { estimate: true }), 0, lb(20), 8);
    expect(isFirstEstimateSet(ex, 0)).toBe(true);
    const c = estimateCalibration(ex, 0)!;
    expect(c.calibrate).toBe(true);
    const next = applyTodayChange(ex, c, DEFAULT_BAR_SETUP, 'lb');
    const left = remainingWork(next);
    expect(left).toHaveLength(3);
    // 20 lb × 8 at RIR 0 ≈ 25.3 lb e1RM; 17 reps + 1 RIR → about 15 lb.
    expect(fmtLb(left[0]!.kg!)).toBe('15 lb');
  });
  it('lighter and many more reps: the load goes up', () => {
    const ex = logSet(accessory(lb(20), { estimate: true }), 0, lb(20), 30);
    const next = applyTodayChange(ex, estimateCalibration(ex, 0)!, DEFAULT_BAR_SETUP, 'lb');
    expect(remainingWork(next)[0]!.kg!).toBeGreaterThan(lb(20));
  });
  it('on the guess: nothing to change; second set or a known exercise: not a calibration', () => {
    const on = logSet(accessory(lb(10), { estimate: true }), 0, lb(10), 17);
    expect(estimateCalibration(on, 0)).toBeNull();
    const second = logSet(on, 1, lb(10), 10);
    expect(isFirstEstimateSet(second, 1)).toBe(false);
    const known = logSet(accessory(lb(10)), 0, lb(20), 8);
    expect(isFirstEstimateSet(known, 0)).toBe(false);
  });
});

describe('Story 27 (OBS-42E6EF): a note that names the weight he used', () => {
  it('reads per-side, pair and plain weights', async () => {
    const { noteLoad } = await import('./checkinLoads');
    expect(noteLoad('I did each side 5lbs - could u change the listing to 2*5lsb?', 'lb')).toEqual({ kg: lb(5), perHand: true });
    expect(noteLoad('2 x 12.5 kg', 'lb')).toEqual({ kg: 12.5, perHand: true });
    expect(noteLoad('used 20 lb today', 'kg')).toEqual({ kg: lb(20), perHand: false });
    expect(noteLoad('felt heavy, left shoulder tight', 'lb')).toBeNull();
    expect(noteLoad('10 lb then 15 lb', 'lb')).toBeNull();
  });
  it('the weight he names becomes the load of the sets left', () => {
    const ex = logSet(accessory(lb(10)), 0, lb(10), 17);
    const next = applyTodayChange(ex, { loadFactor: 1, restExtraSec: 0, dropSets: 0, setKg: lb(5) }, DEFAULT_BAR_SETUP, 'lb');
    expect(remainingWork(next).every((p) => fmtLb(p.kg!) === '5 lb')).toBe(true);
  });
});

describe('Story 27 (OBS-5A88D2): "I need more time"', () => {
  it('adds 30 s to the sets left and makes the review propose longer rest', async () => {
    const { needMoreTime } = await import('./checkinLoads');
    const { reviewSession } = await import('./checkin');
    const ex = logSet(accessory(lb(20)), 0, lb(20), 17);
    const next = needMoreTime(ex, DEFAULT_BAR_SETUP, 'lb');
    expect(remainingWork(next).every((p) => p.restSec === 105)).toBe(true);
    expect(next.restMore).toBe(1);
    const items = reviewSession({ exercises: [next] } as never);
    expect(items).toContainEqual({ kind: 'rest', extraSec: 30 });
  });
});
