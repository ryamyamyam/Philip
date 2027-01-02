/**
 * Story 24 (D-047): a focus saved before back split into lats and mid back, or with the chest-height cable
 * fly in an upper-chest slot. Lazy: the stored setting is rewritten once at start-up (PlaybookWatcher)
 * and on a backup restore; the eager registry then reads the new shape.
 */
import { db, type PhilipDB } from '../../db/db';
import { FOCUS_PLANNER, type FocusLevel, type FocusLevels, type FocusSetting, type FocusSlot, type Muscle } from './focusSlots';

const VPULL = /pull-?up|pulldown|chin-up|high-row/;

/**
 * Story 24 (D-047): a focus saved with one "back" group. Its level goes to lats; mid back keeps it too,
 * except Grow more, which becomes Grow (rows at today's dose: width comes from the lats). Slots that
 * trained back go to lats when their exercise is a vertical pull, else to mid back. Marked for a re-plan.
 */
export function migrateFocus(f: FocusSetting | null | undefined): FocusSetting | null | undefined {
  if (!f) return f;
  const lv = f.levels as Record<string, FocusLevel | undefined>;
  const old = (m: string) => m === 'back';
  // Story 24: upper-chest slots use the low-to-high cable fly (the chest-height fly trains mid chest).
  const fly = (id: string) => (id === 'cable-fly' ? 'low-to-high-cable-fly' : id);
  const flyIn = (s: FocusSlot) => s.muscle === 'upperChest' && [s.pick, ...(s.swaps ?? []), ...(s.more ?? [])].includes('cable-fly');
  if (!('back' in lv) && !Object.values(f.slots).some((s) => old(s.muscle) || old(s.was) || flyIn(s))) {
    // D-066: a plan made before the press counted half for shoulders is asked to be re-planned (once).
    const planned = Object.values(f.levels).some((l) => l && l !== 'grow');
    return planned && !f.replan && (f.planner ?? 1) < FOCUS_PLANNER ? { ...f, replan: true } : f;
  }
  const { back, ...rest } = lv;
  const levels = rest as FocusLevels;
  if (back) {
    levels.lats ??= back;
    levels.midBack ??= back === 'more' ? 'grow' : back;
  }
  const side = (k: string, id: string | undefined): Muscle => (id ? (VPULL.test(id) ? 'lats' : 'midBack') : k.startsWith('D4-') ? 'lats' : 'midBack');
  const slots: Record<string, FocusSlot> = {};
  for (const [k, s] of Object.entries(f.slots)) {
    const x: FocusSlot = { ...s, muscle: old(s.muscle) ? side(k, s.pick) : s.muscle, was: old(s.was) ? side(k, undefined) : s.was };
    if (flyIn(s)) {
      if (x.pick) x.pick = fly(x.pick);
      if (x.swaps) x.swaps = [fly(x.swaps[0]), fly(x.swaps[1])];
      if (x.more) x.more = x.more.map(fly);
    }
    slots[k] = x;
  }
  return { ...f, levels, slots, ...(back ? { replan: true } : {}) };
}


/** Rewrites the stored focus when it still has the old shape. */
export async function migrateStoredFocus(database: PhilipDB = db): Promise<boolean> {
  const p = await database.trainingProgram.get('me');
  const f = p?.focus;
  const next = migrateFocus(f);
  if (!p || !f || next === f || !next) return false;
  await database.trainingProgram.update('me', { focus: next });
  return true;
}
