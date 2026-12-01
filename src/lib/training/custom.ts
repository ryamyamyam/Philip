/**
 * Story 19 (OBS-51786D): the owner's own exercises, for when no option in a slot fits his gym. Stored
 * on the training program (`customExercises`, optional, backups stay schemaVersion 1); this module
 * holds the copy the rest of the app reads, refreshed whenever the program is read or saved.
 * A custom exercise has no starting ratio: the first time it shows "Your pick", then his own log
 * drives it (double progression), like any swapped exercise (OBS-41CEBE: loads never carry across).
 */
import type { ExerciseInfo } from './exercises';

export type CustomKind = 'barbell' | 'pair' | 'machine' | 'bodyweight';
export const CUSTOM_KINDS: readonly CustomKind[] = ['machine', 'pair', 'barbell', 'bodyweight'];

export interface CustomExercise {
  /** `custom-<n>`; never reused. */
  id: string;
  name: string;
  kind: CustomKind;
  /** The menu row it belongs to, `D<day>-<slot>` (e.g. D3-A1): it is offered there in every block. */
  row: string;
  createdAt: number;
}

let current: readonly CustomExercise[] = [];

export function setCustomExercises(list: readonly CustomExercise[] | undefined): void {
  current = list ?? [];
}

export const customExercises = (): readonly CustomExercise[] => current;
export const isCustomId = (id: string): boolean => id.startsWith('custom-');
export const customById = (id: string): CustomExercise | undefined => (isCustomId(id) ? current.find((c) => c.id === id) : undefined);
export const customsForRow = (row: string): CustomExercise[] => current.filter((c) => c.row === row);

export function customInfo(kind: CustomKind): ExerciseInfo {
  if (kind === 'barbell') return { barbell: true };
  if (kind === 'pair') return { pair: true };
  if (kind === 'bodyweight') return { bodyweight: true };
  return {};
}

/** A clean name: trimmed, single spaces, 2–40 characters; null when unusable. */
export function cleanCustomName(raw: string): string | null {
  const s = raw.replace(/\s+/g, ' ').trim().slice(0, 40);
  return s.length >= 2 ? s : null;
}

export function nextCustomId(list: readonly CustomExercise[]): string {
  const max = list.reduce((m, c) => Math.max(m, Number(c.id.slice(7)) || 0), 0);
  return `custom-${max + 1}`;
}
