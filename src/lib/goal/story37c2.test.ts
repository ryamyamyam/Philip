/**
 * Story 37 (C2): keeping the goal moves the body-fat target, and the floor from `targets.ts` can refuse it.
 */
import { describe, expect, it } from 'vitest';
import { BODY_FAT_TARGET } from '../targets';
import { keepGoalLever } from './keepGoal';

describe('keep this goal: the body-fat target is what moves', () => {
  it('sample numbers: 75 kg at 16 %, holding a 76.5 kg goal', () => {
    const r = keepGoalLever({ weightKg: 75, bodyFatPct: 16, endWeightKg: 76.5, phase: 'gain' });
    expect(r.kind).toBe('move');
    if (r.kind !== 'move') return;
    expect(r.leanKg).toBe(63); // 75 x (1 - 0.16) = 63
    expect(r.bfLinePct).toBe(17.6); // (76.5 - 63) / 76.5
    expect(r.warn).toBe(false);
    expect(r.bfLinePct).toBeGreaterThan(r.fromPct); // holding the weight costs body fat
  });

  it('the stated target is a ceiling: adding lean mass lands under it', () => {
    const now = keepGoalLever({ weightKg: 75, bodyFatPct: 16, endWeightKg: 76.5, phase: 'gain' });
    const leaner = keepGoalLever({ weightKg: 75, bodyFatPct: 15, endWeightKg: 76.5, phase: 'gain' });
    if (now.kind !== 'move' || leaner.kind !== 'move') throw new Error('both should move');
    expect(leaner.bfLinePct).toBeLessThan(now.bfLinePct);
  });

  it('refuses rather than writing a target under the floor, so the date has to move instead', () => {
    // A lean lifter holding a goal weight barely above his lean mass: the implied target is unsafe.
    const r = keepGoalLever({ weightKg: 80, bodyFatPct: 8, endWeightKg: 78, phase: 'lose' });
    expect(r.kind).toBe('refused');
    if (r.kind !== 'refused') return;
    expect(r.neededPct).toBeLessThan(BODY_FAT_TARGET.min);
    expect(r.floorPct).toBe(BODY_FAT_TARGET.min);
  });

  it('warns, but still offers, between the floor and the warning line', () => {
    const r = keepGoalLever({ weightKg: 80, bodyFatPct: 12, endWeightKg: 79.5, phase: 'lose' });
    expect(r.kind).toBe('move');
    if (r.kind !== 'move') return;
    expect(r.bfLinePct).toBeGreaterThanOrEqual(BODY_FAT_TARGET.min);
    expect(r.bfLinePct).toBeLessThan(BODY_FAT_TARGET.warnBelow);
    expect(r.warn).toBe(true);
  });

  it('says so plainly when the goal weight is at or under his lean mass', () => {
    expect(keepGoalLever({ weightKg: 80, bodyFatPct: 10, endWeightKg: 70, phase: 'lose' }).kind).toBe('impossible');
  });

  it('never returns a target outside what the app will accept', () => {
    for (const w of [55, 70, 75, 95, 120]) {
      for (const bf of [5, 10, 16, 25, 40]) {
        for (const end of [w - 5, w, w + 2, w + 8]) {
          const r = keepGoalLever({ weightKg: w, bodyFatPct: bf, endWeightKg: end, phase: 'gain' });
          if (r.kind === 'move') {
            expect(r.bfLinePct).toBeGreaterThanOrEqual(BODY_FAT_TARGET.min);
            expect(r.bfLinePct).toBeLessThanOrEqual(60);
          }
        }
      }
    }
  });
});
