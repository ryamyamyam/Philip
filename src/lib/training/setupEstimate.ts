/**
 * Training max from what the lifter entered (Story 5 §4.1): a known 1RM, or a recent hard set through
 * Epley. One function for setup and for a TM Philip proposes from chat (Story 29, item 8), so both give the
 * same number. Pure; kilograms in and out.
 */
import { epley, EPLEY_MAX_REPS, tmFromOneRm } from './program';

/** Reps accepted for a hard set (setup's range). */
export const SET_REPS = { min: 1, max: 30 } as const;

export interface TmEstimate {
  oneRm: number;
  tm: number;
  /** More reps than Epley reads well (EPLEY_MAX_REPS): shown as rough. */
  rough: boolean;
}

export function tmFromOneRmKg(kg: number): TmEstimate | null {
  if (!Number.isFinite(kg) || kg <= 0) return null;
  return { oneRm: kg, tm: tmFromOneRm(kg), rough: false };
}

export function tmFromSet(kg: number, reps: number): TmEstimate | null {
  if (!Number.isFinite(kg) || kg <= 0) return null;
  if (!Number.isFinite(reps) || !Number.isInteger(reps) || reps < SET_REPS.min || reps > SET_REPS.max) return null;
  const oneRm = epley(kg, reps);
  return { oneRm, tm: tmFromOneRm(oneRm), rough: reps > EPLEY_MAX_REPS };
}
