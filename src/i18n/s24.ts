/**
 * Story 24 strings (D-047): rest by exercise type, hard sets, supersets, lats and mid back, the goal rate
 * check and body measurements. Same rules as en.ts: words only (no emoji), Philip's voice for his lines,
 * plain words for data and safety. Never comment on body, weight or appearance.
 */
import type { Vars } from './index';

export const s24Strings = {
  // PB-5.7 supersets (workout)
  'pair.first': 'Superset with {name}. Go straight to it after each set, then rest.',
  'pair.second': 'Superset with {name}. Rest after this one, then start the next round.',
  'pair.split': 'Split pair',
  // PB-4.10 drop-off
  'drop.rest': 'Your reps fell off last time. 30 seconds more rest today, so every set counts.',
  'drop.set': 'Reps fell off two sessions running. One set fewer and 30 seconds more rest. Quality over filler.',
  // Focus: hard sets, the back split
  'focus.replan': 'Back is now two groups: lats for width and mid back for rows. Open Focus and confirm so Philip re-plans.',
  // D-066: a focus planned before the press counted half for shoulders.
  'focus.replanCount': 'I now count the overhead press as half a set for your side delts, so your shoulder plan came out light. Open Focus and confirm so I re-plan it.',
  'focus.hardTitle': 'Last 7 days: hard sets',
  'focus.hardLine': '{hard} hard of {done} done',
  'focus.hardNote': 'A set counts as hard when it leaves 4 or fewer reps in the tank (your logged number, else my estimate from the load) and stays within 3 reps of your first set. The rest are filler.',
  // Goal rate check (PB-2.3)
  'rate.fast': 'This pace is {pct} % a week. My playbook says {min}–{max} % for your training age, or the extra mostly lands as fat.',
  'rate.slow': 'This pace is {pct} % a week, slower than my playbook\'s {min}–{max} %.',
  'rate.fix': 'Use {date} instead',
  'rate.keep': 'Keep my date',
  'rate.active': 'Your current goal runs at {pct} % a week. My playbook says {min}–{max} % for you, which puts the date around {date}. Update goals and I will re-plan it.',
  'rate.move': 'Update goals',
  'rate.leave': 'Leave it',
  // Measurements (Progress › Body)
  'body.waist': 'Waist (cm)',
  'body.shoulders': 'Shoulders (cm)',
  'body.measureTitle': 'Measurements',
  'body.waistRow': 'Waist',
  'body.shouldersRow': 'Shoulders',
  'body.ratio': 'Shoulder to waist',
  'body.measureHint': 'Optional. Tape at the navel for the waist, around the widest part for the shoulders.',
  'body.none': 'No measurements yet.',
  'body.change': '{d} since {date}',
} as const;

export type S24Key = keyof typeof s24Strings;

export function t24(key: S24Key, vars?: Vars): string {
  const s: string = s24Strings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
