/** Story 20 (PB-4.9): the focus in the app's own words (Settings summary, post-workout report). */
import { t20, type S20Key } from '../../i18n/s20';
import { MUSCLES, type FocusLevels, type Muscle } from '../../lib/training/focusSlots';

export const muscleName = (m: Muscle): string => t20(`focus.m.${m}` as S20Key);

/** "Grow more: Upper chest, Core. Maintain: Quads." or null when every muscle is on Grow. */
export function focusSummary(levels: FocusLevels | undefined): string | null {
  if (!levels) return null;
  const of = (l: string) => MUSCLES.filter((m) => levels[m] === l).map(muscleName);
  const more = of('more');
  const keep = of('maintain');
  if (!more.length && !keep.length) return null;
  return [more.length ? t20('focus.summaryMore', { list: more.join(', ') }) : '', keep.length ? t20('focus.summaryMaintain', { list: keep.join(', ') }) : ''].filter(Boolean).join(' ');
}
