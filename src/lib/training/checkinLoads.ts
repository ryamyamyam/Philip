/**
 * Story 27 (D-050): the check-in additions, in their own lazy chunk (the workout chunk's 30 KB budget):
 * first set re-sets a first-time estimate, only real load choices, the lightest weight, a note's weight,
 * and "I need more time". Pure.
 */
import type { SessionExercise } from '../../db/types';
import { exerciseInfo, type ExerciseId } from './exercises';
import { fromUnit, type BarSetup, type PlateUnit } from './plates';
import { applyTodayChange, loadDirection, NO_CHANGE, only, remainingWork, type CheckinOption, type TodayChange } from './checkin';

/** Work sets (not warm-ups) logged as done, in order. */
const doneWork = (ex: SessionExercise) =>
  ex.prescription.filter((p) => p.kind !== 'warmup' && ex.actual.find((a) => a.order === p.order)?.done);

/**
 * Story 27 (OBS-62FA80): the set just ticked is the first work set on a first-time estimate (or the feeler
 * set on a new machine, PB-8.6). Philip sets the rest from it instead of calling it a miss.
 */
export function isFirstEstimateSet(ex: SessionExercise, order: number): boolean {
  const done = doneWork(ex);
  if (done.length !== 1 || done[0]!.order !== order) return false;
  const uncalibratedMachine = !!ex.machineId && ex.machineRatio === undefined;
  return uncalibratedMachine || ex.prescription.some((p) => p.kind !== 'warmup' && p.estimate);
}

/**
 * Story 27 (OBS-62FA80): the change that re-sets the open sets of a first-time estimate from the first
 * set he logged (either way, heavier or lighter). Null when the set matched the order (nothing to fix),
 * nothing was lifted, or a new machine is calibrating itself (PB-8.6 already does that).
 */
export function estimateCalibration(ex: SessionExercise, order: number): TodayChange | null {
  if (!isFirstEstimateSet(ex, order) || (ex.machineId && ex.machineRatio === undefined)) return null;
  if (remainingWork(ex).length === 0) return null;
  const p = ex.prescription.find((x) => x.order === order);
  const a = ex.actual.find((x) => x.order === order);
  if (!p || !a || p.kg === null || a.kg === null || !(a.kg > 0) || a.reps === null || a.reps < 1) return null;
  const target = p.targetReps ?? p.repMin;
  if (Math.abs(a.kg - p.kg) < 1e-6 && a.reps >= p.repMin && a.reps <= p.repMax && Math.abs(a.reps - target) <= 1) return null;
  return { ...NO_CHANGE, fromSet: { kg: a.kg, reps: a.reps }, calibrate: true };
}

/**
 * Story 27 (OBS-6CDF91, OBS-03B5D8): only real choices. A load option must land on a different weight
 * than today's in the unit he reads (`fmt`), in its own direction, and on a weight no earlier option
 * already offers. "Drop to 100 lb" from 100 lb (45.0 vs 45.4 kg, both shown as 100 lb) is gone.
 */
export function usefulLoadOptions<T extends CheckinOption & { previewKg?: number }>(opts: readonly T[], nowKg: number | null, fmt: (kg: number) => string): T[] {
  const now = nowKg === null ? null : fmt(nowKg);
  const seen = new Set<string>();
  return opts.filter((o) => {
    if (o.previewKg === undefined || o.id === 'ai') return true;
    if (nowKg !== null && nowKg > 0 && !(o.previewKg > 0)) return false;
    const shown = fmt(o.previewKg);
    const dir = loadDirection(o.change);
    if (shown === now || seen.has(shown)) return false;
    if (nowKg !== null && dir !== 0 && Math.sign(o.previewKg - nowKg) !== dir) return false;
    seen.add(shown);
    return true;
  });
}

/**
 * Story 27 (OBS-03B5D8): "Too heavy" when no lighter weight is left to offer (the lightest dumbbell).
 * Philip keeps the weight and lowers the rep target to the bottom of the range, and offers an easier
 * exercise from the approved swaps. Added in front of the options only when no load option survived.
 */
export function lightestOptions(ex: SessionExercise, opts: readonly CheckinOption[]): CheckinOption[] {
  if (opts.some((o) => o.group === 'load')) return [];
  const first = remainingWork(ex)[0];
  if (!first || first.kg === null || !(first.kg > 0) || first.assist) return [];
  if (exerciseInfo(ex.exerciseId as ExerciseId)?.noLoad) return [];
  const out: CheckinOption[] = [];
  const target = first.targetReps ?? first.repMin;
  if (first.repMin < first.repMax && target > first.repMin && !opts.some((o) => o.group === 'reps'))
    out.push({ id: 'holdLight', group: 'reps', scope: 'exercise', change: only({ targetReps: first.repMin }) });
  if (ex.slot !== 'main') out.push({ id: 'swapEasier', group: 'sets', scope: 'exercise', change: NO_CHANGE });
  return out;
}

/**
 * Story 27 (OBS-42E6EF): the weight a note says he used, in kg per hand/side as orders are stored.
 * "I did each side 5lbs", "2*5lb", "2 x 12.5 kg", "used 20 lb". A bare number without a unit is read in
 * his plate unit only in the "2 x N" form. Null when the note names no weight (or more than one).
 */
export function noteLoad(note: string, unit: PlateUnit): { kg: number; perHand: boolean } | null {
  const n = note.toLowerCase().replace(/(\d),(\d)/g, '$1.$2');
  const kgOf = (v: number, u: string | undefined): number => {
    const isKg = u ? /^k/.test(u) : unit === 'kg';
    return isKg ? v : fromUnit(v, 'lb');
  };
  const pair = /\b2\s*[x*×]\s*(\d+(?:\.\d+)?)\s*(lbs?|pounds?|kgs?|kilos?)?/.exec(n);
  if (pair) {
    const v = Number(pair[1]);
    return v > 0 && v <= 250 ? { kg: kgOf(v, pair[2]), perHand: true } : null;
  }
  const all = [...n.matchAll(/(\d+(?:\.\d+)?)\s*(lbs?|pounds?|kgs?|kilos?)\b/g)];
  if (all.length !== 1) return null;
  const v = Number(all[0]![1]);
  if (!(v > 0) || v > 500) return null;
  const perHand = /\b(each|per)\s+(side|hand|arm|leg|dumbbell|db)\b|\beach\b/.test(n);
  return { kg: kgOf(v, all[0]![2]), perHand };
}

/** Story 27 (OBS-5A88D2): "I need more time": 30 s more rest on this exercise's sets left, remembered for the review. */
export const MORE_TIME_SEC = 30;
export function needMoreTime(ex: SessionExercise, bar: BarSetup, unit: PlateUnit): SessionExercise {
  const next = remainingWork(ex).length ? applyTodayChange(ex, only({ restExtraSec: MORE_TIME_SEC }), bar, unit) : ex;
  return { ...next, restMore: (ex.restMore ?? 0) + 1 };
}
