/**
 * Story 20 (D-043): copy for the gap confession, the PB-9.2 deload question and Focus (PB-4.9). A lazy
 * pack: loaded with the panels that use it. Words only (no emoji); Philip's voice, never comments on
 * body, weight or appearance; errors plain.
 */
import type { Vars } from './index';

export const s20Strings = {
  // Gaps he already came back from
  'gap.askPast': 'Looks like you were off {from} to {to}. Were you away?',
  'gap.tell': 'Tell Philip about a gap',
  'gap.tellHint': 'Skipped a stretch and telling me only now? Give me the dates and I will sort the plan.',
  'gap.back.one': 'One workout done since you came back, so no lighter week is needed.',
  'gap.back.many': '{n} workouts done since you came back, so no lighter week is needed.',
  'gap.backShift': 'Your goal date moves by {n} days. The workouts already moved with you.',
  'gap.food': 'Food targets and history for those days stay as they were.',
  // PB-9.2
  'deload.ask': 'Your deload is up next, {date}. Your {n} days off ended {end} and already rested you.',
  'deload.skip': 'Skip the deload. Your time off already did its job.',
  'deload.pick': 'my pick',
  'deload.keep': 'Keep the deload',
  'deload.stepAll': 'Skip it and all four training maxes step up: every + set since you came back hit.',
  'deload.stepSome': 'Skip it and {up} step up. {same} repeat their training max: their + sets since you came back fell short or are not done yet.',
  'deload.stepNone': 'Skip it and every training max repeats: no + set since you came back hit yet.',
  'deload.basis': 'PB-9.2, from my playbook.',
  'deload.skipped': 'Deload skipped. Set up the next cycle and we go.',
  'deload.kept': 'Deload stays. Easy week, then we climb.',
  'deload.failed': 'Could not save that. Try again.',
  'deload.undo': 'Undo',
  'deload.undone': 'Deload is back on the plan.',
  'deload.undoLine': 'You skipped the deload. Changed your mind?',
  'deload.and': ' and ',
  // Focus (PB-4.9)
  'focus.title': 'Focus',
  'focus.hint': 'Which muscles to push. The Big 4 days, the wave and the main lifts stay; only the extra exercises change.',
  'focus.summaryAll': 'Every muscle on Grow: the menu as it is.',
  'focus.summaryMore': 'Grow more: {list}.',
  'focus.summaryMaintain': 'Maintain: {list}.',
  'focus.summaryFrom': 'Since week {w} of cycle {c}.',
  'focus.open': 'Set focus',
  'focus.level.more': 'Grow more',
  'focus.level.grow': 'Grow',
  'focus.level.maintain': 'Maintain',
  'focus.m.upperChest': 'Upper chest',
  'focus.m.chest': 'Chest',
  'focus.m.back': 'Back',
  'focus.m.shoulders': 'Shoulders and side delts',
  'focus.m.rearDelts': 'Rear delts',
  'focus.m.arms': 'Arms',
  'focus.m.core': 'Core',
  'focus.m.quads': 'Quads',
  'focus.m.hamsGlutes': 'Hamstrings and glutes',
  'focus.m.calves': 'Calves',
  'focus.preview': 'Preview',
  'focus.col.muscle': 'Muscle',
  'focus.col.now': 'Now',
  'focus.col.after': 'After',
  'focus.col.aim': 'Aim',
  'focus.aim.more': '14 to 18',
  'focus.aim.maintain': '4 to 6',
  'focus.aim.grow': 'as now',
  'focus.st.short': 'short',
  'focus.st.over': 'over',
  'focus.st.ok': 'on aim',
  'focus.days': '{n}x',
  'focus.week': 'Work sets a week in block {b} and how many days they land on (2x = twice a week), main lifts included. Upper chest counts as chest too.',
  'focus.over': 'Day {d}: about {min} min, over your {budget} min.',
  'focus.fits': 'Every day fits your {budget} minutes.',
  'focus.short': 'No free slot left to reach the aim for {list}. Put another muscle on Maintain to make room.',
  'focus.from': 'Starts week {w} of cycle {c}. Workouts before that keep the menu they have.',
  'focus.rir': 'Every set stays at 1 to 2 reps in reserve. Maintain keeps the loads heavy. PB-4.9, from my playbook.',
  'focus.swapsKept': 'Your swaps and own exercises stay wherever they still fit the slot.',
  'focus.confirm': 'Yes, confirm',
  'focus.cancel': 'Cancel',
  'focus.saved': 'Focus set. The menu changes from week {w} of cycle {c}.',
  'focus.cleared': 'Back to Grow everywhere: the menu as it was.',
  'focus.failed': 'Could not save the focus. Try again.',
  'focus.noChange': 'Every muscle on Grow: nothing changes.',
  'focus.tagMoved': 'Focus: now {m}, {n} sets',
  'focus.tagSets': 'Focus: {n} sets (was {was})',
  'focus.report': 'Focus: {text}',
} as const;

export type S20Key = keyof typeof s20Strings;

export function t20(key: S20Key, vars?: Vars): string {
  const s: string = s20Strings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
