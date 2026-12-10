/**
 * Story 24 (D-047): rest by exercise type (PB-5.6), hard sets and drop-offs (PB-4.10), supersets (PB-5.7),
 * lats and mid back as their own Focus groups, the low-to-high cable fly, and backups.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { SessionExercise, WorkoutSession } from '../../db/types';
import { PB_FOCUS, PB_HARD, PB_REST } from '../playbook/rules';
import { hardWeek, muscleOf, planFocus } from './focus';
import { setFocus, type FocusSetting, type FocusLevels } from './focusSlots';
import { migrateFocus, migrateStoredFocus } from './focusMigrate';
import { freshDb } from '../../test/helpers';
import type { ExerciseId } from './exercises';
import { canPair, moverOf, pairIndexes, restClass, restFor } from './movers';
import { buildSession, estimateSeconds, type PlannedExercise } from './session';
import { createSession, dropOffsFor, droppedOff, hardSetCount, pairUp, partnerOf, splitPairs } from './sessionLog';
import { parseTraining } from './trainingBackup';

const TMS = { squat: 140, bench: 92.5, rdl: 104, ohp: 52 };
afterEach(() => setFocus(null));

const ex = (slot: SessionExercise['slot'], exerciseId: string, reps: number[], extra: Partial<SessionExercise> = {}): SessionExercise => ({
  slot,
  exerciseId,
  swappedFrom: null,
  note: '',
  prescription: reps.map((_, i) => ({ order: i, kind: 'accessory', kg: 20, pct: null, repMin: 8, repMax: 12, timed: false, perSide: false, rir: 1, restSec: 90 })),
  actual: reps.map((r, i) => ({ order: i, kg: 20, reps: r, done: true, pain: false, copiedFromOrder: false })),
  ...extra,
});
const session = (id: string, date: string, exercises: SessionExercise[], extra: Partial<WorkoutSession> = {}): WorkoutSession => ({
  id,
  date,
  cycle: 2,
  block: 'B',
  week: 1,
  day: 2,
  status: 'done',
  estMinutes: 60,
  startedAt: Date.parse(`${date}T17:00:00`),
  finishedAt: Date.parse(`${date}T18:00:00`),
  exercises,
  ...extra,
});

describe('PB-5.6: rest by exercise type', () => {
  it('compound 120 s, isolation 90 s, calves and core 60 s', () => {
    expect(restFor('incline-db-press')).toBe(PB_REST.compound);
    expect(restFor('machine-row')).toBe(120);
    expect(restFor('lat-pulldown')).toBe(120);
    expect(restFor('db-lateral-raise')).toBe(PB_REST.isolation);
    expect(restFor('seated-leg-curl')).toBe(90);
    expect(restFor('cable-crunch')).toBe(PB_REST.short);
    expect(restFor('seated-calf-raise')).toBe(60);
    expect(restClass('low-to-high-cable-fly')).toBe('isolation');
  });
  it('orders carry the rest; main lifts keep the wave’s; the deload keeps 60 s', () => {
    const s = buildSession({ cycle: 2, week: 1, day: 2, phase: 'gain', tms: TMS, budgetMin: 90 });
    const main = s.exercises.find((e) => e.slot === 'main')!;
    expect(main.prescription.filter((p) => p.kind !== 'warmup').every((p) => p.restSec >= 120)).toBe(true);
    for (const e of s.exercises.filter((x) => x.slot !== 'main')) expect(e.prescription.every((p) => p.restSec === restFor(e.exerciseId))).toBe(true);
    const deload = buildSession({ cycle: 2, week: 4, day: 2, phase: 'gain', tms: TMS });
    for (const e of deload.exercises.filter((x) => x.slot !== 'main')) expect(e.prescription.every((p) => p.restSec === 60)).toBe(true);
  });
});

describe('PB-4.10: hard sets and drop-offs', () => {
  it('a set more than 3 reps under the first is filler', () => {
    expect(droppedOff([8, 8, 8, 4, 4])).toBe(true);
    expect(hardSetCount([8, 8, 8, 4, 4])).toBe(3);
    // Exactly 3 under still counts.
    expect(droppedOff([8, 8, 8, 5, 5])).toBe(false);
    expect(droppedOff([13, 13, 12, 10])).toBe(false);
    expect(hardSetCount([19, 19, 15, 12, 12])).toBe(2);
  });
  it('counts drop-offs in a row, newest first', () => {
    const a = session('a', '2026-12-03', [ex('A2', 'incline-db-press', [8, 8, 8, 4, 4])]);
    const b = session('b', '2026-12-10', [ex('A2', 'incline-db-press', [10, 10, 9, 9])]);
    const c = session('c', '2026-12-17', [ex('A2', 'incline-db-press', [10, 9, 6, 5])]);
    expect(dropOffsFor([a], 'incline-db-press')).toBe(1);
    expect(dropOffsFor([a, b], 'incline-db-press')).toBe(0);
    expect(dropOffsFor([a, b, c], 'incline-db-press')).toBe(1);
    const d = session('d', '2026-12-24', [ex('A2', 'incline-db-press', [10, 9, 6])]);
    expect(dropOffsFor([a, b, c, d], 'incline-db-press')).toBe(PB_HARD.setCutAfter);
  });
  it('one drop-off adds 30 s; two in a row also take a set (never under the floor)', () => {
    const base = buildSession({ cycle: 2, week: 1, day: 4, phase: 'gain', tms: TMS, budgetMin: 90 });
    const one = buildSession({ cycle: 2, week: 1, day: 4, phase: 'gain', tms: TMS, budgetMin: 90, dropOffs: (id) => (id === 'cable-lateral-raise' ? 1 : 0) });
    const two = buildSession({ cycle: 2, week: 1, day: 4, phase: 'gain', tms: TMS, budgetMin: 90, dropOffs: (id) => (id === 'cable-lateral-raise' ? 2 : 0) });
    const pick = (s: typeof base) => s.exercises.find((e) => e.exerciseId === 'cable-lateral-raise')!;
    expect(pick(one).prescription[0]!.restSec).toBe(pick(base).prescription[0]!.restSec + PB_HARD.restAddSec);
    expect(pick(one).prescription[0]!.dropOff).toBe('rest');
    expect(pick(one).prescription).toHaveLength(pick(base).prescription.length);
    expect(pick(two).prescription).toHaveLength(Math.max(PB_FOCUS.minSlotSets, pick(base).prescription.length - 1));
    expect(pick(two).prescription[0]!.dropOff).toBe('set');
  });
  it('hard sets a week per muscle', () => {
    const s = session('a', '2026-12-08', [ex('A2', 'incline-db-press', [8, 8, 8, 4, 4]), ex('A1', 'machine-row', [10, 10, 9])]);
    const w = hardWeek([s], '2026-12-10');
    expect(w.upperChest).toEqual({ hard: 3, done: 5 });
    expect(w.midBack).toEqual({ hard: 3, done: 3 });
    expect(hardWeek([s], '2026-12-20')).toEqual({});
  });
});

describe('PB-5.7: supersets', () => {
  it('pairs push with pull, lats with side delts, curls with triceps; never knee or hip work, never shared movers', () => {
    expect(canPair('incline-db-press', 'machine-row')).toBe(true);
    expect(canPair('lat-pulldown', 'db-lateral-raise')).toBe(true);
    expect(canPair('db-curl', 'triceps-pushdown')).toBe(true);
    expect(canPair('low-to-high-cable-fly', 'seated-leg-curl')).toBe(true);
    expect(canPair('cable-crunch', 'cable-lateral-raise')).toBe(true);
    expect(canPair('bulgarian-split-squat', 'lat-pulldown')).toBe(false);
    expect(canPair('back-extension', 'cable-crunch')).toBe(false);
    expect(canPair('machine-row', 'db-curl')).toBe(false);
    expect(canPair('lat-pulldown', 'machine-row')).toBe(false);
    expect(canPair('incline-db-press', 'triceps-pushdown')).toBe(false);
    expect(canPair('cable-crunch', 'hanging-knee-raise')).toBe(false);
  });
  it('pairs neighbours only, each exercise once', () => {
    expect(pairIndexes(['incline-db-press', 'machine-row', 'rear-delt-fly', 'reverse-crunch'])).toEqual([1, 0, 3, 2]);
    expect(pairIndexes(['bulgarian-split-squat', 'lat-pulldown', 'db-lateral-raise'])).toEqual([-1, 2, 1]);
    expect(pairIndexes([null, 'lat-pulldown', 'db-lateral-raise'])).toEqual([-1, 2, 1]);
  });
  it('a pair takes less time than the same sets straight', () => {
    const p = (id: ExerciseId, n: number, rest: number) => ({ slot: 'A1' as const, exerciseId: id, prescription: Array.from({ length: n }, (_, i) => ({ order: i, kind: 'accessory' as const, kg: 20, pct: null, repMin: 8, repMax: 12, timed: false, perSide: false, rir: 1, restSec: rest })) });
    const paired: PlannedExercise[] = [p('incline-db-press', 4, 120), { ...p('machine-row', 4, 120), slot: 'A2' }];
    const straight: PlannedExercise[] = [p('incline-db-press', 4, 120), { ...p('lat-pulldown', 4, 120), slot: 'A2' }];
    expect(canPair('incline-db-press', 'lat-pulldown')).toBe(true);
    const single: PlannedExercise[] = [p('incline-db-press', 4, 120), { ...p('bulgarian-split-squat', 4, 120), slot: 'A2' }];
    expect(estimateSeconds(paired)).toBe(estimateSeconds(straight));
    expect(estimateSeconds(paired)).toBeLessThan(estimateSeconds(single));
  });
  it('a new session pairs in his order; main lift stays single; a split pair stays apart', () => {
    const plan = buildSession({ cycle: 2, week: 1, day: 2, phase: 'gain', tms: TMS, budgetMin: 90, choices: { 'D2-A1-B': 'machine-row' } });
    const s = createSession(plan, 'x', '2026-12-10', 0);
    const main = s.exercises.findIndex((e) => e.slot === 'main');
    expect(s.exercises[main]!.pairWith).toBeUndefined();
    const i = s.exercises.findIndex((e) => e.exerciseId === 'machine-row');
    const p = partnerOf(s, i);
    expect(p).not.toBeNull();
    expect(canPair(s.exercises[i]!.exerciseId, s.exercises[p!.j]!.exerciseId)).toBe(true);
    // He splits it for today.
    const split = pairUp(s.exercises.map((e, k) => (k === i || k === p!.j ? { ...e, single: true } : e)));
    expect(partnerOf({ exercises: split }, i)).toBeNull();
  });
  it('splits a pair for the cycle when the first exercise lost more than 2 reps from round 1 to round 2', () => {
    const a = ex('A1', 'incline-db-press', [10, 7, 7], { pairWith: 'A2' });
    const b = ex('A2', 'machine-row', [10, 10, 10], { pairWith: 'A1' });
    const done = session('d', '2026-12-03', [a, b]);
    expect([...splitPairs([done], 2)]).toEqual(['incline-db-press|machine-row']);
    expect(splitPairs([done], 3).size).toBe(0);
    const ok = session('e', '2026-12-03', [{ ...a, actual: a.actual.map((x) => ({ ...x, reps: 10 })) }, b]);
    expect(splitPairs([ok], 2).size).toBe(0);
    const again = pairUp([a, b].map(({ pairWith: _p, ...e }) => e as SessionExercise), splitPairs([done], 2));
    expect(again.every((e) => !e.pairWith)).toBe(true);
  });
});

describe('Lats and mid back, the low-to-high fly', () => {
  it('a back row splits by exercise: vertical pulls are lats, rows are mid back', () => {
    expect(muscleOf('lat-pulldown', 'midBack')).toBe('lats');
    expect(muscleOf('machine-row', 'lats')).toBe('midBack');
    expect(muscleOf('low-to-high-cable-fly', 'chest')).toBe('upperChest');
    expect(muscleOf('cable-fly', 'upperChest')).toBe('chest');
    expect(moverOf('low-to-high-cable-fly')).toBe('fly');
  });
  it('an old focus with one back group migrates: Grow more → lats Grow more, mid back Grow, re-plan asked', () => {
    const old = {
      levels: { upperChest: 'more', back: 'more', quads: 'maintain' },
      from: { cycle: 2, week: 2 },
      setAt: 1,
      slots: {
        'D2-A1-B': { muscle: 'back', kind: 'sets', sets: 5, was: 'back', setsWas: 4 },
        'D4-A1-B': { muscle: 'back', kind: 'sets', sets: 5, was: 'back', setsWas: 4 },
        'D3-C1-B': { muscle: 'back', kind: 'added', sets: 4, was: 'back', setsWas: 0, pick: 'seated-cable-row', swaps: ['lat-pulldown', 'neutral-pulldown'], more: ['cs-db-row'], repMin: 10, repMax: 12 },
        'D1-A1-B': { muscle: 'upperChest', kind: 'moved', sets: 4, was: 'quads', setsWas: 4, pick: 'cable-fly', swaps: ['incline-machine-press', 'incline-bb-press'], more: ['incline-db-press'], repMin: 12, repMax: 15 },
      },
    } as unknown as FocusSetting;
    const m = migrateFocus(old)!;
    expect(m.levels).toEqual({ upperChest: 'more', quads: 'maintain', lats: 'more', midBack: 'grow' });
    expect(m.replan).toBe(true);
    expect(m.slots['D2-A1-B']!.muscle).toBe('midBack');
    expect(m.slots['D4-A1-B']!.muscle).toBe('lats');
    expect(m.slots['D3-C1-B']!.muscle).toBe('midBack');
    expect(m.slots['D1-A1-B']!.pick).toBe('low-to-high-cable-fly');
    expect(migrateFocus(m)).toBe(m);
    // Through a backup too.
    const back = parseTraining({ program: { id: 'me', startedAt: 1, currentCycle: 2, createdAt: 1, updatedAt: 1, bar: { barKg: 20, plateUnit: 'lb', plates: [45, 25, 10, 5, 2.5] }, weightUnit: 'lb', unavailableEquipment: [], focus: old } }).program;
    expect(back?.focus?.levels).toEqual(m.levels);
  });
  it('the stored focus is rewritten once at start-up', async () => {
    const d = await freshDb();
    await d.trainingProgram.put({ id: 'me', startedAt: 1, currentCycle: 2, createdAt: 1, updatedAt: 1, bar: { barKg: 20, plateUnit: 'lb', plates: [45] }, weightUnit: 'lb', unavailableEquipment: [], focus: { levels: { back: 'grow' }, from: { cycle: 2, week: 2 }, slots: {}, setAt: 1 } as unknown as FocusSetting } as never);
    expect(await migrateStoredFocus(d)).toBe(true);
    expect((await d.trainingProgram.get('me'))?.focus?.levels).toEqual({ lats: 'grow', midBack: 'grow' });
    expect(await migrateStoredFocus(d)).toBe(false);
  });
  it('Grow more lats plans at least two vertical-pull exercises on two days', () => {
    const levels: FocusLevels = { upperChest: 'more', lats: 'more', shoulders: 'more', core: 'more', quads: 'maintain', hamsGlutes: 'maintain', calves: 'maintain' };
    const plan = planFocus(levels, { phase: 'gain', budgetMin: 70, daysPerWeek: 5 });
    const b = plan.blocks.find((x) => x.block === 'B')!;
    expect(b.after.days.lats * b.factor).toBeGreaterThanOrEqual(PB_FOCUS.growMore.minDays);
    setFocus({ levels, from: { cycle: 1, week: 1 }, slots: plan.slots, setAt: 0 });
    const days = ([1, 2, 3, 4] as const).filter((day) => buildSession({ cycle: 2, week: 1, day, phase: 'gain', tms: TMS, budgetMin: 70 }).exercises.some((e) => e.slot !== 'main' && moverOf(e.exerciseId) === 'vPull'));
    expect(days.length).toBeGreaterThanOrEqual(2);
  });
});

describe('Backups keep the new fields', () => {
  it('pairs, splits and drop-off marks survive', () => {
    const a = ex('A1', 'incline-db-press', [10, 10], { pairWith: 'A2' });
    const b = ex('A2', 'machine-row', [10, 10], { pairWith: 'A1', single: true });
    const s = session('p', '2026-12-03', [{ ...a, prescription: a.prescription.map((p) => ({ ...p, dropOff: 'rest' as const })) }, b]);
    const back = parseTraining({ sessions: [s] }).sessions[0]!;
    expect(back.exercises[0]!.pairWith).toBe('A2');
    expect(back.exercises[1]!.single).toBe(true);
    expect(back.exercises[0]!.prescription[0]!.dropOff).toBe('rest');
  });
});
