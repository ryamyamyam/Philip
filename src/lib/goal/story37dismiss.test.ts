/**
 * Story 37 (addition 2): the dismissal audit. C1 was a bug class, not a bug — every prompt that can be
 * answered gets the same regression here: answer it, come away, and it stays gone for its quiet period.
 */
import { describe, expect, it } from 'vitest';
import type { WorkoutSession } from '../../db/types';
import { PB_BREAK, PB_CALIBRATE } from '../playbook/rules';
import { gapToAsk, pastGaps } from '../training/breaks';
import { calibrationCheck } from './calibrate';
import { isAnswered, isOpenRequest, REPLAN_RULES } from './replan';

const DAY = 24 * 3600_000;
const NOW = Date.UTC(2026, 11, 25);

const session = (date: string): WorkoutSession =>
  ({ id: `s-${date}`, date, cycle: 1, block: 'B', week: 1, day: 1, status: 'done', estMinutes: 60, startedAt: 1, finishedAt: 2, exercises: [] }) as unknown as WorkoutSession;

describe('"Were you away?" stays answered', () => {
  const base = {
    today: '2026-12-25' as const,
    sessions: [session('2026-12-10')],
    cycleStart: '2026-12-01' as const,
    trainingDays: [1, 2, 3, 4, 5] as const,
    breaks: undefined,
  };

  it('asks about the gap after the last workout', () => {
    const gap = gapToAsk({ ...base });
    expect(gap).not.toBeNull();
    expect(gap?.start).toBe('2026-12-11');
  });

  it('a "No" on that gap silences it', () => {
    expect(gapToAsk({ ...base, dismissedFrom: '2026-12-11' })).toBeNull();
  });

  it('a gap answered earlier stays answered after another one is answered (the single-slot bug)', () => {
    // breakAskDismissed keeps only the newest answer; the full list is what remembers the rest.
    const asOldSlotOnly = gapToAsk({ ...base, dismissedFrom: '2026-12-18' });
    expect(asOldSlotOnly).not.toBeNull(); // the newest slot does not cover this gap
    expect(gapToAsk({ ...base, dismissedFrom: '2026-12-18', dismissedAll: ['2026-12-11', '2026-12-18'] })).toBeNull();
  });

  it('a shorter gap than the rule asks about is never raised at all', () => {
    const short = gapToAsk({ ...base, sessions: [session('2026-12-24')] });
    expect(short).toBeNull();
    expect(PB_BREAK.askAfterDays).toBeGreaterThan(0);
  });

  it('past gaps keep their own answers', () => {
    const many = { ...base, sessions: [session('2026-12-05'), session('2026-12-20'), session('2026-12-24')] };
    const before = pastGaps({ ...many, dismissed: [] });
    expect(before.length).toBeGreaterThan(0);
    const after = pastGaps({ ...many, dismissed: before.map((g) => g.start) });
    expect(after).toEqual([]);
  });
});

describe('the calorie check-in stays answered', () => {
  it('"Not now" snoozes it for the full period', () => {
    const input = { today: '2026-12-25', plans: [], weights: [], food: [], profile: null, cycle: null, program: null, cycles: [] } as never;
    const snoozed = calibrationCheck({ ...(input as object), state: { lastNo: '2026-12-25' } } as never);
    expect(snoozed.kind).toBe('none');
    if (snoozed.kind === 'none') expect(snoozed.reason).toBe('snoozed');
  });

  it('an answered week is not asked again', () => {
    const input = { today: '2026-12-25', plans: [], weights: [], food: [], profile: null, cycle: null, program: null, cycles: [] } as never;
    const done = calibrationCheck({ ...(input as object), state: { answered: { '2026-12-21': 'no' } } } as never);
    expect(done.kind).toBe('none');
    if (done.kind === 'none') expect(done.reason).toBe('answered');
    expect(PB_CALIBRATE.snoozeDays).toBeGreaterThan(0);
  });
});

describe('the off-track prompt stays answered (C1)', () => {
  const answered = [{ status: 'dismissed' as const, event: 'offtrack' as const, reason: 'stalled' as const, at: NOW - DAY, appliedAt: null }];

  it('every reason is covered for the quiet period, then a new one may speak', () => {
    for (const reason of ['stalled', 'tooFast', 'bfCeiling'] as const) expect(isAnswered(answered, 'offtrack', reason, NOW)).toBe(true);
    const later = NOW + (REPLAN_RULES.offtrackQuietDays + 2) * DAY;
    expect(isAnswered(answered, 'offtrack', 'bfCeiling', later)).toBe(false);
    expect(isAnswered(answered, 'offtrack', 'stalled', later)).toBe(true);
  });

  it('an abandoned request stops holding the line open', () => {
    expect(isOpenRequest({ status: 'ready', at: NOW - (REPLAN_RULES.staleRequestDays + 1) * DAY }, NOW)).toBe(false);
  });
});
