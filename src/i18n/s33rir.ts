/**
 * Story 33 strings for the reps-left ladder (OBS-31490F), shown by RirAsk alone. Same rules as en.ts: words only (no emoji), Philip's voice for his lines,
 * plain words for data and safety. Never comment on body, weight or appearance.
 * Kept apart from s33.ts so each lazy chunk carries only the words it shows (D-030 budgets).
 */
import type { Vars } from './index';

export const s33RirStrings = {
  'ladder.q1': 'Could you have done one more clean rep?',
  'ladder.qn': 'And {n} more?',
  'ladder.q5': 'Five or more?',
  'ladder.yes': 'Yes',
  'ladder.no': 'No',
  'ladder.change': 'Change it',
} as const;

export type S33RirKey = keyof typeof s33RirStrings;

export function t33r(key: S33RirKey, vars?: Vars): string {
  const s: string = s33RirStrings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
