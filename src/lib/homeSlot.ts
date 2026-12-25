/**
 * Story 38: which question Home is asking, decided once.
 *
 * D-061: Home's line and the button under it were two separate ordered chains, and a line added to one
 * but not the other is how Home came to ask "16 days without a workout. Were you away?" above an
 * "Export backup" button. Both now read this, so they cannot drift: a new slot added here is a
 * compile error in either branch until it is handled in both.
 */
import type { BackupUrgency } from './backupHealth';

export type HomeSlot = 'goal' | 'calibrate' | 'away' | 'backup' | 'default';

export interface HomeSlotInput {
  /** The goal line's key, or null when the goal has nothing to ask. */
  goalLine: string | null;
  calibAsk: boolean;
  /** Days away, or null when he has not been away. */
  awayDays: number | null;
  backupAsk: BackupUrgency;
}

/** The one order: the goal, the calorie check-in, the gap, the backup, then whatever the day holds. */
export function homeSlot(i: HomeSlotInput): HomeSlot {
  if (i.goalLine !== null) return 'goal';
  if (i.calibAsk) return 'calibrate';
  if (i.awayDays !== null) return 'away';
  if (i.backupAsk !== 'fine') return 'backup';
  return 'default';
}
