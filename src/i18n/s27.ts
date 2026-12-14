/**
 * Story 27 strings (D-050): QA batch on 0.26.1. Same rules as en.ts: words only (no emoji), Philip's voice
 * for his lines, plain words for data, errors and safety. Never comment on body, weight or appearance.
 */
import type { Vars } from './index';

export const s27Strings = {
  // OBS-62FA80: a first-time estimate is re-set from the first set
  'cal.reset': 'Now I know where you stand on this one. Rest of the sets: {w} × {reps}.',
  'cal.same': 'Right on my guess. Keep it rolling.',
  // OBS-03B5D8 / OBS-6CDF91
  'opt.holdLight': 'Stay at {w}, aim for {n} reps',
  'opt.swapEasier': 'Swap to an easier exercise',
  'heavy.ask': 'How many reps did you get?',
  'heavy.send': 'Tell Philip',
  'miss.light': 'That is already the lightest weight. We keep it and trim the reps, or switch to something kinder.',
  // OBS-42E6EF: every note gets an answer at once
  'note.load': 'Got it: {w} it is. I will log that and set the sets left to match.',
  'opt.noteLoad': 'Use {w} for this set and the sets left',
  'note.heard': 'Heard you. I read every note and answer it in your report when you finish.',
  'note.offline': 'I cannot reach my notes right now. Your note is saved and I answer it in your report when you finish.',
} as const;

export type S27Key = keyof typeof s27Strings;

export function t27(key: S27Key, vars?: Vars): string {
  const s: string = s27Strings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
