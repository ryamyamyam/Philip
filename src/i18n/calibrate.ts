/**
 * Story 26 strings: the weekly calorie check (PB-2.4). A lazy pack like playbook.ts, so the first
 * screen's budget doesn't move. Words only (no emoji). Philip's voice for his line; the numbers and the
 * rule are plain. Paces are data about the plan, never a comment on body, weight or appearance.
 */
import type { Vars } from './index';

export const calibrateStrings = {
  'cal26.title': 'Weekly calorie check',
  'cal26.lineDown': 'Two weeks in a row off the planned pace. Small fix, same goal: {n} kcal a day less, protein untouched. Say yes and it starts today.',
  'cal26.lineUp': 'Two weeks in a row off the planned pace. Small fix, same goal: {n} kcal a day more, protein untouched. Say yes and it starts today.',
  'cal26.pace': 'Pace (weight trend)',
  'cal26.week': 'Week of {date}',
  'cal26.rate': '{rate}% a week',
  'cal26.planned': 'Plan',
  'cal26.tolerance': 'Within {tol} points of the plan counts as on pace.',
  'cal26.maint': 'Measured maintenance (last 28 days, food log vs weight trend): about {kcal} kcal a day.',
  'cal26.maintNone': 'Measured maintenance: not enough logs in the last 28 days yet, so this rests on the pace alone.',
  'cal26.targets': 'Daily targets',
  'cal26.now': 'Now',
  'cal26.new': 'New',
  'cal26.macros': '{kcal} kcal · P {p} g · F {f} g · C {c} g',
  'cal26.why': 'PB-2.4: off the target pace two weeks running means ±150 to 200 kcal a day, from carbs and fat, never protein. Carbs and fat keep their current ratio, and training days still get their extra carbs.',
  'cal26.yes': 'Yes, apply',
  'cal26.no': 'Not now',
  'cal26.noNote': 'Not now: I check again in 2 weeks.',
  'cal26.applied': 'New targets saved from today.',
  'cal26.gone': 'Nothing to change this week.',
} as const;

export type CalibrateKey = keyof typeof calibrateStrings;

export function tc(key: CalibrateKey, vars?: Vars): string {
  const s: string = calibrateStrings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
