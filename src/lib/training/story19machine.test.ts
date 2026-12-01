/** Story 19 (OBS-87398C): heavier loads are always logged; a different machine never moves progression. */
import { describe, expect, it } from 'vitest';
import type { WorkoutSession } from '../../db/types';
import { historyFor, loadProfileFrom } from '../playbook/loadContext';
import { checkLoad, plausibleBand } from '../playbook/loads';
import { e1rmSeries, lastWeekLine } from '../strength/e1rm';
import { slotKey } from './exercises';
import { blockForCycle } from './program';
import { buildSession } from './session';
import { createSession, lastSetsFor } from './sessionLog';

const TMS = { squat: 135, bench: 90, rdl: 103.5, ohp: 45 };
const base = { cycle: 1, week: 1 as const, day: 2 as const, phase: 'maintain' as const, tms: TMS, bodyWeightKg: 73, weightUnit: 'kg' as const };
const ID = 'incline-machine-press';
const choice = { [slotKey(2, 'A2', blockForCycle(1))]: ID } as const;

/** A finished day-2 session where the machine press was logged at `kg` × 12 for every set. */
function logged(id: string, date: string, kg: number, tag: { otherMachine?: boolean; heavyOk?: boolean } = {}): WorkoutSession {
  const s = createSession(buildSession({ ...base, choices: choice }), id, date, 1000);
  return {
    ...s,
    status: 'done',
    finishedAt: 2000,
    exercises: s.exercises.map((e) => (e.exerciseId === ID ? { ...e, ...tag, actual: e.actual.map((a) => ({ ...a, kg, reps: 12, done: true })) } : e)),
  };
}

describe('OBS-87398C: root cause and the fix', () => {
  const profile = loadProfileFrom(TMS, 73);
  const round = (kg: number) => Math.round(kg / 2.5) * 2.5;

  it('before: a heavy log far above the ratio band is ignored, and the next order is pulled back down', () => {
    const heavy = [logged('a', '2026-11-10', 120)];
    const band = plausibleBand(ID, 12, 2, profile, historyFor(heavy, ID));
    expect(band?.ownIgnored).toBe(true);
    expect(checkLoad(ID, 120, 12, 2, profile, historyFor(heavy, ID), round, 2.5).status).toBe('corrected');
  });

  it('"Count it" makes his own log the anchor, so the heavier order stands', () => {
    const heavy = [logged('a', '2026-11-10', 120, { heavyOk: true })];
    expect(plausibleBand(ID, 12, 2, profile, historyFor(heavy, ID))?.anchor).toBe('own');
    expect(checkLoad(ID, 120, 12, 2, profile, historyFor(heavy, ID), round, 2.5).status).toBe('ok');
  });

  it('"Different machine" is logged but left out of next orders, the load check and e1RM tracking', () => {
    const normal = logged('a', '2026-11-03', 50);
    const other = logged('b', '2026-11-10', 120, { otherMachine: true });
    const all = [normal, other];
    expect(lastSetsFor(all, ID)?.[0]?.kg).toBe(50);
    expect(historyFor(all, ID).every((h) => h.kg === 50)).toBe(true);
    expect(e1rmSeries(all, [ID]).map((p) => p.sessionId)).toEqual(['a']);
    expect(lastWeekLine(all, ID, '2026-11-17')?.kg).toBe(50);
    const next = buildSession({ ...base, choices: choice, lastSets: (id) => lastSetsFor(all, id) });
    expect(next.exercises.find((e) => e.exerciseId === ID)?.prescription[0]?.kg).toBeLessThan(60);
  });
});
