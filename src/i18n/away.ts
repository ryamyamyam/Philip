/**
 * Story 19 (D-042, PB-9.1): the Time away panel's copy, a lazy pack loaded with the panel only. Words
 * only (no emoji); Philip's voice, never comments on body, weight or appearance.
 */
import type { Vars } from './index';

export const awayStrings = {
  'away.ask': 'Gone a while: {from} to {to} without a workout. Were you away?',
  'away.yes': 'Yes, I was away',
  'away.no': 'No',
  'away.log': 'Log a break',
  'away.logHint': 'Going away? Mark the dates now. I won’t count them as missed and I’ll keep quiet until you’re back.',
  'away.title': 'Time away',
  'away.from': 'From',
  'away.to': 'To',
  'away.activity': 'While away',
  'away.act.none': 'Nothing',
  'away.act.light': 'Some walking or light activity',
  'away.act.trained': 'Trained somewhere else',
  'away.days': '{n} days away.',
  'away.tier.deload': 'Up to a week off is your deload. You pick up where you stopped, same loads.',
  'away.tier.week90': 'First {n} workouts back at 90% of the loads with fewer sets. Then we climb again.',
  'away.tier.week85': 'First {n} workouts back at 85% of the loads with fewer sets. Then we climb again.',
  'away.tier.reentry2': 'Two weeks to ease back in: {n} workouts at about 78% of the loads with fewer sets.',
  'away.tier.reset': 'Over four weeks off: your training maxes drop to 90%, then {n} lighter workouts with fewer sets.',
  'away.basis': 'PB-9.1, from my playbook.',
  'away.shift': 'Shift everything',
  'away.shiftWhy': 'The rest of the cycle and your goal date move by {n} days.',
  'away.keep': 'Keep my dates',
  'away.keepWhy': 'The {n} workouts in that time are skipped, so the cycle still ends on its old day.',
  'away.keepNone': 'No workouts fell in that time, so nothing is skipped.',
  'away.pick': 'my pick',
  // Story 39 (W-B11): the weight of the first workout back, at the re-entry's lighter load.
  'away.topSet': 'First workout back: top set {w}.',
  'away.goalDay': 'Last workout of the cycle: {from} to {to}',
  'away.deadline': 'Goal date: {from} to {to}',
  'away.confirm': 'Yes, confirm',
  'away.cancel': 'Cancel',
  'away.bad': 'Pick a From date on or before the To date, at most 90 days apart.',
  'away.overlap': 'Those dates overlap a break you already logged.',
  'away.failed': 'Could not save the break. Try again.',
  'away.done': 'Welcome back. Your plan is rearranged. Step on the scale when it suits you, no rush.',
  'away.donePlanned': 'Break saved. Those days won’t count as missed. Enjoy it.',
  'away.list': 'Breaks this cycle',
  'away.item': '{from} to {to}, {n} days',
  'away.undo': 'Undo',
  'away.undone': 'Break removed. Your plan is back as it was.',
} as const;

export type AwayKey = keyof typeof awayStrings;

export function ta(key: AwayKey, vars?: Vars): string {
  const s: string = awayStrings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
