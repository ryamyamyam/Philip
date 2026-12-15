/**
 * Story 28 (D-051): words for "My own menu". Philip's lines in his voice (short, persuasive, never about
 * body or weight); buttons, errors and the delete dialog in plain words. No emoji.
 */
import type { Vars } from '../../../i18n';

export const ownStrings = {
  title: 'Your menu',
  intro: 'You pick the moves today. I fill each one from last time with the next step. Change anything you like.',
  start: 'Start today’s workout',
  doneToday: 'Done today: {n} sets. Rest up, you earned it.',
  philipOpen: 'Philip’s workout is still open. Switch back to Philip’s plan in Settings › Training to finish it.',
  recentTitle: 'Your last workouts',
  recentLine: '{date}: {list}',
  none: 'No workouts logged yet.',

  add: 'Add exercise',
  search: 'Search exercises',
  recent: 'Recent',
  results: 'Exercises',
  noMatch: 'No match. Try another word.',
  close: 'Close',

  first: 'First time. Pick a weight you could lift {reps} times with 2 reps to spare.',
  last: 'Last time ({date}): {sets}',
  'step.add': 'You topped the range last time. Up one step.',
  'step.hold': 'Same weight, one more rep.',
  'step.drop': 'Lighter today. Rebuild the reps.',
  range: 'Aim: {min} to {max} reps',
  rangeTimed: 'Aim: {min} to {max} seconds',
  setN: 'Set {n}',
  weight: 'Weight ({unit})',
  reps: 'Reps',
  secs: 'Seconds',
  tick: 'Done',
  untick: 'Undo',
  addSet: 'Add set',
  removeSet: 'Remove last set',
  removeEx: 'Remove exercise',

  rest: 'Rest {time}',
  restSkip: 'Skip rest',
  finish: 'Finish workout',
  finished: 'Logged. Nice work.',
  discard: 'Discard workout',
  discardTitle: 'Discard this workout?',
  discardBody: 'The sets you entered today will be deleted. This cannot be undone.',
  discardConfirm: 'Discard',
  nothingDone: 'Tick at least one set to finish, or discard the workout.',

  'mode.title': 'Plan',
  'mode.philip': 'Philip’s plan',
  'mode.own': 'My own menu',
  'mode.hintPhilip': 'Philip picks every exercise, weight and set on his 4-week cycle.',
  'mode.hintOwn': 'You list what you do each workout and Philip fills weights from last time. His plan waits where it stopped; switch back any time.',
  'mode.busy': 'Finish or discard the open workout first.',
} as const;

export type OwnKey = keyof typeof ownStrings;

export function to(key: OwnKey, vars?: Vars): string {
  const s: string = ownStrings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
