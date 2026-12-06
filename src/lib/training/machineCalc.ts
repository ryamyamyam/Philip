/**
 * Story 23 (D-046) machine maths and end time (PB-8.6). Pure: no React, no DB.
 *
 * His usual numbers are the reference. A machine's ratio is its load ÷ his usual load for the same
 * effort, measured once with a feeler set (e1RM on the machine ÷ e1RM the order asked for). An
 * uncalibrated machine starts at a cautious share of the usual load. Calibrated logs count toward
 * progress after dividing by the ratio (`forProgress` in sessionLog.ts); uncalibrated ones stay out.
 */
import type { Machine, SessionExercise, WorkoutSession } from '../../db/types';
import { e1rmEpley, PB_LOADS } from '../playbook/rules';
import type { Prescribed } from './session';
import { LEAVE_BUFFER_MIN } from './machines';

/** Machines used for this exercise: at this gym first, then elsewhere (a same-model machine can be reused). */
export function machinesFor(machines: readonly Machine[] | undefined, gymId: string | null, exerciseId: string): { here: Machine[]; elsewhere: Machine[] } {
  const all = (machines ?? []).filter((m) => m.exerciseIds.includes(exerciseId)).sort((a, b) => b.createdAt - a.createdAt);
  const here = gymId ? all.filter((m) => m.gymIds.includes(gymId)) : [];
  return { here, elsewhere: all.filter((m) => !here.includes(m)) };
}

const clampRatio = (r: number) => Math.min(PB_LOADS.machineRatio[1], Math.max(PB_LOADS.machineRatio[0], r));
const isWork = (p: Prescribed) => p.kind !== 'warmup' && !p.timed && p.kg !== null && p.kg > 0 && !p.assist;

/**
 * PB-8.6: the ratio a feeler set shows. `order` is the set's order in his usual numbers; the logged set
 * is on the machine. Reps are read at the ordered RIR (or fewer reps = closer to failure).
 */
export function feelerRatio(order: Prescribed, kg: number, reps: number): number | null {
  if (!isWork(order) || !(kg > 0) || !(reps >= 1)) return null;
  const target = order.targetReps ?? order.repMin;
  const rir = reps >= target ? Math.max(0, order.rir - (reps - target)) : 0;
  const machine = e1rmEpley(kg, reps, rir);
  const usual = e1rmEpley(order.kg as number, target, order.rir);
  if (machine === null || usual === null || usual <= 0) return null;
  return clampRatio(machine / usual);
}

/**
 * The exercise on a machine: sets not done yet are re-ordered at usual × ratio (rounded with `round`).
 * Uncalibrated (`ratio` null) = the cautious first share, marked as an estimate. Done sets never change,
 * and the usual orders are kept once in `originalPrescription`.
 */
export function onMachine(ex: SessionExercise, machineId: string, ratio: number | null, round: (kg: number) => number): SessionExercise {
  const base = ex.originalPrescription ?? ex.prescription;
  const share = ratio ?? PB_LOADS.machineStart;
  const prescription = ex.prescription.map((p) => {
    const done = ex.actual.find((a) => a.order === p.order)?.done;
    const usual = base.find((b) => b.order === p.order) ?? p;
    if (done || !isWork(usual)) return p;
    const kg = round((usual.kg as number) * share);
    return ratio === null ? { ...p, kg, estimate: true } : { ...p, kg, estimate: usual.estimate };
  });
  const next: SessionExercise = { ...ex, otherMachine: true, machineId, heavyOk: undefined, originalPrescription: base, prescription };
  if (ratio === null) delete next.machineRatio;
  else next.machineRatio = ratio;
  return next;
}

/** Back on his usual machine: undone sets go back to the usual orders. */
export function offMachine(ex: SessionExercise): SessionExercise {
  const base = ex.originalPrescription ?? ex.prescription;
  const prescription = ex.prescription.map((p) => (ex.actual.find((a) => a.order === p.order)?.done ? p : (base.find((b) => b.order === p.order) ?? p)));
  const next: SessionExercise = { ...ex, prescription };
  delete next.otherMachine;
  delete next.machineId;
  delete next.machineRatio;
  return next;
}

/** The first done work set on an uncalibrated machine, as its feeler set (null = nothing to read yet). */
export function feelerFrom(ex: SessionExercise): number | null {
  if (!ex.machineId || ex.machineRatio !== undefined) return null;
  const base = ex.originalPrescription ?? ex.prescription;
  for (const a of ex.actual) {
    if (!a.done || a.kg === null || a.reps === null) continue;
    const p = base.find((b) => b.order === a.order);
    if (!p || !isWork(p)) continue;
    return feelerRatio(p, a.kg, a.reps);
  }
  return null;
}

/** Ticked time of the last done set, or null (older logs have none). */
export function lastDoneAt(session: Pick<WorkoutSession, 'exercises'>): number | null {
  let last = 0;
  for (const e of session.exercises) for (const a of e.actual) if (a.done && a.doneAt && a.doneAt > last) last = a.doneAt;
  return last > 0 ? last : null;
}

/**
 * Story 23: the end time Philip suggests: the last ticked set + 5 min (+ the cardio he logged), else the
 * start + Philip's estimate. Never before the start, never after `now`.
 */
export function suggestedEnd(session: Pick<WorkoutSession, 'exercises' | 'startedAt' | 'estMinutes' | 'cardio'>, now: number): number {
  const last = lastDoneAt(session);
  const cardioMin = session.cardio?.done && !session.cardio.skipped ? (session.cardio.minutes ?? 0) : 0;
  const end = last !== null ? last + (LEAVE_BUFFER_MIN + cardioMin) * 60_000 : session.startedAt + (session.estMinutes + cardioMin) * 60_000;
  return Math.min(now, Math.max(session.startedAt, end));
}


/**
 * A clock time ("HH:MM", local) on the session's start day as ms; a time before the start reads as the
 * next day (a late session). Null for a bad string.
 */
export function endFromClock(hhmm: string, startedAt: number): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  const d = new Date(startedAt);
  d.setHours(h, min, 0, 0);
  let t = d.getTime();
  if (t < startedAt) t += 24 * 3_600_000;
  return t;
}

/** "HH:MM" for a time input. */
export function clockOf(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
