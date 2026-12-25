/**
 * Story 37 (Part D phase 1): rest derived from the tick stamps, with the filtering that makes it usable.
 */
import { describe, expect, it } from 'vitest';
import type { WorkoutSession } from '../../db/types';
import { PB_REST_ACTUAL, restCut, restByKind, restForExercise, sessionRest } from './restActual';

const T0 = Date.UTC(2026, 11, 20, 10, 0, 0);
const set = (order: number, doneAt: number | undefined, restSec = 150) => ({
  p: { order, kind: 'accessory' as const, kg: 40, pct: null, repMin: 8, repMax: 10, timed: false, perSide: false, rir: 2, restSec },
  a: { order, kg: 40, reps: 8, done: true, pain: false, copiedFromOrder: false, ...(doneAt === undefined ? {} : { doneAt }) },
});

function session(ex: { id: string; slot: string; sets: ReturnType<typeof set>[]; pairWith?: string }[]): WorkoutSession {
  return {
    id: 's1',
    date: '2026-12-20',
    cycle: 2,
    block: 'B',
    week: 1,
    day: 1,
    status: 'done',
    estMinutes: 60,
    startedAt: T0,
    finishedAt: T0 + 3_600_000,
    exercises: ex.map((e) => ({
      slot: e.slot,
      exerciseId: e.id,
      swappedFrom: null,
      note: '',
      prescription: e.sets.map((s) => s.p),
      actual: e.sets.map((s) => s.a),
      ...(e.pairWith ? { pairWith: e.pairWith } : {}),
    })),
  } as unknown as WorkoutSession;
}

const mins = (n: number) => T0 + n * 60_000;

describe('rest between sets, from the tick stamps', () => {
  it('reads gaps within an exercise and compares them with what was ordered', () => {
    const s = session([{ id: 'cable-row', slot: 'A1', sets: [set(1, mins(0)), set(2, mins(3)), set(3, mins(6))] }]);
    const r = sessionRest(s);
    expect(r.gaps).toHaveLength(2);
    expect(r.gaps.every((g) => g.kind === 'withinExercise')).toBe(true);
    expect(r.gaps[0]!.seconds).toBe(180);
    expect(r.gaps[0]!.orderedSec).toBe(150);
    expect(r.spanSec).toBe(360);
  });

  it('tells a move to the next exercise from a rest between sets', () => {
    const s = session([
      { id: 'cable-row', slot: 'A1', sets: [set(1, mins(0)), set(2, mins(2))] },
      { id: 'lat-pulldown', slot: 'A2', sets: [set(1, mins(6))] },
    ]);
    const kinds = sessionRest(s).gaps.map((g) => g.kind);
    expect(kinds).toEqual(['withinExercise', 'betweenExercises']);
  });

  it('a superset partner is its own kind, not a rest', () => {
    const s = session([
      { id: 'cable-row', slot: 'A1', sets: [set(1, mins(0))], pairWith: 'A2' },
      { id: 'cable-fly', slot: 'A2', sets: [set(1, mins(1))] },
    ]);
    expect(sessionRest(s).gaps[0]!.kind).toBe('supersetPartner');
  });

  it('drops a run of ticks catching the log up, and a gap where he left the gym', () => {
    const s = session([{ id: 'cable-row', slot: 'A1', sets: [set(1, mins(0)), set(2, T0 + 5_000), set(3, mins(40))] }]);
    const dropped = sessionRest(s).gaps.map((g) => g.dropped);
    expect(dropped).toEqual(['tooShort', 'tooLong']);
    expect(PB_REST_ACTUAL.minSec).toBeLessThan(PB_REST_ACTUAL.maxSec);
  });

  it('counts how many sets carry a stamp at all, since older logs carry none', () => {
    const s = session([{ id: 'cable-row', slot: 'A1', sets: [set(1, undefined), set(2, undefined)] }]);
    const r = sessionRest(s);
    expect(r.done).toBe(2);
    expect(r.stamped).toBe(0);
    expect(r.spanSec).toBeNull();
    expect(r.restShare).toBeNull();
    expect(r.gaps).toEqual([]);
  });

  it('the work-to-rest split only counts what survived the filter', () => {
    const s = session([{ id: 'cable-row', slot: 'A1', sets: [set(1, mins(0)), set(2, mins(3)), set(3, mins(40))] }]);
    const r = sessionRest(s);
    // 180 s of counted rest across a 40-minute span: the 37-minute absence is not rest.
    expect(r.restShare).toBe(0.08); // 180 s of 2400
  });
});

describe('ordered against actual', () => {
  const s = session([{ id: 'cable-row', slot: 'A1', sets: [set(1, mins(0)), set(2, mins(3)), set(3, mins(6))] }]);

  it('summarises by kind', () => {
    const within = restByKind([s]).find((r) => r.kind === 'withinExercise')!;
    expect(within.medianSec).toBe(180);
    expect(within.orderedMedianSec).toBe(150);
    expect(within.counted).toBe(2);
  });

  it('summarises one exercise, leaving the walk to the next one out', () => {
    const r = restForExercise([s], 'cable-row');
    expect(r.medianSec).toBe(180);
    expect(r.counted).toBe(2);
    expect(restForExercise([s], 'lat-pulldown').medianSec).toBeNull();
  });

  it('an unfinished session is not counted', () => {
    expect(restByKind([{ ...s, status: 'in_progress' }]).every((r) => r.counted === 0)).toBe(true);
  });
});

describe('the post-workout report (PB-5.9)', () => {
  it('carries today’s span, rest share and ordered-against-actual to Philip', async () => {
    const { contextText } = await import('./coach');
    const s = session([{ id: 'cable-row', slot: 'A1', sets: [set(1, mins(0)), set(2, mins(3)), set(3, mins(6))] }]);
    const text = contextText({
      session: s,
      phase: 'gain',
      tms: { squat: 130, bench: 85, rdl: 100, ohp: 57.5 },
      trainingDays: [1, 2, 3, 4, 5],
      budgetMin: 60,
      choices: {},
      unit: 'kg',
      name: (id: string): string => id,
    } as never);
    expect(text).toContain('Session ran 6 min');
    expect(text).toContain('rest between sets 3:00 against 2:30 ordered');
    expect(text).toContain('His budget is 60 min');
    // His voice: the report must never be turned into "rest less".
    expect(text).toContain('not a stopwatch');
  });

  it('says nothing about rest when no set carries a tick time', async () => {
    const { contextText } = await import('./coach');
    const s = session([{ id: 'cable-row', slot: 'A1', sets: [set(1, undefined), set(2, undefined)] }]);
    const text = contextText({ session: s, phase: 'gain', tms: {}, trainingDays: [1], choices: {}, unit: 'kg', name: (id: string): string => id } as never);
    expect(text).not.toContain('Session ran');
  });
});

describe('rest he cut short', () => {
  /** A set with the Story 37 field: `cut` seconds were still on the clock when he started anyway. */
  const cutSet = (order: number, doneAt: number, cut: number | undefined, restSec = 150) => {
    const s = set(order, doneAt, restSec);
    return { p: s.p, a: { ...s.a, ...(cut === undefined ? {} : { restCutSec: cut }) } };
  };

  it('counts the seconds he skipped, and how many sets carry the field', () => {
    const s = session([{ id: 'squat', slot: 'a1', sets: [cutSet(1, mins(0), 40), cutSet(2, mins(3), 0), cutSet(3, mins(6), 25)] }]);
    const c = restCut([s]);
    expect(c.skips).toBe(2);
    expect(c.cutSec).toBe(65);
    // The middle set let the clock run out: recorded, not a skip.
    expect(c.recorded).toBe(3);
  });

  it('separates a history with no field from one where he never skipped', () => {
    const old = session([{ id: 'squat', slot: 'a1', sets: [cutSet(1, mins(0), undefined), cutSet(2, mins(3), undefined)] }]);
    expect(restCut([old])).toMatchObject({ skips: 0, cutSec: 0, recorded: 0 });
    const kept = session([{ id: 'squat', slot: 'a1', sets: [cutSet(1, mins(0), 0), cutSet(2, mins(3), 0)] }]);
    expect(restCut([kept])).toMatchObject({ skips: 0, cutSec: 0, recorded: 2 });
  });

  it('infers a cut rest from the stamps where the field is missing', () => {
    // Ordered 150 s; he ticked the second set 60 s later, so 90 s went unused.
    const s = session([{ id: 'squat', slot: 'a1', sets: [set(1, mins(0)), set(2, mins(1)), set(3, mins(5))] }]);
    const c = restCut([s]);
    expect(c.derivedSkips).toBe(1);
    expect(c.derivedCutSec).toBe(90);
    // The 4-minute gap ran over the order, so it is not a cut.
    expect(c.skips).toBe(0);
  });

  it('reads low rather than high: a gap under the floor is dropped, not counted as a skip', () => {
    const s = session([{ id: 'squat', slot: 'a1', sets: [set(1, mins(0)), set(2, T0 + 5_000)] }]);
    expect(restCut([s]).derivedSkips).toBe(0);
  });

  it('ignores a session still in progress', () => {
    const s = { ...session([{ id: 'squat', slot: 'a1', sets: [cutSet(1, mins(0), 30), cutSet(2, mins(3), 30)] }]), status: 'in_progress' } as WorkoutSession;
    expect(restCut([s])).toMatchObject({ skips: 0, recorded: 0 });
  });
});
