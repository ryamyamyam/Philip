import { useEffect } from 'react';
import { holdScreenOn } from '../lib/wakeLock';

/** Story 29 (D-052, item 12): keeps the screen on while `on` (a workout open and the setting on). */
export function useWakeLock(on: boolean): void {
  useEffect(() => (on ? holdScreenOn() : undefined), [on]);
}
