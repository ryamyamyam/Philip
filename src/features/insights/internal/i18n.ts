/**
 * Story 28 (D-051): words for Talk to Philip's check-ins. Philip's lines in his voice; labels, errors and
 * the copy note in plain words. No emoji.
 */
import type { Vars } from '../../../i18n';

export const insightStrings = {
  'chip.week': 'Weekly check-in',
  'chip.month': 'Monthly review',
  'chip.long': 'Long-term',
  'chip.stall': 'What is stalling?',
  'chip.stallQ': 'Which of my lifts or exercises have stalled for 3 or more sessions, and what does the playbook say I should do about each one?',
  'chip.cycle': 'Before the next cycle',
  'chip.cycleQ': 'Before my next cycle starts: what went well this cycle, what did not, and what should I change going in?',
  'title.week': 'Weekly check-in',
  'title.month': 'Monthly review',
  'title.long': 'Long-term review',
  range: '{from} to {to}',
  food: 'Food logged',
  foodVal: '{n} of {days} days',
  kcal: 'Calories',
  kcalVal: '{avg} avg, target {target}',
  kcalNoTarget: '{avg} avg',
  protein: 'Protein',
  proteinVal: '{avg} g avg, target {target} g',
  proteinNoTarget: '{avg} g avg',
  proteinDays: 'Protein days hit',
  proteinDaysVal: '{n} of {days}',
  workouts: 'Workouts',
  workoutsVal: '{n} of {planned} planned',
  weight: 'Weight trend',
  weightVal: '{from} to {to} ({rate} a week)',
  weightGoal: 'Goal pace',
  weightGoalVal: '{rate} a week',
  noFood: 'No food logged in this period.',
  noWeight: 'Not enough weigh-ins for a trend.',
  liftsTitle: 'Estimated 1-rep max',
  noLifts: 'No Big 4 sets logged in this period.',
  ask: 'Get Philip’s take',
  thinking: 'Philip is reading your numbers…',
  error: 'Philip could not answer right now. The numbers above are still yours; try again in a minute.',
  noKey: 'Add a Gemini key in Settings and Philip writes these up for you. Meanwhile, copy the numbers for Claude.',
  copy: 'Copy numbers for Claude',
  copied: 'Copied.',
  copyFailed: 'Could not copy. Select the numbers and copy them by hand.',
  copyIntro: 'Here are my numbers from Philip, my training app. Give me a short coach’s review and 3 things to do next week.',
  me: '{title}, please.',
  next: 'Next week:',
  replan: 'These numbers point at a plan change. Update goals is where we do it.',
  close: 'Close',
  loading: 'Counting…',
} as const;

export type InsightKey = keyof typeof insightStrings;

export function ti(key: InsightKey, vars?: Vars): string {
  const s: string = insightStrings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
