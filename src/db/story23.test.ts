/**
 * Story 23 (D-046): gyms, machines and their calibration (PB-8.6), and the workout's end time.
 * Owner's cases: two or three gyms in the States; a broken machine at his own gym; a calf raise done on
 * the 45° leg press; forgetting to end a workout (two logs read 358 and 238 minutes).
 */
import { describe, expect, it } from 'vitest';
import { freshDb } from '../test/helpers';
import { saveWorkoutSession, setUpTraining } from './repo';
import { addMachine, forgetMachineChoice, machinePhoto, pickMachine, setCurrentGym, setMachineRatio } from './gymRepo';
import { addGym, removeGym, removeMachine, updateGym } from './gymSettingsRepo';
import { createBackup, parseBackup, restoreBackup } from '../lib/backup';
import { parseTraining } from '../lib/training/trainingBackup';
import { barAt, defaultGymId, LEAVE_ASK_MIN, shouldAskLeave } from '../lib/training/machines';
import { endFromClock, feelerFrom, feelerRatio, machinesFor, offMachine, onMachine, suggestedEnd } from '../lib/training/machineCalc';
import { countsForProgress, forProgress, lastSetsFor } from '../lib/training/sessionLog';
import { sessionE1rm } from '../lib/strength/e1rm';
import { PB_LOADS } from '../lib/playbook/rules';
import type { Prescribed } from '../lib/training/session';
import type { ActualSet, SessionExercise, WorkoutSession } from './types';

const KG = { barKg: 20, plateUnit: 'kg' as const, plates: [25, 20, 15, 10, 5, 2.5, 1.25] };
const round = (kg: number) => Math.round(kg / 2.5) * 2.5;

const order = (order: number, kg: number | null, over: Partial<Prescribed> = {}): Prescribed => ({
  order,
  kind: 'accessory',
  kg,
  pct: null,
  repMin: 10,
  repMax: 12,
  timed: false,
  perSide: false,
  rir: 1,
  restSec: 90,
  ...over,
});
const blank = (order: number): ActualSet => ({ order, kg: null, reps: null, done: false, pain: false, copiedFromOrder: false });

/** Calf raise, 3 × 10–12 at 50 kg on his usual machine. */
const calf = (): SessionExercise => ({
  slot: 'B',
  exerciseId: 'seated-calf-raise',
  swappedFrom: null,
  note: '',
  prescription: [order(0, 50), order(1, 50), order(2, 50)],
  actual: [blank(0), blank(1), blank(2)],
});

const session = (over: Partial<WorkoutSession> = {}): WorkoutSession => ({
  id: 's1',
  date: '2026-12-06',
  cycle: 2,
  block: 'B',
  week: 1,
  day: 3,
  status: 'in_progress',
  estMinutes: 60,
  startedAt: new Date(2026, 11, 6, 9, 0).getTime(),
  finishedAt: null,
  exercises: [calf()],
  ...over,
});

describe('PB-8.6 machine maths', () => {
  it('an uncalibrated machine starts at 80% of the usual load, marked as an estimate; usual orders are kept', () => {
    const ex = onMachine(calf(), 'm1', null, round);
    expect(PB_LOADS.machineStart).toBe(0.8);
    expect(ex.prescription.map((p) => p.kg)).toEqual([40, 40, 40]);
    expect(ex.prescription.every((p) => p.estimate)).toBe(true);
    expect(ex.otherMachine).toBe(true);
    expect(ex.machineId).toBe('m1');
    expect(ex.machineRatio).toBeUndefined();
    expect(ex.originalPrescription?.map((p) => p.kg)).toEqual([50, 50, 50]);
  });

  it('the feeler set reads the ratio from e1RMs (same reps at the ordered RIR → load ratio)', () => {
    expect(feelerRatio(order(0, 50), 40, 10)).toBeCloseTo(0.8, 5);
    // Two reps more than the order: two reps closer to failure than ordered (RIR 1 → 0 floor), so a higher ratio.
    expect(feelerRatio(order(0, 50), 40, 12)!).toBeGreaterThan(0.8);
    // Short of the order reads as near failure.
    expect(feelerRatio(order(0, 50), 40, 8)!).toBeLessThan(0.8);
    expect(feelerRatio(order(0, null), 40, 10)).toBeNull();
    // Clamped to a sane band.
    expect(feelerRatio(order(0, 50), 1000, 10)).toBe(PB_LOADS.machineRatio[1]);
  });

  it('after the first done set the rest of today is set from the ratio; done sets never change', () => {
    let ex = onMachine(calf(), 'm1', null, round);
    ex = { ...ex, actual: ex.actual.map((a) => (a.order === 0 ? { ...a, kg: 60, reps: 10, done: true } : a)) };
    const r = feelerFrom(ex)!;
    expect(r).toBeCloseTo(1.2, 5);
    const next = onMachine(ex, 'm1', r, round);
    expect(next.machineRatio).toBeCloseTo(1.2, 5);
    expect(next.prescription.map((p) => p.kg)).toEqual([40, 60, 60]);
    expect(next.prescription[1]?.estimate).toBeFalsy();
    // Already calibrated: no second feeler.
    expect(feelerFrom(next)).toBeNull();
  });

  it('a known machine converts straight away; back on the usual one restores the undone orders', () => {
    const ex = onMachine(calf(), 'm1', 1.5, round);
    expect(ex.prescription.map((p) => p.kg)).toEqual([75, 75, 75]);
    const back = offMachine({ ...ex, actual: ex.actual.map((a) => (a.order === 0 ? { ...a, kg: 75, reps: 10, done: true } : a)) });
    expect(back.prescription.map((p) => p.kg)).toEqual([75, 50, 50]);
    expect(back.otherMachine).toBeUndefined();
    expect(back.machineId).toBeUndefined();
  });

  it('progress reads a calibrated machine in usual numbers and leaves an uncalibrated one out', () => {
    const log = (ex: SessionExercise): SessionExercise => ({ ...ex, actual: ex.actual.map((a) => ({ ...a, kg: ex.prescription[a.order]!.kg, reps: 10, done: true })) });
    const uncal = log(onMachine(calf(), 'm1', null, round));
    expect(forProgress(uncal)).toBeNull();
    expect(countsForProgress(uncal)).toBe(false);
    const cal = log(onMachine(calf(), 'm1', 1.5, round));
    expect(forProgress(cal)?.actual.map((a) => a.kg)).toEqual([50, 50, 50]);
    expect(countsForProgress(cal)).toBe(true);
    const done = (ex: SessionExercise, id: string, at: number): WorkoutSession => ({ ...session(), id, status: 'done', finishedAt: at, exercises: [ex] });
    expect(lastSetsFor([done(uncal, 'a', 2)], 'seated-calf-raise')).toBeNull();
    expect(lastSetsFor([done(cal, 'b', 3)], 'seated-calf-raise')?.map((s) => s.kg)).toEqual([50, 50, 50]);
    // e1RM: same as 50 × 10 at RIR 1 on the usual machine.
    expect(sessionE1rm(done(cal, 'b', 3), ['seated-calf-raise'])).toBe(sessionE1rm(done(log(calf()), 'c', 3), ['seated-calf-raise']));
  });

  it('machines for an exercise: this gym first, then other gyms (same model)', () => {
    const m = (id: string, gymIds: string[], createdAt: number) => ({ id, name: id, gymIds, exerciseIds: ['seated-calf-raise'], ratios: {}, createdAt });
    const { here, elsewhere } = machinesFor([m('a', ['g1'], 1), m('b', ['g2'], 2), m('c', ['g1', 'g2'], 3)], 'g1', 'seated-calf-raise');
    expect(here.map((x) => x.id)).toEqual(['c', 'a']);
    expect(elsewhere.map((x) => x.id)).toEqual(['b']);
  });
});

describe('gyms', () => {
  it('a gym with kg plates swaps the plate set; same unit or none keeps the program bar', () => {
    const lb = { barKg: 20, plateUnit: 'lb' as const, plates: [45, 35, 25, 10, 5, 2.5] };
    expect(barAt(lb, { plateUnit: 'kg' }).plates).toContain(1.25);
    expect(barAt(lb, { plateUnit: 'lb' })).toBe(lb);
    expect(barAt(lb, null)).toBe(lb);
  });

  it('the next workout starts at his last gym (or the first one, or none)', () => {
    const gyms = [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B' },
    ];
    expect(defaultGymId({ gyms, gymId: 'b' })).toBe('b');
    expect(defaultGymId({ gyms, gymId: 'gone' })).toBe('a');
    expect(defaultGymId({})).toBeNull();
  });

  it('gyms and machines: add, pick (remembered per gym and exercise), calibrate, reuse elsewhere, remove', async () => {
    const db = await freshDb();
    await setUpTraining({ bar: KG, weightUnit: 'kg', tms: { squat: 140, bench: 92.5, rdl: 104, ohp: 52 } }, db);
    const home = await addGym('Home gym', undefined, db);
    const away = await addGym('Downtown', 'lb', db);
    expect((await db.trainingProgram.get('me'))?.gymId).toBe(home);
    await setCurrentGym(away, db);
    await updateGym(away, { plateUnit: null }, db);
    const m = await addMachine({ name: '', gymId: home, exerciseId: 'seated-calf-raise', photo: 'data:image/jpeg;base64,AAAA' }, db);
    expect(m.name).toBe('Machine 1');
    expect(await machinePhoto(m.id, db)).toBe('data:image/jpeg;base64,AAAA');
    await pickMachine(m.id, home, 'seated-calf-raise', db);
    await setMachineRatio(m.id, 'seated-calf-raise', 1.23456, db);
    // Same model at the other gym, and the leg press standing in for calf raises.
    await pickMachine(m.id, away, 'leg-press-calf-raise', db);
    let p = (await db.trainingProgram.get('me'))!;
    expect(p.gyms?.find((g) => g.id === away)?.plateUnit).toBeUndefined();
    expect(p.machines?.[0]).toMatchObject({ gymIds: [home, away], exerciseIds: ['seated-calf-raise', 'leg-press-calf-raise'], ratios: { 'seated-calf-raise': 1.235 }, photo: true });
    expect(p.machineLast).toEqual({ [`${home}|seated-calf-raise`]: m.id, [`${away}|leg-press-calf-raise`]: m.id });
    await forgetMachineChoice(home, 'seated-calf-raise', db);
    await removeGym(away, db);
    p = (await db.trainingProgram.get('me'))!;
    expect(p.gyms?.map((g) => g.id)).toEqual([home]);
    expect(p.gymId).toBe(home);
    expect(p.machines?.[0]?.gymIds).toEqual([home]);
    expect(p.machineLast).toEqual({});
    await removeMachine(m.id, db);
    expect((await db.trainingProgram.get('me'))?.machines).toEqual([]);
    expect(await machinePhoto(m.id, db)).toBeNull();
  });
});

describe('end time', () => {
  const at = (h: number, m: number) => new Date(2026, 11, 6, h, m).getTime();
  const withSets = (times: number[]): WorkoutSession => ({
    ...session(),
    exercises: [{ ...calf(), actual: calf().actual.map((a, i) => (times[i] ? { ...a, kg: 50, reps: 10, done: true, doneAt: times[i] } : a)) }],
  });

  it('suggests the last ticked set + 5 min (+ logged cardio), never before the start or after now', () => {
    const s = withSets([at(9, 20), at(10, 5)]);
    expect(suggestedEnd(s, at(15, 0))).toBe(at(10, 10));
    expect(suggestedEnd({ ...s, cardio: { kind: 'incline-walk', planMin: 15, minutes: 15, inclinePct: 12, speed: 2.5, speedUnit: 'mph', done: true, skipped: false } }, at(15, 0))).toBe(at(10, 25));
    expect(suggestedEnd(s, at(10, 7))).toBe(at(10, 7));
    // Older logs without ticked times: start + Philip's estimate.
    expect(suggestedEnd(session(), at(20, 0))).toBe(at(10, 0));
  });

  it('asks after 2.5 h (owner), again 2.5 h after "Still here", never while fixing a log', () => {
    const s = session();
    expect(LEAVE_ASK_MIN).toBe(150);
    expect(shouldAskLeave(s, at(11, 29))).toBe(false);
    expect(shouldAskLeave(s, at(11, 30))).toBe(true);
    expect(shouldAskLeave({ ...s, stayAck: at(11, 30) }, at(12, 0))).toBe(false);
    expect(shouldAskLeave({ ...s, stayAck: at(11, 30) }, at(14, 0))).toBe(true);
    expect(shouldAskLeave({ ...s, editing: true }, at(20, 0))).toBe(false);
    expect(shouldAskLeave({ ...s, status: 'done' }, at(20, 0))).toBe(false);
  });

  it('Story 23: also asks 30 min after the last ticked set (the push says the same)', () => {
    const s = withSets([at(9, 20)]);
    expect(shouldAskLeave(s, at(9, 49))).toBe(false);
    expect(shouldAskLeave(s, at(9, 50))).toBe(true);
    expect(shouldAskLeave({ ...s, stayAck: at(9, 50) }, at(10, 10))).toBe(false);
    expect(shouldAskLeave({ ...s, stayAck: at(9, 50) }, at(10, 20))).toBe(true);
  });

  it('reads a clock time on the start day; earlier than the start means after midnight', () => {
    const start = at(22, 30);
    expect(endFromClock('23:45', start)).toBe(at(23, 45));
    expect(endFromClock('00:15', start)).toBe(at(0, 15) + 24 * 3_600_000);
    expect(endFromClock('25:00', start)).toBeNull();
    expect(endFromClock('nope', start)).toBeNull();
  });
});

describe('backup (schemaVersion 1, new fields optional)', () => {
  it('round-trips gyms, machines, photos, the machine on a log, ticked times and "Still here"', async () => {
    const a = await freshDb();
    await setUpTraining({ bar: KG, weightUnit: 'kg', tms: { squat: 140, bench: 92.5, rdl: 104, ohp: 52 } }, a);
    const g = await addGym('Home gym', 'kg', a);
    const m = await addMachine({ name: 'Leg press 45', gymId: g, exerciseId: 'seated-calf-raise', photo: 'data:image/jpeg;base64,QUJD' }, a);
    await setMachineRatio(m.id, 'seated-calf-raise', 1.5, a);
    const ex = onMachine(calf(), m.id, 1.5, round);
    await saveWorkoutSession({ ...session({ gymId: g, stayAck: 5 }), exercises: [{ ...ex, actual: ex.actual.map((x) => (x.order === 0 ? { ...x, kg: 75, reps: 10, done: true, doneAt: 1234 } : x)) }] }, a);
    const text = JSON.stringify(await createBackup(a));
    expect(JSON.parse(text).schemaVersion).toBe(1);

    const b = await freshDb();
    await restoreBackup(b, parseBackup(text).file, 'replace');
    const p = (await b.trainingProgram.get('me'))!;
    expect(p.gyms).toEqual([{ id: g, name: 'Home gym', plateUnit: 'kg' }]);
    expect(p.machines?.[0]).toMatchObject({ id: m.id, name: 'Leg press 45', ratios: { 'seated-calf-raise': 1.5 }, photo: true });
    expect(await machinePhoto(m.id, b)).toBe('data:image/jpeg;base64,QUJD');
    const s = (await b.workoutSessions.get('s1'))!;
    expect(s).toMatchObject({ gymId: g, stayAck: 5 });
    expect(s.exercises[0]).toMatchObject({ machineId: m.id, machineRatio: 1.5, otherMachine: true });
    expect(s.exercises[0]?.actual[0]?.doneAt).toBe(1234);
  });

  it('rejects a ratio outside the band and a photo that is not an image; older backups still parse', () => {
    const base = { program: null, tmHistory: [], cycles: [], sessions: [], slotChoices: [] };
    expect(() => parseTraining({ ...base, machinePhotos: [{ id: 'x', dataUrl: 'javascript:alert(1)' }] })).toThrow();
    const prog = { id: 'me', startedAt: 1, bar: KG, weightUnit: 'kg', unavailableEquipment: [], currentCycle: 1, createdAt: 1, updatedAt: 1 };
    expect(() => parseTraining({ ...base, program: { ...prog, machines: [{ id: 'm', name: 'M', gymIds: [], exerciseIds: [], ratios: { a: 50 }, createdAt: 1 }] } })).toThrow();
    expect(parseTraining(base).machinePhotos).toBeUndefined();
    expect(parseTraining({ ...base, program: prog }).program?.gyms).toBeUndefined();
  });
});
