/**
 * Story 20 (D-043, PB-4.9): muscle priorities ("Focus"). This small module is what the eager code reads:
 * the setting's types and the menu changes it made. The planning itself lives in `focus.ts` (lazy, used
 * by Settings › Training › Focus only). Stored on the training program (`focus`, optional; backups stay
 * schemaVersion 1) and refreshed by the Dexie hooks on that table, like `custom.ts`.
 */
import type { Block, Day, Week } from './program';

export type Muscle = 'upperChest' | 'chest' | 'back' | 'shoulders' | 'rearDelts' | 'arms' | 'core' | 'quads' | 'hamsGlutes' | 'calves';
export const MUSCLES: readonly Muscle[] = ['upperChest', 'chest', 'back', 'shoulders', 'rearDelts', 'arms', 'core', 'quads', 'hamsGlutes', 'calves'];

/** Grow more / Grow / Maintain. Absent = Grow (today's menu). */
export type FocusLevel = 'more' | 'grow' | 'maintain';
export type FocusLevels = Partial<Record<Muscle, FocusLevel>>;

/**
 * One menu slot the focus changed, keyed `D<day>-<slot>-<block>`.
 * - `sets`: same exercise row, a different number of work sets (outside the deload).
 * - `moved`: the slot now trains another muscle; `pick`, `swaps`, `more` and the rep range replace the row's.
 */
export interface FocusSlot {
  muscle: Muscle;
  kind: 'sets' | 'moved';
  sets: number;
  /** The row's muscle before the change (for "what the focus changed"). */
  was: Muscle;
  setsWas: number;
  pick?: string;
  swaps?: [string, string];
  more?: string[];
  repMin?: number;
  repMax?: number;
}

export interface FocusSetting {
  levels: FocusLevels;
  /** First program week the menu changes apply to (sessions before it keep today's menu). */
  from: { cycle: number; week: Week };
  slots: Record<string, FocusSlot>;
  setAt: number;
}

let current: FocusSetting | null = null;

export function setFocus(f: FocusSetting | null | undefined): void {
  current = f ?? null;
}

export const focusSetting = (): FocusSetting | null => current;

/** True when every muscle is on Grow (today's menu). */
export const allGrow = (levels: FocusLevels | undefined): boolean => !levels || Object.values(levels).every((l) => !l || l === 'grow');

/**
 * The focus change for a slot, or null. With `at`, sessions before the setting's start week get null.
 * Without `at` (menus, swap lists) the change applies.
 */
export function focusSlotFor(day: Day, slot: string, block: Block, at?: { cycle: number; week: Week }): FocusSlot | null {
  const f = current;
  if (!f) return null;
  const s = f.slots[`D${day}-${slot}-${block}`];
  if (!s) return null;
  if (at && (at.cycle < f.from.cycle || (at.cycle === f.from.cycle && at.week < f.from.week))) return null;
  return s;
}
