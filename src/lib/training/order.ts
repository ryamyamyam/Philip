/**
 * The owner's exercise order for a day (Story 7, OBS-F52773). Pure.
 *
 * "Sometimes I want to do A2 before A1 because the machines are on the same floor." The order is
 * remembered per program day and can be changed in every session. Story 22 (PB-5.4, owner 2026-12-04):
 * the main lift can move too (incline before bench when upper chest is the priority). By default it
 * stays first; a main lift done after other work is read as fatigued (`mainAfterWork`).
 */
import type { SessionSlot } from './session';
import { isExtraSlot } from './exercises';

export const DEFAULT_ORDER: readonly SessionSlot[] = ['main', 'A1', 'A2', 'B'];
const ACCESSORY: readonly SessionSlot[] = ['A1', 'A2', 'B'];
const known = (s: string): s is SessionSlot => s === 'main' || (ACCESSORY as readonly string[]).includes(s) || isExtraSlot(s);

/**
 * A valid order: each slot once (unknown slots dropped). Missing accessories go to the end; a missing
 * main lift goes first. Story 21: extra Focus slots (C1, …) keep their place when the order lists them.
 */
export function normalizeOrder(order: readonly string[] | null | undefined): SessionSlot[] {
  const seen = new Set<SessionSlot>();
  const out: SessionSlot[] = [];
  for (const s of order ?? []) {
    if (known(s) && !seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  }
  for (const s of ACCESSORY) if (!seen.has(s)) out.push(s);
  return seen.has('main') ? out : ['main', ...out];
}

/** Sorts a day's exercises into the given order. Slots not in the order keep their place at the end. */
export function applyOrder<T extends { slot: SessionSlot }>(exercises: readonly T[], order: readonly string[] | null | undefined): T[] {
  const o = normalizeOrder(order);
  const rank = (s: SessionSlot) => {
    const i = o.indexOf(s);
    return i === -1 ? o.length : i;
  };
  return [...exercises].sort((a, b) => rank(a.slot) - rank(b.slot));
}

/** The slots in the order the exercises are listed. */
export const orderOf = (exercises: readonly { slot: SessionSlot }[]): SessionSlot[] => normalizeOrder(exercises.map((e) => e.slot));

/** Can the exercise at `index` move one place up (-1) or down (+1)? Story 22: every exercise can move. */
export function canMove(exercises: readonly { slot: SessionSlot }[], index: number, dir: -1 | 1): boolean {
  return !!exercises[index] && !!exercises[index + dir];
}

/** Moves one exercise a place up or down; returns the same array when the move isn't allowed. */
export function moveExercise<T extends { slot: SessionSlot }>(exercises: readonly T[], index: number, dir: -1 | 1): T[] {
  if (!canMove(exercises, index, dir)) return [...exercises];
  const next = [...exercises];
  const a = next[index] as T;
  next[index] = next[index + dir] as T;
  next[index + dir] = a;
  return next;
}

/**
 * Story 10 (OBS-DD5F16): drag-to-reorder. Moves the item at `from` to `to` in one step. Story 22: the
 * main lift moves like the rest. Out-of-range moves return a copy unchanged.
 */
export function moveTo<T extends { slot: SessionSlot }>(exercises: readonly T[], from: number, to: number): T[] {
  const next = [...exercises];
  const item = next[from];
  if (!item || to < 0 || to >= next.length) return next;
  next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export { mainAfterWork } from './mainOrder';

/** Where a dragged row lands: the number of other rows whose vertical midpoint is above the finger. */
export function dropIndex(midpoints: readonly number[], y: number, from: number): number {
  let above = 0;
  midpoints.forEach((m, k) => {
    if (k !== from && m < y) above++;
  });
  return above;
}
