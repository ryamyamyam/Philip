/**
 * Story 32 (D-055): "Didn't feel it here" and repeated pain, read from his logs before the next session.
 */
import type { WorkoutSession } from '../../db/types';
import { PB_PAIN } from '../../lib/playbook/rules';
import type { Muscle } from '../../lib/training/focusSlots';

/** His last done sessions with this exercise, newest first. */
function recentWith(sessions: readonly WorkoutSession[], exerciseId: string, n: number): WorkoutSession[] {
  return sessions
    .filter((s) => s.status === 'done' && s.exercises.some((e) => e.exerciseId === exerciseId))
    .sort((a, b) => b.date.localeCompare(a.date) || b.startedAt - a.startedAt)
    .slice(0, n);
}

/** The last time he did this exercise, he tapped "Didn't feel it here". */
export function feltOffLast(sessions: readonly WorkoutSession[], exerciseId: string): boolean {
  const last = recentWith(sessions, exerciseId, 1)[0];
  return !!last?.exercises.some((e) => e.exerciseId === exerciseId && e.feltOff);
}

/** PB-7.4 / PB_PAIN: pain on this exercise in `painHits` of its last `painWindow` sessions, else null. */
export function painStreak(sessions: readonly WorkoutSession[], exerciseId: string): { hits: number; of: number } | null {
  const recent = recentWith(sessions, exerciseId, PB_PAIN.painWindow);
  const hits = recent.filter((s) => s.exercises.some((e) => e.exerciseId === exerciseId && e.actual.some((a) => a.pain))).length;
  return hits >= PB_PAIN.painHits ? { hits, of: recent.length } : null;
}

export type TipKey = 'tip.upperChest' | 'tip.shoulders' | 'tip.lats' | 'tip.midBack' | 'tip.chest' | 'tip.default';

/** Which fix to suggest for the muscle the slot trains. */
export function tipFor(muscle: Muscle | null): TipKey {
  switch (muscle) {
    case 'upperChest':
      return 'tip.upperChest';
    case 'shoulders':
    case 'rearDelts':
      return 'tip.shoulders';
    case 'lats':
      return 'tip.lats';
    case 'midBack':
      return 'tip.midBack';
    case 'chest':
      return 'tip.chest';
    default:
      return 'tip.default';
  }
}
