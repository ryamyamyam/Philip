/**
 * Story 22 (PB-5.4). No imports on purpose: Home's first screen reads it (progress.ts) without pulling in
 * the exercise library.
 */
import type { SessionSlot } from './session';

/**
 * Story 22 (PB-5.4): the main lift was done after other work today (an exercise listed before it has a
 * set done), so it was lifted fatigued. A short + set then isn't a miss: no TM cut, no "miss" for the
 * cycle, and its e1RM only counts when it beats the last one.
 */
export function mainAfterWork(session: { exercises: readonly { slot: SessionSlot; skipped?: boolean; actual: readonly { done: boolean }[] }[] }): boolean {
  const i = session.exercises.findIndex((e) => e.slot === 'main');
  return i > 0 && session.exercises.slice(0, i).some((e) => !e.skipped && e.actual.some((a) => a.done));
}
