/**
 * Story 37 (C1): the off-track prompt that would not go away. For example,
 * `stalled` fired and was answered; `bfCeiling` fired two days later with the same Home line,
 * so the answer looked lost. Abandoned manual requests sat `ready`, never applied, never dismissed.
 */
import { describe, expect, it } from 'vitest';
import type { PlanChange } from '../../db/types';
import { REPLAN_RULES, isAnswered, isOpenRequest, isResolved } from './replan';

const DAY = 24 * 3600_000;
const NOW = Date.UTC(2026, 11, 25);
type C = Pick<PlanChange, 'status' | 'event' | 'reason' | 'at' | 'appliedAt'>;
const change = (p: Partial<C>): C => ({ status: 'dismissed', event: 'offtrack', reason: 'stalled', at: NOW - DAY, appliedAt: null, ...p });

describe('an answered off-track prompt quiets the others for a few days', () => {
  it('answering "stalled" keeps "bfCeiling" quiet two days later', () => {
    const mine = [change({ reason: 'stalled', at: NOW - 3 * DAY })];
    expect(isResolved(mine, 'offtrack', 'bfCeiling')).toBe(false); // the old rule let it through
    expect(isAnswered(mine, 'offtrack', 'bfCeiling', NOW)).toBe(true);
  });

  it('a different reason may speak again once the quiet period is over', () => {
    const old = [change({ reason: 'stalled', at: NOW - (REPLAN_RULES.offtrackQuietDays + 1) * DAY })];
    expect(isAnswered(old, 'offtrack', 'bfCeiling', NOW)).toBe(false);
  });

  it('the same reason stays answered for good, quiet period or not', () => {
    const old = [change({ reason: 'stalled', at: NOW - 400 * DAY })];
    expect(isAnswered(old, 'offtrack', 'stalled', NOW)).toBe(true);
  });

  it('a confirmed plan counts, and so does a dismissal', () => {
    const applied = [change({ status: 'applied', reason: 'tooFast', at: NOW - 2 * DAY, appliedAt: NOW - 2 * DAY })];
    expect(isAnswered(applied, 'offtrack', 'bfCeiling', NOW)).toBe(true);
  });

  it('the quiet period never silences a reached goal', () => {
    const mine = [change({ reason: 'stalled' })];
    expect(isAnswered(mine, 'reached', 'weight', NOW)).toBe(false);
  });

  it('an unanswered prompt still speaks', () => {
    expect(isAnswered([], 'offtrack', 'stalled', NOW)).toBe(false);
    expect(isAnswered([change({ status: 'waiting' })], 'offtrack', 'bfCeiling', NOW)).toBe(false);
  });
});

describe('a request abandoned days ago is not open any more', () => {
  it('manual requests left ready for days stop re-opening the sheet', () => {
    const fresh = { status: 'ready' as const, at: NOW - DAY };
    const stale = { status: 'ready' as const, at: NOW - (REPLAN_RULES.staleRequestDays + 1) * DAY };
    expect(isOpenRequest(fresh, NOW)).toBe(true);
    expect(isOpenRequest(stale, NOW)).toBe(false);
  });

  it('only waiting and ready count at all', () => {
    for (const status of ['applied', 'dismissed'] as const) expect(isOpenRequest({ status, at: NOW }, NOW)).toBe(false);
    expect(isOpenRequest({ status: 'waiting', at: NOW }, NOW)).toBe(true);
  });
});
