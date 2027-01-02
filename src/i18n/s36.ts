/**
 * Story 36 (OBS-8C73DF): the goal-body countdown on the Big 4. Numbers only; never about how a body
 * looks. No emoji.
 */
import type { Vars } from './index';

export const s36Strings = {
  'gb.title': 'What your goal body lifts',
  'gb.how': 'The lift expected of you at your goal weight and body fat, from what you lift now and how much more lean mass the goal body carries. It follows the same planned line as the charts above. A model of your own trend, not a promise.',
  'gb.row': '{w} · {days} days ({date})',
  'gb.reached': '{w} · already there',
  'gb.flat': '{w} · this plan does not climb to it',
  'fig.title': 'Your shape by the numbers',
  'fig.how': 'Drawn from your height, weight and body fat. Where a body carries its mass is individual and no formula knows that, so this is a schematic of the numbers, not a picture of you and not how you will look.',
  'fig.now': 'Now · {kg} kg · {bf} %',
  'fig.goal': 'Goal · {kg} kg · {bf} %',
  'fig.rings': 'Show measurement rings',
  // D-067: the slider between now and the goal.
  'fig.slide': 'Slide from now to your goal',
  'fig.between': 'On the way · {kg} kg · {bf} %',
  'fig.atGoal': 'At your goal · {kg} kg · {bf} %',
  'fig.side': 'Side view',
  'fig.chest': 'Chest',
  'fig.waist': 'Waist',
  'fig.hips': 'Hips',
  'fig.cm': '{n} cm',
  'fig.need': 'Log a body-fat reading and this fills in.',
  'gb.need': 'Set a goal with a body-fat line and log a body-fat reading, and this fills in.',
  'ex.open': 'Try other numbers',
  'ex.close': 'Back to my numbers',
  'ex.title': 'What these numbers look like',
  'ex.weight': 'Weight',
  'ex.bf': 'Body fat',
  'ex.lean': 'Lean mass {kg}, fat {fat}.',
  // Story 38: the explorer showed exact-looking numbers on a stock mannequin and called every figure
  // "Now", whatever had been scrolled to. It now says which of the two you are looking at, marks where
  // you actually are on both scrolls, and calls itself a rough guide rather than a forecast.
  'ex.guide': 'A rough guide, not a prediction. The figure is built from a set of standard builds at your height, so read it as a direction, not a forecast of your own.',
  'ex.atNow': 'Where you are now · {kg} kg · {bf} %',
  'ex.trying': 'Trying · {kg} kg · {bf} %',
  'ex.yours': 'You are at {kg} and {bf} % now.',
  'ex.mark': ' · now',
  'ex.how': 'A model of the two numbers at your height, not a photograph and not a promise. Where a body carries its mass is individual, and no formula knows that.',
  'ex.clamped': 'Past this the figure stops changing: it is drawn from a set of builds, and these numbers sit outside them.',
  'ex.use': 'Use these as my goal',
  'ex.used': 'Opening Update goals with {kg} and {bf} %.',
} as const;

export type S36Key = keyof typeof s36Strings;

export function t36(key: S36Key, vars?: Vars): string {
  const s: string = s36Strings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
