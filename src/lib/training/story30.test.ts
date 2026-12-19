/**
 * Story 30 (D-053, PB-8.1 update): honest e1RM from his logged RIR. A deload never lowers the line, a logged
 * "5+" is a lower bound, and a logged RIR after earlier straight sets gets their fatigue added back.
 */
import { describe, expect, it } from 'vitest';
import type { ActualSet, WorkoutSession } from '../../db/types';
import { e1rmLogged, isLowerBoundRir, PB_EFFORT, PB_LOADS } from '../playbook/rules';
import type { Block, Week } from './program';
import { buildSession } from './session';
import { createSession, liftOf } from './sessionLog';
import { bestQualifyingSet, e1rmPoints } from './e1rmPoints';

const TMS = { squat: 130, bench: 85, rdl: 100, ohp: 57.5 };
let n = 0;
/** A done RDL day (day 3) with every work set as ordered; `edit` changes work set i. */
function rdlDay(block: Block, cycle: number, week: Week, date: string, edit: (a: ActualSet, i: number, last: boolean) => Partial<ActualSet> = () => ({})): WorkoutSession {
  const plan = buildSession({ cycle, week, day: 3, phase: 'gain', tms: TMS, effort: 'full' });
  const s = createSession(plan, `s30-${++n}`, date, 1_000 + n);
  const main = s.exercises.find((e) => e.slot === 'main')!;
  const work = main.prescription.filter((p) => p.kind !== 'warmup').map((p) => p.order);
  main.actual = main.actual.map((a) => {
    const p = main.prescription.find((x) => x.order === a.order)!;
    const i = work.indexOf(a.order);
    const base: ActualSet = { ...a, kg: p.kg, reps: p.repMin, done: true };
    return i < 0 ? base : { ...base, ...edit(base, i, i === work.length - 1) };
  });
  return { ...s, status: 'done', block, finishedAt: 2_000 + n, exercises: [main] };
}
const main = (s: WorkoutSession) => s.exercises.find((e) => e.slot === 'main')!;
const work = (s: WorkoutSession) => main(s).actual.filter((a) => main(s).prescription.find((p) => p.order === a.order)!.kind !== 'warmup');

describe('PB-8.1 update: fatigue from earlier straight sets', () => {
  it('set 4 of 4 with a logged RIR 2 reads like a fresh set; set 1 gets no correction', () => {
    const last = rdlDay('B', 2, 3, '2026-12-10', (_a, _i, isLast) => (isLast ? { rir: 2 } : {}));
    const kg = work(last).at(-1)!.kg!;
    const reps = work(last).at(-1)!.reps!;
    expect(bestQualifyingSet(main(last))!.e1rm).toBeCloseTo(kg * (1 + (reps + 2 + 3) / 30), 1);
    const first = rdlDay('B', 2, 3, '2026-12-10', (_a, i) => (i === 0 ? { rir: 2 } : {}));
    expect(bestQualifyingSet(main(first))!.e1rm).toBeCloseTo(kg * (1 + (reps + 2) / 30), 1);
  });
  it('the worked example: 77.5 kg × 6, set 4, logged RIR 2 → about 105.9 kg (98.2 fresh)', () => {
    expect(e1rmLogged(77.5, 6, 2, 3)!).toBeCloseTo(105.9, 1);
    expect(e1rmLogged(77.5, 6, 2, 0)!).toBeCloseTo(98.2, 1);
  });
  it(`the correction stops at ${PB_LOADS.e1rmFatigueCap} reps`, () => {
    expect(e1rmLogged(100, 5, 2, 6)).toBeCloseTo(100 * (1 + (5 + 2 + PB_LOADS.e1rmFatigueCap) / 30), 6);
  });
  it('the 12-rep cutoff is checked on what he did, before the correction', () => {
    expect(e1rmLogged(100, 8, 4, 3)).toBeCloseTo(100 * (1 + 15 / 30), 6); // raw 12 qualifies
    expect(e1rmLogged(100, 8, 5, 0)).toBeNull(); // raw 13 doesn't
  });
});

describe('PB-8.1 update: a logged "5+" is a lower bound', () => {
  it(`RIR ${PB_EFFORT.maxRir} is the lower-bound answer`, () => {
    expect(isLowerBoundRir(PB_EFFORT.maxRir)).toBe(true);
    expect(isLowerBoundRir(PB_EFFORT.maxRir - 1)).toBe(false);
  });
  it('counts only when it beats the last point', () => {
    const d = rdlDay('A', 1, 4, '2026-12-15', (_a, _i, isLast) => (isLast ? { rir: 5 } : {}));
    const kg = work(d).at(-1)!.kg!;
    const v = kg * (1 + (5 + 5) / 30);
    expect(bestQualifyingSet(main(d))).toBeNull(); // no line yet: a floor alone sets nothing
    expect(bestQualifyingSet(main(d), 98)).toBeNull(); // under the line: skipped
    expect(bestQualifyingSet(main(d), v - 5)!.e1rm).toBeCloseTo(v, 1); // above it: a real gain, it counts
  });
});

describe('PB-8.1 update: the deload never lowers the line', () => {
  it('a deload set under the last point is left out; one above it counts', () => {
    const b = rdlDay('B', 2, 3, '2026-12-10', (_a, _i, isLast) => (isLast ? { rir: 2 } : {}));
    const before = e1rmPoints([b], liftOf);
    expect(before).toHaveLength(1);
    const easy = rdlDay('B', 2, 4, '2026-12-16', (_a, _i, isLast) => (isLast ? { rir: 3 } : {}));
    expect(e1rmPoints([b, easy], liftOf)).toEqual(before);
    const strong = rdlDay('B', 2, 4, '2026-12-16', (_a, _i, isLast) => (isLast ? { kg: 95, reps: 5, rir: 2 } : {}));
    const pts = e1rmPoints([b, strong], liftOf);
    expect(pts).toHaveLength(2);
    expect(pts[1]!.e1rmKg).toBeGreaterThan(pts[0]!.e1rmKg);
  });
  it('the reported dip: deload 62.5 × 5 at "5+" after a ~98 kg week no longer shows ~83 kg', () => {
    const b = rdlDay('B', 2, 3, '2026-12-10', (_a, _i, isLast) => (isLast ? { rir: 2 } : {}));
    const deload = rdlDay('B', 2, 4, '2026-12-16', (_a, _i, isLast) => (isLast ? { kg: 62.5, reps: 5, rir: 5 } : {}));
    const pts = e1rmPoints([b, deload], liftOf);
    expect(pts).toHaveLength(1);
    expect(pts[0]!.date).toBe('2026-12-10');
  });
});
