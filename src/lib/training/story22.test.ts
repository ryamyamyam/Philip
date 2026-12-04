/**
 * Story 22 (QA batch on 0.21.2, 2026-12-03, D-045): ending an exercise early (OBS-C76DE3), no added load on
 * a hanging knee raise (OBS-70CF9A), swapping mid-exercise (OBS-E46BD9) and the main lift after other work
 * (PB-5.4, incline before bench).
 */
import { describe, expect, it } from 'vitest';
import type { SessionExercise, WorkoutSession } from '../../db/types';
import { applyTodayChange, checkinOptions, mergeOptions, noteIntent, parseCoachReply, remainingWork, reviewSession } from './checkin';
import { DEFAULT_BAR_SETUP } from './plates';
import { isBodyWeightTyped, nextBodyweight } from './program';
import { buildSession } from './session';
import { createSession, summarize, swapInSession } from './sessionLog';
import { exerciseInfo } from './exercises';
import { mainAfterWork } from './order';
import { e1rmPoints } from './e1rmPoints';
import { cycleOutcomes } from './progress';
import { PB_BODYWEIGHT } from '../playbook/rules';
import { parseTraining } from './trainingBackup';

const TMS = { squat: 135, bench: 90, rdl: 103.5, ohp: 45 };
const LB = 0.45359237;
const fresh = (day: 1 | 2 | 3 | 4 = 1): WorkoutSession => createSession(buildSession({ cycle: 1, week: 1, day, phase: 'gain', tms: TMS }), 's', '2026-12-03', 0);

/** The owner's knee raise: 5 sets ordered "+ 75 lb × 13" (range 10–15). */
function kneeRaise(kg: number | null = 75 * LB): SessionExercise {
  const prescription = Array.from({ length: 5 }, (_, i) => ({
    order: i, kind: 'accessory' as const, kg, pct: null, repMin: 10, repMax: 15, timed: false, perSide: false, rir: 1, restSec: 75, targetReps: 13,
  }));
  return { slot: 'B', exerciseId: 'hanging-knee-raise', swappedFrom: null, note: '', prescription, actual: prescription.map((p) => ({ order: p.order, kg: null, reps: null, done: false, pain: false, copiedFromOrder: false })) };
}
const logged = (ex: SessionExercise, sets: { reps: number; kg?: number | null; done?: boolean }[]): SessionExercise => ({
  ...ex,
  actual: ex.actual.map((a, i) => (sets[i] ? { ...a, kg: sets[i]!.kg ?? null, reps: sets[i]!.reps, done: sets[i]!.done ?? true } : a)),
});

describe('OBS-70CF9A: a hanging knee raise never asks to drop weight', () => {
  it('is a no-load bodyweight move (and so are the other hanging and floor core moves)', () => {
    for (const id of ['hanging-knee-raise', 'captains-chair-raise', 'reverse-crunch', 'ab-wheel', 'dead-bug'] as const) {
      expect(exerciseInfo(id)).toMatchObject({ bodyweight: true, noLoad: true });
    }
    // Pull-ups and dips can still take a belt.
    expect(exerciseInfo('pull-up').noLoad).toBeUndefined();
    expect(exerciseInfo('dips').noLoad).toBeUndefined();
  });
  it('reads body weight typed in the other unit as body weight (75 typed in the lb field = 75 kg body weight)', () => {
    expect(isBodyWeightTyped(75 * LB, 76, 0.15)).toBe(true); // kg number in the lb field
    expect(isBodyWeightTyped(167, 76, 0.15)).toBe(true); // lb number in the kg field
    expect(isBodyWeightTyped(76, 76, 0.15)).toBe(true);
    expect(isBodyWeightTyped(10, 76, 0.15)).toBe(false); // a real belt load
    expect(isBodyWeightTyped(75 * LB, null, 0.15)).toBe(false);
  });
  it('next order after "+ 75 lb × 12 × 3" with 76 kg body weight: body weight only, chasing reps', () => {
    const last = [12, 12, 12].map((reps) => ({ kg: 75 * LB, reps, done: true }));
    const next = nextBodyweight(last, 3, 10, 15, 76, PB_BODYWEIGHT);
    expect(next.addedKg).toBe(0);
    expect(next.change).toBe('reps');
  });
  it('the session builder never orders added load on a no-load move, even from an old log', () => {
    const plan = buildSession({ cycle: 1, week: 1, day: 1, phase: 'gain', tms: TMS, bodyWeightKg: null, lastSets: (id) => (id === 'hanging-knee-raise' ? [15, 15, 15, 15].map((reps) => ({ kg: 20, reps, done: true })) : null), choices: { 'D1-B-A': 'hanging-knee-raise' } });
    const ex = plan.exercises.find((e) => e.exerciseId === 'hanging-knee-raise');
    expect(ex).toBeDefined();
    if (!ex) return;
    expect(ex.prescription.every((p) => p.kg === null)).toBe(true);
    expect(ex.prescription[0]?.bw).not.toBe('offerLoad');
  });
  it('a big miss offers reps, rest and ending the exercise, never a lighter load', () => {
    const ex = logged(kneeRaise(), [{ reps: 10, kg: 75 * LB }]);
    const ids = checkinOptions('heavy', ex, 0, 1, 2.5).map((o) => o.id);
    expect(ids).not.toContain('drop');
    expect(ids).not.toContain('dropSmall');
    expect(ids[0]).toBe('repsDown');
    expect(ids).toContain('endHere');
    const opts = checkinOptions('heavy', ex, 0, 1, 2.5);
    expect(opts[0]!.change.targetReps).toBe(10);
  });
});

describe('OBS-C76DE3: "Skip remaining sets. Feeling fatigue." ends the exercise', () => {
  it('reads the note on the phone, no Gemini needed', () => {
    expect(noteIntent('Skip remaining sets. Feeling fatigue.')).toBe('stop');
    expect(noteIntent('I’m done, nothing left')).toBe('stop');
    expect(noteIntent('cant do any more')).toBe('stop');
    expect(noteIntent('No more sets')).toBe('stop');
    expect(noteIntent("I'm using the fly machine")).toBe('machine');
    expect(noteIntent('Bench is taken')).toBe('machine');
    expect(noteIntent('Felt good, grip slipped a bit')).toBeNull();
  });
  it('"Done for this one": ending is Philip’s pick; one set fewer and more rest are the softer choices', () => {
    const ex = logged(kneeRaise(null), [{ reps: 10 }, { reps: 10 }]);
    expect(checkinOptions('stop', ex, 1, 1, 2.5).map((o) => o.id)).toEqual(['endHere', 'oneLess', 'rest90']);
  });
  it('ending keeps every set lifted (a typed set counts as done) and drops the rest; the orders are kept', () => {
    const ex = logged(kneeRaise(null), [{ reps: 10 }, { reps: 10 }, { reps: 10, done: false }]);
    const { exercise } = mergeOptions([checkinOptions('stop', ex, 2, 0, 2.5)[0]!]);
    const ended = applyTodayChange(ex, exercise, DEFAULT_BAR_SETUP, 'lb');
    expect(ended.prescription.map((p) => p.order)).toEqual([0, 1, 2]);
    expect(ended.actual.every((a) => a.done)).toBe(true);
    expect(remainingWork(ended)).toEqual([]);
    expect(ended.originalPrescription).toHaveLength(5);
    expect(ended.endedEarly).toBe(true);
  });
  it('Gemini can say "end it" too', () => {
    const r = parseCoachReply({ rirChange: 2, restExtraSec: 0, dropSets: 0, endExercise: true, stop: false, message: 'Bank it.' });
    expect(r?.change.endAll).toBe(true);
    expect(r?.change.rirDelta).toBeUndefined();
  });
  it('the new flag survives a backup round trip', () => {
    const s = fresh();
    const ex = s.exercises[1]!;
    const withFlag: WorkoutSession = { ...s, exercises: s.exercises.map((e, i) => (i === 1 ? { ...ex, endedEarly: true, actual: ex.actual.map((a, k) => (k === 0 ? { ...a, flag: 'stop' as const, reps: 8, done: true } : a)) } : e)) };
    const back = parseTraining({ sessions: [withFlag] }).sessions[0]?.exercises[1];
    expect(back?.actual[0]?.flag).toBe('stop');
    expect(back?.endedEarly).toBe(true);
  });
});

describe('OBS-E46BD9: swap machines mid-exercise', () => {
  const plannedSwap = (s: WorkoutSession, slot: string, to: string) => {
    const base = s.exercises.find((e) => e.slot === slot)!;
    return { slot: base.slot, exerciseId: to, prescription: base.prescription.map((p) => ({ ...p, kg: 30 })) };
  };
  it('before any set: a plain swap (as before)', () => {
    const s = fresh(2);
    const i = s.exercises.findIndex((e) => e.slot === 'A1');
    const next = swapInSession(s, i, plannedSwap(s, 'A1', 'reverse-pec-deck') as never)!;
    expect(next.exercises).toHaveLength(s.exercises.length);
    expect(next.exercises[i]).toMatchObject({ exerciseId: 'reverse-pec-deck', swappedFrom: s.exercises[i]!.exerciseId });
  });
  it('after sets are done: they stay under the first exercise; the sets left move to the new one', () => {
    const s = fresh(2);
    const i = s.exercises.findIndex((e) => e.slot === 'A1');
    const ex = s.exercises[i]!;
    const total = ex.prescription.filter((p) => p.kind !== 'warmup').length;
    const done = { ...ex, actual: ex.actual.map((a, k) => (k === 0 ? { ...a, kg: 20, reps: 10, done: true } : a)) };
    const s1 = { ...s, exercises: s.exercises.map((e, k) => (k === i ? done : e)) };
    const next = swapInSession(s1, i, plannedSwap(s, 'A1', 'reverse-pec-deck') as never)!;
    expect(next.exercises).toHaveLength(s.exercises.length + 1);
    const [before, after] = [next.exercises[i]!, next.exercises[i + 1]!];
    expect(before.exerciseId).toBe(ex.exerciseId);
    expect(before.actual).toEqual([done.actual[0]]);
    expect(before.prescription).toHaveLength(1);
    expect(before.originalPrescription).toHaveLength(ex.prescription.length);
    expect(after).toMatchObject({ slot: 'A1', exerciseId: 'reverse-pec-deck', swappedFrom: ex.exerciseId, continues: true });
    expect(after.prescription).toHaveLength(total - 1);
    expect(after.prescription.map((p) => p.order)).toEqual(Array.from({ length: total - 1 }, (_, k) => k));
    expect(after.actual.every((a) => !a.done)).toBe(true);
    // Totals still add up.
    expect(summarize({ ...next, status: 'done', finishedAt: 60000 }, [], 60000).setsTotal).toBe(summarize({ ...s, status: 'done', finishedAt: 60000 }, [], 60000).setsTotal);
  });
  it('the main lift still can’t be swapped; nothing to swap when every set is done', () => {
    const s = fresh(2);
    expect(swapInSession(s, 0, plannedSwap(s, 'main', 'incline-bb-press') as never)).toBeNull();
    const i = s.exercises.findIndex((e) => e.slot === 'A1');
    const all = { ...s.exercises[i]!, actual: s.exercises[i]!.actual.map((a) => ({ ...a, reps: 10, kg: 20, done: true })) };
    expect(swapInSession({ ...s, exercises: s.exercises.map((e, k) => (k === i ? all : e)) }, i, plannedSwap(s, 'A1', 'reverse-pec-deck') as never)).toBeNull();
  });
  it('the split survives a backup round trip', () => {
    const s = fresh(2);
    const i = s.exercises.findIndex((e) => e.slot === 'A1');
    const ex = s.exercises[i]!;
    const s1 = { ...s, exercises: s.exercises.map((e, k) => (k === i ? { ...ex, actual: ex.actual.map((a, j) => (j === 0 ? { ...a, kg: 20, reps: 10, done: true } : a)) } : e)) };
    const next = swapInSession(s1, i, plannedSwap(s, 'A1', 'reverse-pec-deck') as never)!;
    const back = parseTraining({ sessions: [next] }).sessions[0];
    expect(back?.exercises[i + 1]?.continues).toBe(true);
  });
});

describe('PB-5.4: incline before bench (main lift after other work)', () => {
  const benchDay = (mainFirst: boolean, plusReps: number) => {
    const s = fresh(2);
    const main = s.exercises.find((e) => e.slot === 'main')!;
    const others = s.exercises.filter((e) => e.slot !== 'main').map((e) => ({ ...e, actual: e.actual.map((a) => ({ ...a, kg: 20, reps: 10, done: true })) }));
    const plus = main.prescription.find((p) => p.kind === 'amrap' || p.kind === 'top')!;
    const m = { ...main, actual: main.actual.map((a) => (a.order === plus.order ? { ...a, kg: plus.kg, reps: plusReps, done: true } : a.order < plus.order ? { ...a, kg: main.prescription.find((p) => p.order === a.order)!.kg, reps: main.prescription.find((p) => p.order === a.order)!.repMin, done: true } : a)) };
    return { ...s, status: 'done' as const, finishedAt: 1, exercises: mainFirst ? [m, ...others] : [others[0]!, m, ...others.slice(1)], plusMin: plus.repMin };
  };
  it('knows when the main lift came after other work', () => {
    expect(mainAfterWork(benchDay(true, 5))).toBe(false);
    expect(mainAfterWork(benchDay(false, 5))).toBe(true);
    // Listed later but nothing done before it yet: not fatigued.
    const s = fresh(2);
    expect(mainAfterWork({ ...s, exercises: [s.exercises[1]!, s.exercises[0]!] })).toBe(false);
  });
  it('a short + set after incline is not a miss: no TM cut, no cycle miss, no "missed" in the summary', () => {
    const first = benchDay(true, 1);
    const later = benchDay(false, 1);
    expect(reviewSession(first).some((r) => r.kind === 'tm')).toBe(true);
    expect(reviewSession(later).some((r) => r.kind === 'tm')).toBe(false);
    expect(cycleOutcomes([first], 1).bench).toBe('miss');
    expect(cycleOutcomes([later], 1).bench).not.toBe('miss');
    expect(summarize(later, [], 1).missed).toBe(false);
  });
  it('its e1RM counts only when it beats the last point (never pulls the line down)', () => {
    const lift = (id: string) => (id === 'bench' || id === 'pause-bench' ? ('bench' as const) : null);
    const day1 = { ...benchDay(true, 8), id: 'a', date: '2026-12-01' };
    const low = { ...benchDay(false, 2), id: 'b', date: '2026-12-03' };
    const high = { ...benchDay(false, 12), id: 'c', date: '2026-12-05' };
    const pts = e1rmPoints([day1, low, high], lift);
    expect(pts.map((p) => p.date)).toEqual(['2026-12-01', '2026-12-05']);
  });
});
