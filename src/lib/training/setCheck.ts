/**
 * D-066: sanity checks on what he types into a set. Pure. Philip asks; he decides. Nothing is changed or left
 * out on its own, because an honest number that looks odd must never be thrown away.
 */
import type { ActualSet } from '../../db/types';
import type { Prescribed } from './session';

/**
 * A rep count far above the order: more than twice its top and at least 10 over it. On Nov 27 a squat warm-up
 * ordered at 5 was logged at 54. A + set and a timed set are meant to run long, so they are never asked about.
 */
export function repsTypo(p: Pick<Prescribed, 'kind' | 'repMax'> & Partial<Pick<Prescribed, 'timed'>>, a: Pick<ActualSet, 'reps'>): boolean {
  if (p.kind === 'amrap' || p.timed || a.reps === null || !(p.repMax > 0)) return false;
  return a.reps > Math.max(2 * p.repMax, p.repMax + 10);
}

/**
 * A done accessory set at under half its ordered load: usually another machine, or a total typed where the order
 * is per hand (walking lunge: 38.6 ordered, 15.9 to 20.4 logged on Nov 14). The same question as a set 10 %
 * heavier (Story 19): a different machine, or count it.
 */
export function muchLighter(p: Pick<Prescribed, 'kind' | 'kg' | 'assist'>, a: Pick<ActualSet, 'kg' | 'done'>): boolean {
  return a.done && a.kg !== null && a.kg > 0 && p.kind === 'accessory' && p.kg !== null && p.kg > 0 && !p.assist && a.kg < p.kg * 0.5;
}
