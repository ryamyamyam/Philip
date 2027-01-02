/**
 * Story 19 strings (D-042): more swap options and the owner's own exercises, the "Different machine"
 * tag, Time away (PB-9) and the Progress takeaways and charts. A lazy pack like s17/s18. Words only
 * (no emoji); Philip's voice for his lines, plain words for data and errors. Never comments on body,
 * weight or appearance.
 */
import type { Vars } from './index';

export const s19Strings = {
  // Swaps (OBS-51786D)
  'more.open': 'More options ({n})',
  'more.close': 'Fewer options',
  'more.hint': 'Same muscles, other kit. The ones marked "no machine" need dumbbells, a bench or your body only.',
  'more.free': 'no machine',
  'more.mine': 'yours',
  'own.add': 'Add my own exercise',
  'own.title': 'Your own exercise',
  'own.name': 'Name',
  'own.namePh': 'e.g. Banded glute bridge',
  'own.kind': 'Loaded with',
  'own.kind.machine': 'Machine or cable',
  'own.kind.pair': 'Two dumbbells',
  'own.kind.barbell': 'Barbell',
  'own.kind.bodyweight': 'Body weight',
  'own.save': 'Add and use it',
  'own.cancel': 'Cancel',
  'own.bad': 'Give it a name of at least 2 letters.',
  'own.failed': 'Could not save the exercise. Try again.',
  'own.note': 'First time it says "Your pick": lift what feels right at the target reps. From then on I build on your log.',

  // Different machine (OBS-87398C)
  'machine.btn': 'Different machine',
  'machine.on': 'Different machine today. Logged and kept, but it does not move your next orders or your 1RM tracking.',
  'heavy.ask': 'Heavier than I ordered. Nice. Different machine, or is this the real you?',
  'heavy.machine': 'Different machine',
  'heavy.count': 'It is real, count it',
  'heavy.counted': 'Counted. Your next orders build on it.',
  // D-066: sanity checks on a typed set
  'light.ask': 'Much lighter than I ordered. Different machine, or is this the weight to build on?',
  'reps.typo': '{n} reps? I ordered {m}.',
  'reps.fix': 'Make it {m}',

  // Strength charts (OBS-AC2F9A)
  'chart.legendEst': 'Line: estimated 1RM (Epley, best set of the week)',
  'chart.legendPr': 'Red line: PR you entered',
  'chart.legendPlan': 'Grey dashes: planned line',
  'chart.legendAway': 'Shaded: time away',
  'chart.est': 'Est. {w}',
  'chart.estAria': 'Estimated 1RM, latest week: {w}',
  'chart.axis': '{min} to {max}, {from} to {to}',
  'chart.prLine': '{lift}: PR you entered {pr} ({date}).',
  // Story 30 (D-053): the best set of the latest logged week, not a PR and not a prediction.
  'chart.estLine': 'Latest week’s estimate {est} ({date}), from {weeks} weeks of your hardest sets.',
  'chart.estLineOne': 'Latest week’s estimate {est} ({date}).',
  'chart.oneWeek': 'One week logged so far: the line starts with your next one.',

  // Time away (PB-9.1): the panel's copy is in away.ts (lazy)
  'away.reentryLine': 'Back from time away. Today is lighter on purpose: {pct}% loads, fewer sets. Ease in.',
  'away.calTag': 'BREAK',
  'away.calAria': 'Time away',
} as const;

export type S19Key = keyof typeof s19Strings;

export function t19(key: S19Key, vars?: Vars): string {
  const s: string = s19Strings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
