/**
 * Story 23 (D-046): gyms, machines and the workout's end time. Pure: no React, no DB.
 * The light part the session screen needs on every render; the machine maths (PB-8.6) is in
 * `machineCalc.ts`, loaded with the Story 23 chunk.
 */
import type { Gym, TrainingProgram, WorkoutSession } from '../../db/types';
import { KG_PLATES, LB_PLATES, type BarSetup } from './plates';

/** Minutes after the start before Philip asks "When did you leave the gym?" (owner, 2026-12-06: 2.5 h). */
export const LEAVE_ASK_MIN = 150;
/** Minutes added after the last ticked set for the walk out (the suggested end time). */
export const LEAVE_BUFFER_MIN = 5;

/**
 * D-066: the minutes a finished log took, or null when the log can't tell. Before Story 23 nothing asked when he
 * left, so a timer left running kept counting (358 min on Dec 2, 238 on Dec 5, with no set stamps). A log longer
 * than `LEAVE_ASK_MIN` with no stamped set is that case; a log with stamps had the "When did you leave?" check.
 */
export function loggedMinutes(s: Pick<WorkoutSession, 'startedAt' | 'finishedAt' | 'exercises'>): number | null {
  if (!s.finishedAt || !s.startedAt || s.finishedAt <= s.startedAt) return null;
  const min = (s.finishedAt - s.startedAt) / 60_000;
  const stamped = s.exercises.some((e) => e.actual.some((a) => a.done && typeof a.doneAt === 'number'));
  return min > LEAVE_ASK_MIN && !stamped ? null : min;
}

export const memoryKey = (gymId: string, exerciseId: string): string => `${gymId}|${exerciseId}`;
export const photoKey = (machineId: string): string => `machinePhoto:${machineId}`;

/** The gym a new workout starts at: his last one if it still exists, else the first, else none. */
export function defaultGymId(program: Pick<TrainingProgram, 'gyms' | 'gymId'>): string | null {
  const gyms = program.gyms ?? [];
  if (program.gymId && gyms.some((g) => g.id === program.gymId)) return program.gymId;
  return gyms[0]?.id ?? null;
}

/** The bar and plates at a gym: its own plate unit (standard plates for that unit), else the program's. */
export function barAt(bar: BarSetup, gym: Pick<Gym, 'plateUnit'> | null | undefined): BarSetup {
  if (!gym?.plateUnit || gym.plateUnit === bar.plateUnit) return bar;
  return { ...bar, plateUnit: gym.plateUnit, plates: gym.plateUnit === 'kg' ? KG_PLATES : LB_PLATES };
}

/** Story 23: no set ticked for this long = the "workout still open" push, and the same question in the app. */
export const IDLE_ASK_MIN = 30;

/**
 * Ask "When did you leave?" when a live session has run 2.5 h since the start, or (Story 23) no set was
 * ticked for 30 min. "Still here" puts both off from that moment.
 */
export function shouldAskLeave(session: Pick<WorkoutSession, 'startedAt' | 'stayAck' | 'editing' | 'status' | 'exercises'>, now: number): boolean {
  if (session.editing || session.status !== 'in_progress') return false;
  const since = session.stayAck ?? session.startedAt;
  if (now - since >= LEAVE_ASK_MIN * 60_000) return true;
  let last = 0;
  for (const e of session.exercises) for (const a of e.actual) if (a.done && a.doneAt && a.doneAt > last) last = a.doneAt;
  return last > 0 && now - Math.max(last, since) >= IDLE_ASK_MIN * 60_000;
}
