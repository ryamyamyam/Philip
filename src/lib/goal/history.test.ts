/** Story 21 (D-044): Goals grouped by goal, each cycle with its own status. */
import { describe, expect, it } from 'vitest';
import type { CycleRecord } from '../../db/types';
import { goalGroups } from './history';

const at = (ymd: string) => new Date(`${ymd}T09:00:00`).getTime();
const goal = (end: number, deadline?: string): CycleRecord['goal'] => ({
  startWeightKg: 78.6, startBfPct: null, endWeightKg: end, weeklyRatePct: 0.25, bfLinePct: null, source: 'philip', targetPlanId: null,
  ...(deadline ? { deadline } : {}),
});
const cycle = (index: number, start: string, g: CycleRecord['goal'], extra: Partial<CycleRecord> = {}): CycleRecord =>
  ({ index, startedAt: at(start), phase: 'gain', tms: { squat: 135, bench: 90, rdl: 103.5, ohp: 45 }, goal: g, ...extra }) as CycleRecord;

describe('goalGroups', () => {
  it("the owner's case: one goal over two cycles; cycle 1 is Done, cycle 2 Current, the goal In progress", () => {
    const g = goal(80, '2026-12-17');
    const out = goalGroups([cycle(1, '2026-11-02', g), cycle(2, '2026-11-27', g)], 2, '2026-12-01');
    expect(out).toHaveLength(1);
    expect(out[0]!.status).toEqual({ kind: 'inProgress' });
    expect(out[0]!.date).toBe('2026-12-17');
    expect(out[0]!.cycles).toEqual([
      { index: 2, start: '2026-11-27', end: null, status: { kind: 'current' } },
      { index: 1, start: '2026-11-02', end: '2026-11-26', status: { kind: 'done' } },
    ]);
  });

  it('a changed goal starts a new group; newest first', () => {
    const out = goalGroups([cycle(1, '2026-10-01', goal(79, '2026-10-29')), cycle(2, '2026-10-29', goal(80, '2026-12-17'))], 2, '2026-12-01');
    expect(out.map((g) => g.goal.endWeightKg)).toEqual([80, 79]);
    expect(out[1]!.status).toEqual({ kind: 'missed' });
  });

  it('a reached goal says when and how early, and closes its group even if the next goal repeats it', () => {
    const g = goal(80, '2026-12-17');
    const out = goalGroups([cycle(1, '2026-11-02', g, { reachedAt: '2026-12-10', endedEarly: { at: at('2026-12-10'), reason: 'goal-reached' } }), cycle(2, '2026-12-11', g)], 2, '2026-12-12');
    expect(out).toHaveLength(2);
    expect(out[1]!.status).toEqual({ kind: 'reached', date: '2026-12-10', daysEarly: 7 });
    expect(out[1]!.cycles[0]!.status).toEqual({ kind: 'reached', date: '2026-12-10' });
    expect(out[0]!.status).toEqual({ kind: 'inProgress' });
  });

  it('a restart ends the goal; a running goal past its date says so', () => {
    const out = goalGroups([cycle(1, '2026-11-02', goal(80, '2026-11-20'), { endedEarly: { at: at('2026-11-10'), reason: 'restart' } }), cycle(2, '2026-11-11', goal(81, '2026-11-25'))], 2, '2026-12-01');
    expect(out[1]!.status).toEqual({ kind: 'ended' });
    expect(out[1]!.cycles[0]!.status).toEqual({ kind: 'ended' });
    expect(out[0]!.status).toEqual({ kind: 'pastDate' });
  });

  it('older goals without a deadline use the first cycle plus 4 weeks', () => {
    const out = goalGroups([cycle(1, '2026-11-02', goal(80))], 1, '2026-11-10');
    expect(out[0]!.date).toBe('2026-11-30');
  });
});
