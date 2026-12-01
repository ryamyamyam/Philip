/**
 * Story 21 (D-044): copy for the Strength chart labels, the Goals list, the Progress estimation switch,
 * the custom export range and the Focus time meter. A lazy pack: loaded with the panels that use it.
 * Words only (no emoji); Philip's voice, never comments on body, weight or appearance; errors plain.
 */
import type { Vars } from './index';

export const s21Strings = {
  // Strength chart
  'chart.prLabel': 'PR {pr}',
  // Goals (Progress › Goals)
  'goals.row': 'Goal: {start} → {end} by {date}',
  'goals.inProgress': 'In progress',
  'goals.pastDate': 'In progress, past its date',
  'goals.reached': 'Reached {date}',
  'goals.reachedEarly': 'Reached {date} · {days} days early',
  'goals.ended': 'Ended',
  'goals.missed': 'Missed',
  'goals.cycleFrom': 'Cycle {n} (from {from})',
  'goals.cycleSpan': 'Cycle {n} ({from} to {to})',
  'goals.cycleCurrent': 'Current',
  'goals.cycleDone': 'Done',
  'goals.cycleEnded': 'Ended early',
  'goals.cycleReached': 'Reached {date}',
  // Progress estimation
  'est.viewAria': 'Show sets or estimated 1RM',
  'est.viewSets': 'Sets',
  'est.viewE1rm': 'Est. 1RM',
  'est.introE1rm': 'Each lift\'s estimated 1RM, week by week. Done weeks come from your sets; the rest is where you land if you hit my orders.',
  'est.legendE1rm': 'Big 4 ahead: the planned line on your Strength chart. Other lifts ahead: your heaviest order that week, done as ordered. Bodyweight and timed moves have no 1RM.',
  'est.plan': 'plan',
  'est.deltaUp': '+{d}',
  'est.deltaDown': '-{d}',
  'est.skipped': 'n/a',
  'est.skippedOne': 'one day n/a',
  // Export
  'export.custom': 'Custom',
  'export.from': 'From',
  'export.to': 'To',
  'export.range': '{from} to {to}',
  // Focus (PB-4.9, Story 21)
  'focus.change': 'Change focus',
  'focus.meter': '{days} days × {min} min: {used} / {total} min · {free} min free',
  'focus.meterAria': 'Lifting time this week',
  'focus.meterValue': '{used} of {total} minutes',
  'focus.dayLine': '{d}: {n} exercises · {min} / {budget} min',
  'focus.full': 'full',
  'focus.timeDraft': 'Draft: {days} days a week, {min} min a session. Saved with Yes, confirm; your food targets follow, as in Your time.',
  'focus.week': 'Work sets per calendar week at {n} days a week (block {b}), and how many days they land on (2x = twice a week). Main lifts included; upper chest counts as chest too.',
  'focus.covered': 'covered by upper chest',
  'focus.why.time': 'out of time',
  'focus.why.cap': 'session cap reached: needs another day',
  'focus.allFit': 'Every aim met inside your {budget} minutes. Nothing padded.',
  'focus.shortLine': 'Still short: {list}. Here is what would close it:',
  'focus.noSuggestion': 'No single change closes it. Put a muscle on Maintain or give me more time.',
  'focus.sug.minutes': '+10 min a session ({to})',
  'focus.sug.days': '+1 day a week ({to} days)',
  'focus.sug.maintain': '{m} on Maintain',
  'focus.sug.allOk': 'All on target.',
  'focus.rule': 'No fixed number of exercises: I fill each day up to your minutes, only toward each muscle\'s aim. At most 10 hard sets for one muscle in a session, 2 to 5 sets an exercise, 1 to 2 reps in reserve. PB-4.9, from my playbook.',
  'export.customHint': 'Back to your first logged workout, up to {weeks} weeks ahead. Done days show what you lifted.',
} as const;

export type S21Key = keyof typeof s21Strings;

export function t21(key: S21Key, vars?: Vars): string {
  const s: string = s21Strings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
