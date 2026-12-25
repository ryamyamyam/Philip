/**
 * Story 25 (D-048): honest main-lift effort (PB-4.11), logged reps in reserve (PB-4.12) and a training max
 * that can step in every block (PB-4.13). Covers all four blocks, legacy cycles, re-entry after a break,
 * e1RM, hard sets, Focus counts and backups.
 */
import { describe, expect, it } from 'vitest';
import type { ActualSet, CycleRecord, SessionExercise, TmRecord, WorkoutSession } from '../../db/types';
import { estRir, isHardRir, orderRir, PB_EFFORT, shareForRir } from '../playbook/rules';
import { actualRir } from '../playbook/effort';
import {
  cycleOutcome,
  derivedRir,
  effortForNewCycle,
  effortOf,
  EFFORT_TARGETS,
  nextTm,
  nextTmBanked,
  tooHardForOrder,
  PB_PROGRESS,
  workSets,
  type Block,
  type EffortMode,
  type LiftId,
  type LoggedMainSet,
  type Week,
} from './program';
import { buildSession } from './session';
import { createSession, exerciseEfforts, hardSets } from './sessionLog';
import { cycleOutcomes } from './progress';
import { progressionFor } from './nextCycle';
import { bestQualifyingE1rm, bestQualifyingSet, e1rmPoints } from './e1rmPoints';
import { liftOf } from './sessionLog';
import { applyReentry } from './breaks';
import { hardWeek, planBlock } from './focus';
import { parseTraining } from './trainingBackup';

const BLOCKS: Block[] = ['A', 'B', 'C', 'D'];
const LIFTS_ALL: LiftId[] = ['squat', 'bench', 'rdl', 'ohp'];
const MODES: EffortMode[] = ['legacy', 'phaseIn', 'full'];
const TMS = { squat: 130, bench: 85, rdl: 100, ohp: 57.5 };
const variantOf = (b: Block) => (b === 'D' ? PB_EFFORT.controlShare : 1);
const floor2 = (x: number) => Math.floor(x * 100 + 1e-9) / 100;

describe('PB-4.11: every main-lift order is internally consistent', () => {
  it(`no non-+ work set differs from the load's estimated RIR by more than ${PB_EFFORT.tolerance} (all blocks, weeks, lifts, tables)`, () => {
    for (const b of BLOCKS) for (const w of [1, 2, 3, 4] as Week[]) for (const l of LIFTS_ALL) for (const m of MODES) {
      const sets = workSets(b, w, l, m);
      sets.forEach((s, i) => {
        // Documented exception: a + set's RIR is where to stop going for reps, not a prediction at the minimum reps.
        if (s.kind === 'amrap') return;
        const variant = w === 4 ? 1 : variantOf(b);
        const est = Math.min(PB_EFFORT.maxRir, estRir(s.pct, s.reps, i, variant));
        expect(Math.abs(s.rir - est), `${b} w${w} ${l} ${m} set ${i + 1}`).toBeLessThanOrEqual(PB_EFFORT.tolerance);
      });
    }
  });
  it('the corrected tables re-derive from their stated targets (rounded down to 0.01 TM)', () => {
    const t = EFFORT_TARGETS;
    const reps = { B: [8, 7, 6], C: [5, 3, 2], Crdl: [5, 4, 3], back: [5, 4, 3], D: [5, 4, 3] };
    for (const w of [1, 2, 3] as const) {
      const i = w - 1;
      const sets = (n: number) => n - 1;
      expect(workSets('B', w, 'squat')[0]!.pct).toBe(floor2(shareForRir(reps.B[i]!, t.B.lastRir[i]! + sets(t.B.sets))));
      expect(workSets('B', w, 'rdl')[0]!.pct).toBe(floor2(shareForRir(reps.B[i]!, t.B.lastRirRdl[i]! + sets(t.B.sets))));
      expect(workSets('C', w, 'bench')[0]!.pct).toBe(floor2(shareForRir(reps.C[i]!, t.Ctop.rir)));
      expect(workSets('C', w, 'rdl')[0]!.pct).toBe(floor2(shareForRir(reps.Crdl[i]!, t.Ctop.rirRdl)));
      expect(workSets('C', w, 'squat')[1]!.pct).toBe(floor2(shareForRir(reps.back[i]!, t.Cback.lastRir + t.Cback.sets)));
      expect(workSets('D', w, 'ohp')[0]!.pct).toBe(floor2(shareForRir(reps.D[i]!, t.D.lastRir + sets(t.D.sets), PB_EFFORT.controlShare)));
    }
  });
  it('the corrected blocks land where they are meant to: B and C hard, D a lighter technique block, RDL never under 2 RIR', () => {
    for (const w of [1, 2, 3] as const) {
      const b = workSets('B', w, 'squat');
      expect(b.at(-1)!.rir).toBeGreaterThanOrEqual(1);
      expect(b.at(-1)!.rir).toBeLessThanOrEqual(2);
      expect(b.filter((s) => isHardRir(s.rir)).length).toBeGreaterThanOrEqual(3);
      const c = workSets('C', w, 'bench');
      expect(c[0]!.kind).toBe('top');
      expect(c[0]!.rir).toBe(2);
      expect(c.at(-1)!.rir).toBe(2);
      const d = workSets('D', w, 'squat');
      expect(d.at(-1)!.rir).toBe(3);
      expect(d.filter((s) => isHardRir(s.rir)).length).toBe(2);
      for (const bl of BLOCKS) for (const s of workSets(bl, w, 'rdl')) expect(s.rir).toBeGreaterThanOrEqual(PB_EFFORT.rdlMinRir);
    }
  });
  it('Block A keeps its loads and + sets; its lighter sets now say 5+ instead of RIR 3', () => {
    const a = workSets('A', 1, 'squat');
    expect(a.map((s) => [s.pct, s.reps, s.kind, s.rir])).toEqual([
      [0.65, 5, 'main', 5],
      [0.75, 5, 'main', 5],
      [0.85, 5, 'amrap', 1],
    ]);
    expect(workSets('A', 3, 'rdl').at(-1)).toMatchObject({ pct: 0.875, kind: 'amrap', rir: 2 });
  });
  it('the deload stays 40/50/60 × 5, labelled 5+ and never hard', () => {
    for (const b of BLOCKS) {
      const d = workSets(b, 4, 'bench');
      expect(d.map((s) => [s.pct, s.reps, s.rir])).toEqual([[0.4, 5, 5], [0.5, 5, 5], [0.6, 5, 5]]);
      expect(d.some((s) => isHardRir(s.rir) || s.rated)).toBe(false);
    }
  });
  it('legacy cycles keep their loads but get honest labels (B week 1 at 65 % TM is 5+, not 2)', () => {
    const b = workSets('B', 1, 'squat', 'legacy');
    expect(b.every((s) => s.pct === 0.65 && s.rir === 5)).toBe(true);
  });
  it('phase-in goes half the way, so no load jumps more than 7 points of TM in one cycle', () => {
    for (const bl of ['B', 'C', 'D'] as const) for (const w of [1, 2, 3] as const) for (const l of LIFTS_ALL) {
      const legacy = workSets(bl, w, l, 'legacy');
      const phase = workSets(bl, w, l, 'phaseIn');
      const full = workSets(bl, w, l, 'full');
      legacy.forEach((s, i) => {
        expect(phase[i]!.pct - s.pct).toBeLessThanOrEqual(0.07);
        expect(full[i]!.pct - phase[i]!.pct).toBeLessThanOrEqual(0.07);
        expect(phase[i]!.pct).toBeGreaterThanOrEqual(s.pct);
      });
    }
    expect(workSets('B', 1, 'squat', 'phaseIn')[0]!.pct).toBe(0.71);
  });
  it('derivedRir counts fatigue: four straight sets of B week 1 read 5, 4, 3, 2', () => {
    expect(workSets('B', 1, 'bench').map((s) => s.rir)).toEqual([5, 4, 3, 2]);
    expect(derivedRir(0.77, 8, 0)).toBe(5);
    expect(orderRir(9.4)).toBe(5);
    expect(orderRir(-1)).toBe(0);
  });
  it('only the last work set of B and D is rated', () => {
    for (const bl of BLOCKS) {
      const rated = workSets(bl, 1, 'squat').map((s) => !!s.rated);
      expect(rated).toEqual(bl === 'B' || bl === 'D' ? [false, false, false, true] : rated.map(() => false));
    }
  });
});

describe('PB-4.11: which table a cycle uses', () => {
  it('a cycle stored before Story 25 runs legacy; the first new cycle of each block phases in, later ones run full', () => {
    expect(effortOf(null)).toBe('legacy');
    expect(effortOf({})).toBe('legacy');
    expect(effortOf({ effort: 'full' })).toBe('full');
    const old = [{ index: 1, block: 'A' as Block }, { index: 2, block: 'B' as Block }];
    expect(effortForNewCycle(old, 'C', 3)).toBe('phaseIn');
    expect(effortForNewCycle([...old, { index: 3, block: 'C' as Block, effort: 'phaseIn' as const }], 'C', 7)).toBe('full');
    expect(effortForNewCycle([...old, { index: 3, block: 'C' as Block, effort: 'phaseIn' as const }], 'B', 6)).toBe('phaseIn');
  });
  it('sessions build from the cycle’s table and carry the rated flag', () => {
    const legacy = buildSession({ cycle: 2, week: 1, day: 1, phase: 'gain', tms: TMS, effort: 'legacy' }).exercises[0]!;
    const full = buildSession({ cycle: 2, week: 1, day: 1, phase: 'gain', tms: TMS }).exercises[0]!;
    const work = (e: typeof full) => e.prescription.filter((p) => p.kind !== 'warmup');
    expect(work(legacy)[0]!.pct).toBe(0.65);
    expect(work(full)[0]!.pct).toBe(0.77);
    expect(work(full)[0]!.kg!).toBeGreaterThan(work(legacy)[0]!.kg!);
    expect(work(full).at(-1)!.rated).toBe(true);
    expect(work(full).slice(0, -1).some((p) => p.rated)).toBe(false);
  });
});

/* ---------------- Logged sessions ---------------- */

let n = 0;
/** A done session for one main-lift day, with every work set done as ordered unless `edit` says otherwise. */
function doneDay(block: Block, cycle: number, week: Week, day: 1 | 2 | 3 | 4, effort: EffortMode, edit: (a: ActualSet, i: number, last: boolean) => Partial<ActualSet> = () => ({})): WorkoutSession {
  const plan = buildSession({ cycle, week, day, phase: 'gain', tms: TMS, effort });
  const s = createSession(plan, `s${++n}`, `2026-12-${String((n % 28) + 1).padStart(2, '0')}`, 1_000 + n);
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
const mainOf = (s: WorkoutSession): SessionExercise => s.exercises.find((e) => e.slot === 'main')!;

describe('PB-4.13: the training max can step in every block', () => {
  const set = (extra: Partial<LoggedMainSet>): LoggedMainSet => ({ kind: 'main', targetReps: 8, actualReps: 8, done: true, pain: false, orderedRir: 2, ...extra });
  it(`B and D: rated sets with his logged RIR hit; Story 31.2: ${PB_PROGRESS.minRated} full-rep rated sets hit even without RIR; one alone → unrated`, () => {
    expect(cycleOutcome([set({ rated: true, rir: 2 }), set({ rated: true, rir: 3 })])).toBe('hit');
    expect(cycleOutcome([set({ rated: true, rir: 2 }), set({ rated: true })])).toBe('hit');
    expect(cycleOutcome([set({ rated: true }), set({ rated: true })])).toBe('hit');
    expect(cycleOutcome([set({ rated: true })])).toBe('unrated');
    expect(cycleOutcome([set({})])).toBe('none'); // no deciding set at all
  });
  it('Story 37: a deciding set that met its reps is never a miss, however hard it felt', () => {
    // Story 25 called these misses. On the legacy loads (light sets ordered at "leave 5+") that read his
    // honest "nothing left" as proof the plan was too heavy, and punished him for logging RIR at all.
    expect(cycleOutcome([set({ rated: true, rir: 0 }), set({ rated: true, rir: 2 })])).toBe('hit');
    expect(cycleOutcome([set({ rated: true, rir: 1 }), set({ rated: true, rir: 1 })])).toBe('hit');
    expect(cycleOutcome([set({ rated: true, rir: 5, orderedRir: 2 }), set({ rated: true, rir: 4 })])).toBe('hit');
    expect(cycleOutcome([set({ kind: 'top', rir: 0, orderedRir: 2, targetReps: 5, actualReps: 5 })])).toBe('hit');
    expect(cycleOutcome([set({ rated: true, rir: 1, orderedRir: 5 }), set({ rated: true, rir: 3, orderedRir: 5 })])).toBe('hit');
    // Short of its reps is still a miss, ground out or not: that part of PB-4.13 stands.
    expect(cycleOutcome([set({ rated: true, rir: 0, targetReps: 8, actualReps: 6 }), set({ rated: true, rir: 2 })])).toBe('miss');
    expect(cycleOutcome([set({ kind: 'top', targetReps: 5, actualReps: 3 })])).toBe('miss');
    // The effort read still sees it: the set is marked hard even though the cycle is not a miss.
    expect(tooHardForOrder(set({ rated: true, rir: 0, orderedRir: 5 }))).toBe(true);
  });
  it('a + set taken to failure is still a hit; reps short is a miss; pain wins', () => {
    expect(cycleOutcome([set({ kind: 'amrap', targetReps: 5, actualReps: 7, rir: 0, orderedRir: 1 })])).toBe('hit');
    expect(cycleOutcome([set({ kind: 'amrap', targetReps: 5, actualReps: 4 })])).toBe('miss');
    expect(cycleOutcome([set({ rated: true, actualReps: 6, rir: 3 }), set({ rated: true, rir: 3 })])).toBe('miss');
    expect(cycleOutcome([set({ rated: true, rir: 2, pain: true }), set({ rated: true, rir: 2 })])).toBe('pain');
  });
  it('nextTm: unrated holds, hit takes exactly one phase step, the second miss resets to 90 %', () => {
    expect(nextTm(140, 'squat', 'gain', 'unrated', false)).toEqual({ tmKg: 140, reason: 'unrated' }); // Story 29: says why
    expect(nextTm(140, 'squat', 'gain', 'hit', false)).toEqual({ tmKg: 145, reason: 'cycle' });
    expect(nextTm(92.5, 'bench', 'lose', 'hit', false)).toEqual({ tmKg: 92.5, reason: 'cycle' });
    expect(nextTm(140, 'squat', 'gain', 'miss', true)).toEqual({ tmKg: 126, reason: 'miss' });
  });
  it('from real logs: Block B steps with logged RIR, and (Story 31.2) on full reps without it; one session alone holds', () => {
    const rated = [1, 2, 3].map((w) => doneDay('B', 2, w as Week, 1, 'full', (_a, _i, last) => (last ? { rir: 2 } : {})));
    expect(cycleOutcomes(rated, 2).squat).toBe('hit');
    const fullReps = [1, 2, 3].map((w) => doneDay('B', 2, w as Week, 1, 'full'));
    expect(cycleOutcomes(fullReps, 2).squat).toBe('hit');
    const unrated = [doneDay('B', 2, 1, 1, 'full')];
    expect(cycleOutcomes(unrated, 2).squat).toBe('unrated');
    const tm: TmRecord[] = [{ lift: 'squat', tmKg: 140, effectiveCycle: 2, reason: 'cycle', createdAt: 1 }];
    const cycle = { index: 2, phase: 'gain' } as Pick<CycleRecord, 'index' | 'phase'>;
    // Story 37: 2.5 % of 140 is 3.5 kg earned, and the training max rises by one 2.5 kg step with 1 kg banked.
    expect(progressionFor(tm, rated, cycle, 3).rows[0]).toMatchObject({ lift: 'squat', fromKg: 140, tmKg: 142.5, outcome: 'hit', earnedKg: 3.5, bankKg: 1 });
    expect(progressionFor(tm, unrated, cycle, 3).rows[0]).toMatchObject({ fromKg: 140, tmKg: 140, outcome: 'unrated', reason: 'unrated', earnedKg: 0 });
  });
  it('Story 29 (item 1) + 31.2: all sets done, no RIR → hit on full reps; rating two in the briefing → hit too', () => {
    const tm: TmRecord[] = [{ lift: 'squat', tmKg: 140, effectiveCycle: 2, reason: 'cycle', createdAt: 1 }];
    const cycle = { index: 2, phase: 'gain' } as Pick<CycleRecord, 'index' | 'phase'>;
    const logs = [1, 2, 3].map((w) => doneDay('B', 2, w as Week, 1, 'full'));
    expect(logs.every((s) => mainOf(s).actual.every((a) => a.done))).toBe(true);
    expect(cycleOutcomes(logs, 2).squat).toBe('hit');
    expect(nextTm(140, 'squat', 'gain', cycleOutcomes(logs, 2).squat, false)).toEqual({ tmKg: 145, reason: 'cycle' }); // the flat rule, still what `nextTm` alone says
    expect(nextTmBanked(140, 'squat', 'gain', 'hit', false, 'full', 0)).toEqual({ tmKg: 142.5, reason: 'cycle', bankKg: 1, earnedKg: 3.5 });
    // The briefing writes his RIR on the rated set of two sessions (as StartCycleView does).
    const rate = (s: WorkoutSession, rir: number): WorkoutSession => {
      const m = mainOf(s);
      const order = m.prescription.find((p) => p.rated)!.order;
      return { ...s, exercises: s.exercises.map((e) => (e === m ? { ...e, actual: e.actual.map((a) => (a.order === order ? { ...a, rir } : a)) } : e)) };
    };
    const rated = [rate(logs[0]!, 2), rate(logs[1]!, 3), logs[2]!];
    expect(cycleOutcomes(rated, 2).squat).toBe('hit');
    expect(progressionFor(tm, rated, cycle, 3).rows[0]).toMatchObject({ fromKg: 140, tmKg: 142.5, outcome: 'hit', reason: 'cycle' });
  });
  it('Blocks A and C still progress from their + and top sets without any logged RIR', () => {
    const a = [1, 2, 3].map((w) => doneDay('A', 1, w as Week, 1, 'full'));
    expect(cycleOutcomes(a, 1).squat).toBe('hit');
    const c = [1, 2, 3].map((w) => doneDay('C', 3, w as Week, 1, 'full'));
    expect(cycleOutcomes(c, 3).squat).toBe('hit');
    // Story 37: grinding the top set out at RIR 0 while still making its reps is no longer a miss.
    const cHard = [1, 2, 3].map((w) => doneDay('C', 3, w as Week, 1, 'full', (_a, i) => (i === 0 ? { rir: 0 } : {})));
    expect(cycleOutcomes(cHard, 3).squat).toBe('hit');
    const cShort = [1, 2, 3].map((w) => doneDay('C', 3, w as Week, 1, 'full', (a, i) => (i === 0 ? { rir: 0, reps: Math.max(1, (a.reps ?? 5) - 2) } : {})));
    expect(cycleOutcomes(cShort, 3).squat).toBe('miss');
  });
  it('Block D (control variants) uses its rated set too', () => {
    const d = [1, 2, 3].map((w) => doneDay('D', 4, w as Week, 1, 'full', (_a, _i, last) => (last ? { rir: 3 } : {})));
    expect(mainOf(d[0]!).exerciseId).toBe('pause-squat');
    expect(cycleOutcomes(d, 4).squat).toBe('hit');
  });
  it('the deload never decides anything', () => {
    const deload = doneDay('B', 2, 4, 1, 'full', () => ({ rir: 5 }));
    expect(cycleOutcomes([deload], 2).squat).toBe('none');
  });
});

describe('PB-4.12: logged RIR wins, history stays usable', () => {
  it('actualRir uses his number, else the order (never written back into the log)', () => {
    const p = { rir: 2, targetReps: 8, repMin: 8, kind: 'main' as const };
    expect(actualRir(p, { reps: 8, rir: 4 })).toBe(4);
    expect(actualRir(p, { reps: 8 })).toBe(2);
  });
  it('old logs: a legacy "RIR 2" set at 65 % TM is estimated as easy (5+), not hard', () => {
    const legacy = mainOf(doneDay('B', 2, 1, 1, 'legacy'));
    // What an old session looked like: the order still said RIR 2.
    const old = { ...legacy, prescription: legacy.prescription.map((p) => (p.kind === 'warmup' ? p : { ...p, rir: 2 })) };
    const e = exerciseEfforts(old);
    expect(e.every((x) => x.source === 'estimated' && x.rir === 5 && !x.hard)).toBe(true);
    expect(hardSets(old)).toBe(0);
    expect(old.actual.some((a) => a.rir !== undefined)).toBe(false); // nothing reinterpreted as measured
  });
  it('a logged RIR is measured, overrides the estimate, and makes the set count', () => {
    const ex = mainOf(doneDay('B', 2, 1, 1, 'legacy', (_a, _i, last) => (last ? { rir: 1 } : {})));
    const e = exerciseEfforts(ex);
    expect(e.at(-1)).toMatchObject({ rir: 1, source: 'logged', hard: true });
    expect(hardSets(ex)).toBe(1);
  });
  it('corrected Block B counts 3 of 4 sets as hard; the drop-off rule still applies', () => {
    const ex = mainOf(doneDay('B', 2, 1, 1, 'full'));
    expect(hardSets(ex)).toBe(3);
    const dropped = mainOf(doneDay('B', 2, 1, 1, 'full', (_a, i) => (i === 3 ? { reps: 4 } : {})));
    expect(hardSets(dropped)).toBe(2);
  });
});

describe('e1RM charts (PB-8.1 with PB-4.12)', () => {
  it('easy sets labelled RIR 2 no longer drag the line down; a logged RIR qualifies and is marked measured', () => {
    const legacy = mainOf(doneDay('B', 2, 1, 1, 'legacy'));
    const old = { ...legacy, prescription: legacy.prescription.map((p) => (p.kind === 'warmup' ? p : { ...p, rir: 2 })) };
    expect(bestQualifyingE1rm(old)).toBeNull();
    const logged = { ...old, actual: old.actual.map((a, i, all) => (i === all.length - 1 ? { ...a, rir: 3 } : a)) };
    const q = bestQualifyingSet(logged)!;
    expect(q.measured).toBe(true);
    const last = logged.actual.at(-1)!;
    // Story 30 (D-053): set 4 of 4 straight sets gets the 3 earlier sets' fatigue added back.
    expect(q.e1rm).toBeCloseTo(last.kg! * (1 + (last.reps! + 3 + 3) / 30), 0);
  });
  it('+ sets keep counting without a logged RIR; points carry the measured flag only when logged', () => {
    const a = doneDay('A', 1, 1, 1, 'full', (_a, i) => (i === 2 ? { reps: 8 } : {}));
    const pts = e1rmPoints([a], liftOf);
    expect(pts).toHaveLength(1);
    expect(pts[0]!.measured).toBeUndefined();
    const b = doneDay('B', 2, 1, 1, 'full', (_a, _i, last) => (last ? { rir: 2 } : {}));
    expect(e1rmPoints([b], liftOf)[0]!.measured).toBe(true);
  });
});

describe('Focus counts only hard main-lift sets', () => {
  it('planner: Block A counts its + set only, B three of four, D two of four', () => {
    const ctx = { phase: 'gain' as const, daysPerWeek: 4, budgetMin: 999 };
    // Before any focus, the week's quad count = squat hard sets + the menu's quad slots; B's squat adds 2 over A's.
    const quads = (b: Block) => planBlock({}, b, ctx).before.sets.quads;
    const menuQuads = (b: Block) => quads(b) - workSets(b, 1, 'squat').filter((s) => isHardRir(s.rir)).length;
    expect(menuQuads('A')).toBeGreaterThanOrEqual(0);
    expect(menuQuads('B')).toBeGreaterThanOrEqual(0);
    const hardMain = (b: Block) => workSets(b, 1, 'squat').filter((s) => isHardRir(s.rir)).length;
    expect([hardMain('A'), hardMain('B'), hardMain('C'), hardMain('D')]).toEqual([1, 3, 4, 2]);
  });
  it('last 7 days: easy legacy sets are done but not hard; logged RIR counts', () => {
    const legacy = doneDay('B', 2, 1, 1, 'legacy');
    const old: WorkoutSession = { ...legacy, date: '2026-12-09', exercises: [{ ...mainOf(legacy), prescription: mainOf(legacy).prescription.map((p) => (p.kind === 'warmup' ? p : { ...p, rir: 2 })) }] };
    const w = hardWeek([old], '2026-12-10');
    expect(w.quads).toEqual({ hard: 0, done: 4 });
  });
});

describe('Training breaks: re-entry stays honest', () => {
  it('lighter re-entry sets read lighter and never rate the TM', () => {
    const plan = buildSession({ cycle: 2, week: 1, day: 1, phase: 'gain', tms: TMS });
    const eased = applyReentry(plan, { loadPct: 0.9, volume: 0.7 }, 'kg').exercises[0]!;
    const work = eased.prescription.filter((p) => p.kind !== 'warmup');
    expect(work).toHaveLength(3);
    expect(work.some((p) => p.rated)).toBe(false);
    expect(work[0]!.pct).toBeCloseTo(0.77 * 0.9, 5);
    expect(work[0]!.rir).toBe(5);
  });
});

describe('Backups keep the new fields (schemaVersion 1, all optional)', () => {
  it('logged RIR, rated sets and the cycle table survive; older data without them still parses', () => {
    const s = doneDay('B', 2, 1, 1, 'full', (_a, _i, last) => (last ? { rir: 5 } : {}));
    const back = parseTraining({ sessions: [s] }).sessions[0]!;
    expect(mainOf(back).actual.at(-1)!.rir).toBe(5);
    expect(mainOf(back).prescription.at(-1)!.rated).toBe(true);
    const plain = parseTraining({ sessions: [doneDay('A', 1, 1, 1, 'legacy')] }).sessions[0]!;
    expect(mainOf(plain).actual.some((a) => 'rir' in a)).toBe(false);
    expect(() => parseTraining({ sessions: [{ ...s, exercises: [{ ...mainOf(s), actual: [{ ...mainOf(s).actual[0]!, rir: 9 }] }] }] })).toThrow();
  });
});
