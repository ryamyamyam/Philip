/**
 * Story 31 (D-054, PB-8.7): the record line. Starts at his PR, grows by the research rate for his training age
 * × the share of planned sets done, the same in any energy balance; hard sets lift it; it only drops for a reason.
 */
import { describe, expect, it } from 'vitest';
import type { ActualSet, WorkoutSession } from '../../db/types';
import { PB_LOADS, PB_STRENGTH, trainingYearsOn, weeklyGainPct } from '../playbook/rules';
import type { Block, Week } from './program';
import { buildSession } from './session';
import { createSession, liftOf } from './sessionLog';
import { combinedRecordDate, hardSetE1rm, recordDate, recordLine, tmStepsFor } from './recordLine';
import { withCycleTms } from './progress';
import { setsBefore } from './e1rmPoints';

const TMS = { squat: 130, bench: 85, rdl: 100, ohp: 57.5 };
let n = 0;
function rdlDay(block: Block, week: Week, date: string, edit: (a: ActualSet, i: number, last: boolean) => Partial<ActualSet> = () => ({})): WorkoutSession {
  const plan = buildSession({ cycle: 1, week, day: 3, phase: 'gain', tms: TMS, effort: 'full' });
  const s = createSession(plan, `s31-${++n}`, date, 1_000 + n);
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
const START = { date: '2026-11-07', oneRmKg: 115.6 };
const line = (sessions: WorkoutSession[], profile: { trainingYears?: number | null; trainingStart?: string | null } | null = { trainingYears: 2 }, prs = [] as { date: string; oneRmKg: number }[]) =>
  recordLine({ lift: 'rdl', sessions, liftOf, start: START, prs, profile });
const fiveLeft = (_a: ActualSet, _i: number, last: boolean) => (last ? { rir: 5 } : {});

describe('PB-8.7 constants are cited research', () => {
  it('year one 10 %, later 1.1 % a year, no energy multiplier, 5 % noise, 21 days, 2 % a week', () => {
    expect(PB_STRENGTH.yearOneGainPct).toBe(10);
    expect(PB_STRENGTH.laterGainPctPerYear).toBe(1.1);
    expect(PB_STRENGTH.energyMultiplier).toBe(1);
    expect(PB_STRENGTH.noisePct).toBe(5);
    expect(PB_STRENGTH.detrainAfterDays).toBe(21);
    expect(PB_STRENGTH.detrainPctPerWeek).toBe(2);
  });
});

describe('PB-8.7: the line', () => {
  it('a light 5+ week still gets a grey point, and the line never goes under the PR', () => {
    const dates = ['2026-11-10', '2026-11-17', '2026-11-24', '2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22', '2026-12-29'];
    const pts = line(dates.map((d) => rdlDay('A', 1, d, fiveLeft)));
    expect(pts.map((p) => p.source)).toEqual(['start', ...dates.map(() => 'model')]);
    for (let i = 1; i < pts.length; i++) expect(pts[i]!.kg).toBeGreaterThanOrEqual(pts[i - 1]!.kg);
    expect(pts.at(-1)!.kg).toBeGreaterThan(START.oneRmKg);
  });
  it('a full week steps by the later rate at 1-3 years, the year-one rate under a year', () => {
    const later = line([rdlDay('A', 1, '2026-11-10', fiveLeft)]).at(-1)!.kg;
    expect(later).toBeCloseTo(Math.round(START.oneRmKg * (1 + weeklyGainPct(2) / 100) * 10) / 10, 1);
    const young = line([rdlDay('A', 1, '2026-11-10', fiveLeft)], { trainingYears: 0.5 }).at(-1)!.kg;
    expect(young).toBeCloseTo(Math.round(START.oneRmKg * (1 + 10 / 52 / 100) * 10) / 10, 1);
  });
  it('a training start date drives the training age', () => {
    expect(trainingYearsOn({ trainingStart: '2025-12-20' }, '2026-12-20')).toBeCloseTo(1, 2);
    expect(trainingYearsOn({ trainingYears: 2 }, '2027-11-07', '2026-11-07')).toBeCloseTo(3, 2);
    expect(trainingYearsOn({ trainingYears: null }, '2026-12-20')).toBeNull();
    expect(weeklyGainPct(null)).toBeCloseTo(1.1 / 52, 6);
  });
  it('3 of 5 sets gives 60 % of the step; skipping the lift gives none', () => {
    const part = rdlDay('A', 1, '2026-11-10', (_a, i) => (i >= 3 ? { done: false } : i === 2 ? { rir: 5 } : {}));
    const ex = part.exercises[0]!;
    const planned = ex.prescription.filter((p) => p.kind !== 'warmup').length;
    const pts = line([part]);
    const why = pts.at(-1)!.why;
    expect(why.kind === 'model' && why.done).toBe(3);
    expect(why.kind === 'model' && why.planned).toBe(planned);
  });
  it('a hard set above the line lifts it; a jump over 5 % waits for a second session', () => {
    const near = rdlDay('C', 1, '2026-11-10', (_a, _i, last) => (last ? { kg: 100, reps: 3, rir: 2 } : {}));
    const v = hardSetE1rm(near.exercises[0]!)!.e1rm;
    const pts = line([near]);
    expect(pts.at(-1)!.kg).toBeCloseTo(Math.max(v, START.oneRmKg * (1 + weeklyGainPct(2) / 100)), 0);
    const big = (d: string) => rdlDay('C', 1, d, (_a, _i, last) => (last ? { kg: 120, reps: 3, rir: 1 } : {}));
    const one = line([big('2026-11-10')]).at(-1)!.kg;
    expect(one).toBeLessThan(125); // waits
    const two = line([big('2026-11-10'), big('2026-11-17')]).at(-1)!.kg;
    expect(two).toBeGreaterThan(125); // confirmed
  });
  it('drops only with a reason: two low sessions, or more than 21 days away', () => {
    const lowDay = (d: string) => rdlDay('C', 1, d, (_a, _i, last) => (last ? { kg: 80, reps: 3, rir: 0 } : {}));
    const one = line([lowDay('2026-11-10')]);
    expect(one.at(-1)!.kg).toBeGreaterThanOrEqual(START.oneRmKg);
    const two = line([lowDay('2026-11-10'), lowDay('2026-11-17')]);
    expect(two.at(-1)!.why.kind).toBe('low');
    const away = line([rdlDay('A', 1, '2026-11-10', fiveLeft), rdlDay('A', 2, '2026-12-08', fiveLeft)]);
    expect(away.at(-1)!.why.kind).toBe('away'); // 28 days: one week past 21 → −2 %, then the week's step
    const before = away[1]!.kg;
    expect(away.at(-1)!.kg).toBeCloseTo(Math.round(before * 0.98 * (1 + weeklyGainPct(2) / 100) * 10) / 10, 0);
  });
  it('ordered 5+ but logged 0 is a possible slip: no evidence', () => {
    // Set 1 is ordered at 5 or more left; he logged 0.
    const slip = rdlDay('A', 1, '2026-11-10', (_a, i) => (i === 0 ? { rir: 0 } : {}));
    const plain = rdlDay('A', 1, '2026-11-10');
    expect(hardSetE1rm(slip.exercises[0]!)).toEqual(hardSetE1rm(plain.exercises[0]!)); // only the + set counts
  });
  it('a logged PR is a green point, even when it is lower (a real test)', () => {
    const pts = line([rdlDay('A', 1, '2026-11-10', fiveLeft)], { trainingYears: 2 }, [{ date: '2026-11-20', oneRmKg: 120 }]);
    expect(pts.at(-1)).toMatchObject({ source: 'logged', kg: 120 });
  });
});

describe('Story 31: fatigue counts within lb rounding', () => {
  it('72.2 and 72.7 kg straight sets are the same load', () => {
    const d = rdlDay('A', 1, '2026-11-10', (_a, i) => ({ kg: i % 2 ? 72.7 : 72.2 }));
    const ex = d.exercises[0]!;
    const last = ex.actual.filter((a) => ex.prescription.find((p) => p.order === a.order)!.kind !== 'warmup').at(-1)!;
    expect(setsBefore(ex, last.order, last.kg!)).toBeGreaterThan(0);
    expect(PB_LOADS.sameLoadShare).toBe(0.025);
  });
});

describe('PB-8.7: only firm sets lower the line', () => {
  it('a + set done at exactly its target reps (no logged RIR) never drops it', () => {
    const atTarget = (d: string) => rdlDay('A', 1, d);
    const pts = line([atTarget('2026-11-10'), atTarget('2026-11-17'), atTarget('2026-11-24')]);
    for (let i = 1; i < pts.length; i++) expect(pts[i]!.kg).toBeGreaterThanOrEqual(pts[i - 1]!.kg);
  });
});

describe('Story 31: backups keep logged PRs (optional field)', () => {
  it('program.loggedPrs round-trips; a bad entry is refused', async () => {
    const { program } = await import('./backup/program');
    const base = { id: 'me', startedAt: 1, bar: { barKg: 20, plateUnit: 'kg', plates: [20, 10] }, weightUnit: 'kg', unavailableEquipment: [], currentCycle: 1, createdAt: 1, updatedAt: 1 };
    const pr = { id: 'p1', date: '2026-12-20', lift: 'rdl', kg: 110, reps: 2, oneRmKg: 117.3, createdAt: 5 };
    expect(program({ ...base, loggedPrs: [pr] })!.loggedPrs).toEqual([pr]);
    expect(program(base)!.loggedPrs).toBeUndefined();
    expect(() => program({ ...base, loggedPrs: [{ ...pr, date: 'soon' }] })).toThrow();
  });
});

describe('Story 31.2: the record follows earned training-max steps', () => {
  it('a TM step after a hit cycle lifts the line to the 1RM it implies (TM / 0.9); never lowers it', () => {
    const pts = recordLine({ lift: 'rdl', sessions: [rdlDay('B', 1, '2026-12-05', fiveLeft)], liftOf, start: START, prs: [], profile: { trainingYears: 5 }, tmSteps: [{ date: '2026-12-01', oneRmKg: 117.8, tmKg: 106 }] });
    const step = pts.find((p) => p.why.kind === 'tm')!;
    expect(step).toMatchObject({ date: '2026-12-01', kg: 117.8 });
    expect(pts.at(-1)!.kg).toBeGreaterThanOrEqual(117.8);
    const lower = recordLine({ lift: 'rdl', sessions: [], liftOf, start: START, prs: [], profile: null, tmSteps: [{ date: '2026-12-01', oneRmKg: 100, tmKg: 90 }] });
    expect(lower.every((p) => p.kg >= START.oneRmKg)).toBe(true);
  });
  it('tmStepsFor keeps only cycle rows that went up', () => {
    const rows = [
      // Local times: the step's date is the day on his own clock (`toYmd`). 6 AM UTC was still Nov 30 in the US.
      { lift: 'rdl' as const, tmKg: 99, reason: 'setup' as const, effectiveCycle: 1, createdAt: new Date(2026, 10, 7).getTime() },
      { lift: 'rdl' as const, tmKg: 104, reason: 'cycle' as const, effectiveCycle: 2, createdAt: new Date(2026, 11, 1, 6).getTime() },
      { lift: 'rdl' as const, tmKg: 104, reason: 'unrated' as const, effectiveCycle: 3, createdAt: new Date(2026, 11, 29, 6).getTime() },
    ];
    expect(tmStepsFor('rdl', rows)).toEqual([{ date: '2026-12-01', oneRmKg: 115.6, tmKg: 104 }]);
  });
  it('the strength date: when the record reaches the target at the planned pace', () => {
    const last = { date: '2026-12-01', kg: 115, source: 'model' as const, why: { kind: 'start' as const } };
    expect(recordDate(last, { target: 120, perWeek: 1 })).toEqual({ kind: 'date', date: '2027-01-05' });
    expect(recordDate(last, { target: 110, perWeek: 1 })).toEqual({ kind: 'reached' });
    expect(combinedRecordDate([{ kind: 'date', date: '2027-01-05' }, { kind: 'date', date: '2027-02-01' }, { kind: 'reached' }])).toEqual({ kind: 'date', date: '2027-02-01' });
  });
  it('cycle 1 stored with 0 training maxes reads them from tmHistory', () => {
    const cyc = [{ index: 1, tms: { squat: 0, bench: 0, rdl: 0, ohp: 0 } }, { index: 2, tms: { squat: 130, bench: 85, rdl: 100, ohp: 57.5 } }];
    const tm = (['squat', 'bench', 'rdl', 'ohp'] as const).map((l, i) => ({ lift: l, tmKg: [125, 82.5, 95, 55][i]!, reason: 'setup' as const, effectiveCycle: 1, createdAt: 1 }));
    const out = withCycleTms(cyc, tm);
    expect(out[0]!.tms).toEqual({ squat: 125, bench: 82.5, rdl: 95, ohp: 55 });
    expect(out[1]).toBe(cyc[1]);
  });
});
