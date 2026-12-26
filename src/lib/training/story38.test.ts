/**
 * Story 38 (0.37.6): the two defects an outside code review reproduced in 0.37.5.
 * All figures here are invented and deliberately match no real training max.
 */
import { describe, expect, it } from 'vitest';
import { bankFor } from './nextCycle';
import { nextTmBanked, PB_PROGRESS, tmIncrement } from './program';
import type { TmRecord } from '../../db/types';

const row = (over: Partial<TmRecord>): TmRecord =>
  ({ lift: 'squat', tmKg: 112, effectiveCycle: 3, reason: 'cycle', createdAt: 1_000, ...over }) as TmRecord;

describe('the bank is read beside the weight it belongs to', () => {
  it('ignores a row from a later cycle', () => {
    // The weight comes from `tmsForCycle`, which stops at the cycle asked for; the bank must stop there too.
    const history = [row({ createdAt: 1_000, bankKg: 1.6 }), row({ effectiveCycle: 5, createdAt: 2_000, bankKg: 0.4 })];
    expect(bankFor(history, 'squat', 3)).toBe(1.6);
  });

  it('tie-breaks on id when two rows share a timestamp', () => {
    const history = [row({ id: 1, createdAt: 2_000, bankKg: 0.3 }), row({ id: 2, createdAt: 2_000, bankKg: 2.2 })];
    expect(bankFor(history, 'squat', 3)).toBe(2.2);
  });

  it('reads a row written without a bank as empty, which is why the write paths carry it', () => {
    expect(bankFor([row({ createdAt: 3_000, reason: 'adjust' })], 'squat', 3)).toBe(0);
  });

  it('is empty when the lift has no history at all', () => {
    expect(bankFor([row({ lift: 'bench', bankKg: 1.1 })], 'squat', 3)).toBe(0);
  });
});

describe('the bank never holds a step it has already earned', () => {
  it('pays out both steps when the bank covers two', () => {
    const tm = 163;
    const earned = Math.min(tm * (PB_PROGRESS.stepMaxPct / 100), tmIncrement('squat', 'gain'));
    expect(earned).toBeGreaterThan(PB_PROGRESS.minStepKg);
    const r = nextTmBanked(tm, 'squat', 'gain', 'hit', false, 'full', 1.9);
    expect(r.tmKg).toBe(168); // two steps of 2.5, not one
    expect(r.bankKg).toBeLessThan(PB_PROGRESS.minStepKg);
  });

  it('never leaves a whole step behind, at any size', () => {
    for (const tm of [58, 87, 127, 131, 204, 311]) {
      for (const start of [0, 0.9, 1.9, 2.4]) {
        const r = nextTmBanked(tm, 'squat', 'gain', 'hit', false, 'full', start);
        expect(r.bankKg).toBeLessThan(PB_PROGRESS.minStepKg);
        expect(r.bankKg).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('still steps once when only one step is covered', () => {
    expect(nextTmBanked(127, 'squat', 'gain', 'hit', false, 'full', 0)).toMatchObject({ tmKg: 129.5, earnedKg: 3.2 });
  });

  it('keeps the earned amount on the 0.1 kg grid', () => {
    const r = nextTmBanked(163, 'squat', 'gain', 'hit', false, 'full', 1.9);
    expect(Math.round(r.bankKg * 10) / 10).toBe(r.bankKg);
    expect(Math.round(r.earnedKg * 10) / 10).toBe(r.earnedKg);
  });
});
