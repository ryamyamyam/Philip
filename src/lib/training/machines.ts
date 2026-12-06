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

/** Ask "When did you leave?" when a live session has run this long since the start (or since "Still here"). */
export function shouldAskLeave(session: Pick<WorkoutSession, 'startedAt' | 'stayAck' | 'editing' | 'status'>, now: number): boolean {
  if (session.editing || session.status !== 'in_progress') return false;
  return now - (session.stayAck ?? session.startedAt) >= LEAVE_ASK_MIN * 60_000;
}
