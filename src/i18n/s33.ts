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
  // OBS-31490F: "it's very hard to imagine how many clean sets I can do more". Guessing a number outright
  // is the hard part, so he is asked one yes/no at a time instead.
  'ladder.q1': 'Could you have done one more clean rep?',
  'ladder.qn': 'And {n} more?',
  'ladder.q5': 'Five or more?',
  'ladder.yes': 'Yes',
  'ladder.no': 'No',
  'ladder.change': 'Change it',
  // The calibration set: the only way to find out how far off his guesses run.
  'cal.set.ask':
    'Test set today: take the last set to the point where the next clean rep is not there. No grinding, no form falling apart. Log what you get. Every few weeks I check one lift this way, and it is how I find out what your "two left" is really worth.',
  'bias.under': 'On {lift} you had about {n} more reps than you thought. Aim a little lower next time.',
  'bias.over': 'On {lift} you ran out about {n} reps earlier than you thought. Aim a little higher next time.',
  'bias.close': 'On {lift} your guess was within a rep. That is a good gauge.',
  // OBS-AEAF05: the machine's own distance is the one number it can prove, so the speed stops being a guess.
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

export type S33Key = keyof typeof s33Strings;

export function t33(key: S33Key, vars?: Vars): string {
  const s: string = s33Strings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
