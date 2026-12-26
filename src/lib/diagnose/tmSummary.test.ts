/**
 * Story 38: the short answer above the cycle rows. Every figure in it is invented here and matches no
 * real lift -- the rows are built by hand so the summary can be checked without a log behind it.
 */
import { describe, expect, it } from 'vitest';
import { PB_PROGRESS } from '../training/program';
import { summariseTm } from './tmSummary';
import type { TmCycleTrace } from './trace';

/** A closed cycle that held, unless `over` says otherwise. The numbers are made up on purpose. */
const row = (over: Partial<TmCycleTrace> & { cycle: number }): TmCycleTrace => ({
  block: 'B',
  effort: 'full',
  closed: true,
  sets: [],
  deciding: 2,
  logged: 2,
  minRated: PB_PROGRESS.minRated,
  outcome: 'hit',
  fromKg: 123.4,
  wouldStepToKg: 123.4,
  earnedKg: 0.8,
  bankKg: 0.8,
  share: 'full',
  earnsIfHitKg: 0.8,
  reason: 'cycle',
  appliedKg: null,
  appliedReason: null,
  mismatch: false,
  ...over,
});

describe('the training-max summary', () => {
  it('says nothing at all when the lift has no cycles', () => {
    expect(summariseTm([])).toBeNull();
  });

  it('counts the cycles it has held and works out how many more it needs', () => {
    // Newest first, as `traceTm` returns them: an open cycle over two closed ones that only banked.
    const sum = summariseTm([
      row({ cycle: 8, closed: false, bankKg: 2.4, earnedKg: 0.8 }),
      row({ cycle: 7, bankKg: 1.6 }),
      row({ cycle: 6, bankKg: 0.8 }),
    ])!;
    expect(sum.openCycle).toBe(8);
    expect(sum.lastClosedCycle).toBe(7);
    expect(sum.held).toBe(true);
    expect(sum.heldCycles).toBe(2);
    // The bank in hand is the closed cycle's, not the open cycle's projection of where it would end up.
    expect(sum.bankKg).toBe(1.6);
    expect(sum.needKg).toBe(PB_PROGRESS.minStepKg);
    expect(sum.remainingKg).toBe(0.9);
    expect(sum.earnPerCycleKg).toBe(0.8);
    expect(sum.cyclesToStep).toBe(2);
    expect(sum.outcome).toBe('hit');
  });

  it('reads a cycle that stepped as a step, and keeps counting towards the next one', () => {
    const sum = summariseTm([
      row({ cycle: 5, closed: false, fromKg: 125.9, bankKg: 0.3 }),
      row({ cycle: 4, fromKg: 123.4, wouldStepToKg: 125.9, bankKg: 0.3 }),
    ])!;
    expect(sum.held).toBe(false);
    expect(sum.heldCycles).toBe(0);
    expect(sum.currentKg).toBe(125.9);
    expect(sum.bankKg).toBe(0.3);
    expect(sum.remainingKg).toBe(2.2);
  });

  it('carries the reason the newest closed cycle gave', () => {
    const sum = summariseTm([row({ cycle: 3, closed: false }), row({ cycle: 2, outcome: 'unrated', earnedKg: 0, bankKg: 0 })])!;
    expect(sum.outcome).toBe('unrated');
    expect(sum.bankKg).toBe(0);
    expect(sum.remainingKg).toBe(PB_PROGRESS.minStepKg);
  });

  it('before the first cycle closes, holds nothing against him and names no rate it cannot know', () => {
    const sum = summariseTm([row({ cycle: 1, closed: false, fromKg: null, earnsIfHitKg: 0 })])!;
    expect(sum.lastClosedCycle).toBeNull();
    expect(sum.held).toBe(false);
    expect(sum.heldCycles).toBe(0);
    expect(sum.bankKg).toBe(0);
    expect(sum.earnPerCycleKg).toBeNull();
    expect(sum.cyclesToStep).toBeNull();
  });

  it('never asks for fewer than one more cycle, whatever the bank holds', () => {
    const sum = summariseTm([
      row({ cycle: 3, closed: false, earnsIfHitKg: 9.9 }),
      row({ cycle: 2, bankKg: PB_PROGRESS.minStepKg }),
    ])!;
    expect(sum.remainingKg).toBe(0);
    expect(sum.cyclesToStep).toBe(1);
  });
});
