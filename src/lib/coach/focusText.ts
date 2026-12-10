/**
 * Story 20 (D-043, PB-4.9): the focus in plain words for Philip's prompts (brief and post-workout report).
 * English facts, not UI copy.
 */
import { MUSCLES, type FocusSetting, type Muscle } from '../training/focusSlots';

export const MUSCLE_TEXT: Record<Muscle, string> = {
  upperChest: 'upper chest',
  chest: 'chest',
  lats: 'lats (vertical pulls)',
  midBack: 'mid back (rows)',
  shoulders: 'shoulders/side delts',
  rearDelts: 'rear delts',
  arms: 'arms',
  core: 'core',
  quads: 'quads',
  hamsGlutes: 'hamstrings/glutes',
  calves: 'calves',
};

/** One line, or null when every muscle is on Grow (today's menu). */
export function focusLine(f: FocusSetting | null | undefined): string | null {
  if (!f) return null;
  const of = (l: string) => MUSCLES.filter((m) => f.levels[m] === l).map((m) => MUSCLE_TEXT[m]);
  const more = of('more');
  const maintain = of('maintain');
  if (!more.length && !maintain.length) return null;
  const parts = [more.length ? `grow more ${more.join(', ')} (14–18 sets a week, 2x+)` : '', maintain.length ? `maintain ${maintain.join(', ')} (4–6 heavy sets a week)` : ''].filter(Boolean);
  return `Muscle priorities (PB-4.9, the owner's Focus, from cycle ${f.from.cycle} week ${f.from.week}): ${parts.join('; ')}; everything else as the menu was. Accessory slots were re-picked for this; the Big 4 wave is unchanged. Keep 1–2 RIR.`;
}
