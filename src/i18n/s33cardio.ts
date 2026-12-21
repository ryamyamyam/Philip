/**
 * Story 33 strings for treadmill calibration (OBS-AEAF05), shown by the cardio card alone. Same rules as en.ts: words only (no emoji), Philip's voice for his lines,
 * plain words for data and safety. Never comment on body, weight or appearance.
 * Kept apart from s33.ts so each lazy chunk carries only the words it shows (D-030 budgets).
 */
import type { Vars } from './index';

export const s33CardioStrings = {
  'cal.open': 'Check this against the machine',
  'cal.hint': 'Walk a few minutes, then type the distance its own display shows. I work the rest out from that.',
  'cal.distance': 'Distance shown',
  'cal.unitLabel': 'Distance unit',
  'cal.mi': 'miles',
  'cal.km': 'km',
  'cal.save': 'Save what it measured',
  'cal.cancel': 'Not now',
  'cal.need': 'Set a speed and walk at least {n} minutes, then I can check it.',
  'cal.bad': 'That does not divide into a believable speed. Check the distance and the minutes.',
  'cal.saved': 'Measured {mph} mph where I had you at {from}. Saved for this machine.',
  'cal.mph': '{mph} mph, measured on this machine',
  'cal.again': 'Measure it again',
} as const;

export type S33CardioKey = keyof typeof s33CardioStrings;

export function t33c(key: S33CardioKey, vars?: Vars): string {
  const s: string = s33CardioStrings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
