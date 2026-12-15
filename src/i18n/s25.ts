/**
 * Story 25 strings (D-048): logged reps in reserve and the training-max step explained. Same rules as
 * en.ts: words only (no emoji), Philip's voice for his lines, plain words for data. Never comment on body,
 * weight or appearance.
 */
import type { Vars } from './index';

export const s25Strings = {
  // PB-4.12: asked on the last work set of each exercise, after it is ticked done.
  'rir.ask': 'Last set. How many more clean reps did you have?',
  'rir.n': '{n} more',
  'rir.five': '5 or more',
  // PB-4.13: the TM step, per lift, on the cycle briefing.
  'tm.title': 'Your training max',
  'tm.hit': '{lift}: {from} to {to}. You hit the sets that decide it.',
  'tm.miss': '{lift}: stays at {from}. A deciding set came up short or felt harder than ordered.',
  'tm.missTwice': '{lift}: {from} to {to}. Two short cycles in a row, so we reset lower and build back.',
  'tm.pain': '{lift}: stays at {from}. You flagged pain, so no step up.',
  'tm.unrated': '{lift}: stays at {from} for now. Rate the reps you had left on its last sets below and it moves.',
  // Story 29 (D-052, item 1): unrated sets asked at Finish and in the cycle briefing.
  'rir.finishTitle': 'Reps left on your last sets',
  'rir.finishLine': 'Rate these and your training max can move next cycle. You can finish without it.',
  'rir.setLabel': '{name}, set {n}: {set}. Reps left?',
  'rir.briefLabel': '{date}, set {n}: {set}. Reps left?',
  'tm.none': '{lift}: stays at {from}. No deciding set was logged.',
  'tm.skip': '{lift}: stays at {from}. Its + sets since the break were not all hit.',
} as const;

export type S25Key = keyof typeof s25Strings;

export function t25(key: S25Key, vars?: Vars): string {
  const s: string = s25Strings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
