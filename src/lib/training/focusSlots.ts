/**
 * Story 20 (D-043, PB-4.9): muscle priorities ("Focus"). This small module is what the eager code reads:
 * the setting's types and the menu changes it made. The planning itself lives in `focus.ts` (lazy, used
 * by Settings › Training › Focus only). Stored on the training program (`focus`, optional; backups stay
 * schemaVersion 1) and refreshed by the Dexie hooks on that table, like `custom.ts`.
 */
import type { Block, Day, Week } from './program';

/** Story 21: the extra slots a day has in a block (C1, C2, … in order), for a program week when given. */
export function extraSlotsFor(day: Day, block: Block, at?: { cycle: number; week: Week }): string[] {
  const f = current;
  if (!f) return [];
  if (at && (at.cycle < f.from.cycle || (at.cycle === f.from.cycle && at.week < f.from.week))) return [];
  const re = new RegExp(`^D${day}-(C\\d)-${block}$`);
  return Object.keys(f.slots)
    .map((k) => re.exec(k)?.[1])
    .filter((x): x is string => !!x && f.slots[`D${day}-${x}-${block}`]?.kind === 'added')
    .sort();
}

/** Story 24 (D-047): back is two groups, lats (vertical pulls, width) and mid back (rows). */
export type Muscle = 'upperChest' | 'chest' | 'lats' | 'midBack' | 'shoulders' | 'rearDelts' | 'arms' | 'core' | 'quads' | 'hamsGlutes' | 'calves';
export const MUSCLES: readonly Muscle[] = ['upperChest', 'chest', 'lats', 'midBack', 'shoulders', 'rearDelts', 'arms', 'core', 'quads', 'hamsGlutes', 'calves'];

/** Grow more / Grow / Maintain. Absent = Grow (today's menu). */
export type FocusLevel = 'more' | 'grow' | 'maintain';
export type FocusLevels = Partial<Record<Muscle, FocusLevel>>;

/**
 * One menu slot the focus changed, keyed `D<day>-<slot>-<block>`.
 * - `sets`: same exercise row, a different number of work sets (outside the deload).
 * - `moved`: the slot now trains another muscle; `pick`, `swaps`, `more` and the rep range replace the row's.
 * - `added` (Story 21): an extra slot (C1, C2, …) the day had time for; its own pick, swaps, more and rep
 *   range. Not done in the deload week.
 */
export interface FocusSlot {
  muscle: Muscle;
  kind: 'sets' | 'moved' | 'added';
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
  /** Story 24: saved before back split into lats and mid back; a confirm in the editor re-plans it. */
  replan?: boolean;
  /**
   * D-066: the planner version that made `slots` (absent = 1). Version 2 counts the press as half a shoulder
   * set and plans on the phase-in table; a focus made by an older planner is marked for a re-plan.
   */
  planner?: number;
}

/** D-066: the current focus planner (see `FocusSetting.planner`). */
export const FOCUS_PLANNER = 2;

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
