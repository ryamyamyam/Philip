/**
 * Story 33 strings: the reps-left ladder and its calibration set (OBS-31490F), carrying a logged weight
 * to the sets left (OBS-098875) and treadmill calibration (OBS-AEAF05). Same rules as en.ts: words only
 * (no emoji), Philip's voice for his lines, plain words for data and safety. Never comment on body,
 * weight or appearance.
 */
import type { Vars } from './index';

export const s33Strings = {
  // OBS-098875: a logged weight that is not the ordered one, with sets still to come.
  'carry.ask': 'That was {w}, not the {ordered} I ordered. Same weight for the sets left?',
  'carry.yes': 'Yes, {w} for the rest',
  'carry.no': 'No, keep the order',
} as const;

export type S33Key = keyof typeof s33Strings;

export function t33(key: S33Key, vars?: Vars): string {
  const s: string = s33Strings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
