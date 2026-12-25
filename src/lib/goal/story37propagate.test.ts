/**
 * Story 37 (addition 5): a renewed plan has to reach the screens that read it, or "the numbers don't move"
 * comes straight back. Pins the two sources of truth for a cycle's training maxes so a divergence between
 * them can't appear unnoticed: `tmHistory` is live and carries mid-cycle adjustments, `CycleRecord.tms` is
 * the snapshot taken when the cycle started.
 */
import { describe, expect, it } from 'vitest';
import type { CycleRecord, TmRecord } from '../../db/types';
import { tmsForCycle } from '../training/progress';
import { linesFor } from '../strength/e1rm';

const cycle = (tms: Record<string, number>): CycleRecord =>
  ({
    index: 2,
    block: 'B',
    startedAt: Date.UTC(2026, 11, 1),
    phase: 'gain',
    tms,
    goal: { startWeightKg: 75, startBfPct: 16, endWeightKg: 76.5, weeklyRatePct: 0.25, bfLinePct: 17, source: 'philip', targetPlanId: null, deadline: '2026-12-29' },
  }) as unknown as CycleRecord;

const history: TmRecord[] = [
  { lift: 'squat', tmKg: 130, effectiveCycle: 2, reason: 'cycle', createdAt: 1 },
  { lift: 'bench', tmKg: 85, effectiveCycle: 2, reason: 'cycle', createdAt: 1 },
  { lift: 'rdl', tmKg: 100, effectiveCycle: 2, reason: 'cycle', createdAt: 1 },
  { lift: 'ohp', tmKg: 57.5, effectiveCycle: 2, reason: 'cycle', createdAt: 1 },
];

describe('a mid-cycle adjustment reaches the live training maxes', () => {
  it('Update goals appends an "adjust" row and tmsForCycle picks it up at once', () => {
    const adjusted: TmRecord[] = [...history, { lift: 'squat', tmKg: 125, effectiveCycle: 2, reason: 'adjust', createdAt: 2 }];
    expect(tmsForCycle(history, 2).squat).toBe(130);
    expect(tmsForCycle(adjusted, 2).squat).toBe(125);
  });

  it('the renewed goal itself reaches the planned line', () => {
    const before = linesFor(cycle({ squat: 130, bench: 85, rdl: 100, ohp: 57.5 }));
    const renewed = linesFor({ ...cycle({ squat: 130, bench: 85, rdl: 100, ohp: 57.5 }), goal: { ...cycle({}).goal, deadline: '2027-01-26' } });
    expect(before.squat?.targetDate).toBe('2026-12-29');
    expect(renewed.squat?.targetDate).toBe('2027-01-26');
    expect(renewed.squat!.target).toBeGreaterThan(before.squat!.target);
  });

  it('the planned line follows a mid-cycle adjustment when the live maxes are passed (owner, 2026-12-25)', () => {
    const c = cycle({ squat: 130, bench: 85, rdl: 100, ohp: 57.5 });
    const adjusted: TmRecord[] = [...history, { lift: 'squat', tmKg: 125, effectiveCycle: 2, reason: 'adjust', createdAt: 2 }];
    const frozen = linesFor(c);
    const live = linesFor(c, tmsForCycle(adjusted, 2));
    expect(live.squat!.start).toBeLessThan(frozen.squat!.start);
    // Only the lift that moved: the others keep the snapshot exactly.
    expect(live.bench!.start).toBe(frozen.bench!.start);
  });

  it('no live maxes, or a lift without one, keeps the snapshot (so a call site opts in)', () => {
    const c = cycle({ squat: 130, bench: 85, rdl: 100, ohp: 57.5 });
    expect(linesFor(c, null).squat!.start).toBe(linesFor(c).squat!.start);
    expect(linesFor(c, { squat: null }).squat!.start).toBe(linesFor(c).squat!.start);
    expect(linesFor(c, {}).squat!.start).toBe(linesFor(c).squat!.start);
  });

  it('with no adjustment, nothing moves', () => {
    const c = cycle({ squat: 130, bench: 85, rdl: 100, ohp: 57.5 });
    const live = linesFor(c, tmsForCycle(history, 2));
    for (const lift of ['squat', 'bench', 'rdl', 'ohp'] as const) expect(live[lift]!.start).toBe(linesFor(c)[lift]!.start);
  });
});
