/**
 * Story 22 strings (D-045): ending an exercise early, no-load bodyweight moves, swapping mid-exercise and
 * a main lift done after other work. Same rules as en.ts: words only (no emoji), Philip's voice for his
 * lines, plain words for data and safety. Never comment on body, weight or appearance.
 */
import type { Vars } from './index';

export const s22Strings = {
  // OBS-C76DE3: "Done for this one"
  'flag.stop': 'Done for this one',
  'rule.stop': 'Heard you. Bank the sets you did, we end this one here. Fresh legs for the next move.',
  'rule.stopMain': 'Heard you. We bank what you lifted and stop here. The wave picks it up next time.',
  'opt.endHere': 'End this exercise here (sets done stay logged)',
  'ended': 'Ended early. {n} of {total} sets done.',
  // OBS-70CF9A: no-load bodyweight moves
  'miss.bw': 'Short by {n} reps. No weight to take off here, so we chase reps. Pick a fix for the sets left.',
  'bw.top': 'Top of the range on every set. No weight on this one: next time, a slow 3-second lowering on every rep.',
  'bw.field': 'Bodyweight',
  // OBS-E46BD9: swap mid-exercise
  'swap.nudge': 'Different machine? Pick it here. Sets you already did stay logged.',
  'swap.split': 'Sets done stay logged under {name}. The rest move to the new exercise.',
  'swap.continues': 'Rest of the sets, swapped in from {name}',
  // PB-5.4: main lift after other work
  'order.afterWork': 'After other work today. Fewer reps on the + set are expected and do not count against your training max.',
} as const;

export type S22Key = keyof typeof s22Strings;

export function t22(key: S22Key, vars?: Vars): string {
  const s: string = s22Strings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
