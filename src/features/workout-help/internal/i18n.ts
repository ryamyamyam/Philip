/**
 * Story 32 (D-055): words for "How long do you have?", "Low battery", "Didn't feel it here" and the pain line.
 * Philip's lines in his voice (short, persuasive, never about body or weight); pain and safety lines plain.
 * No emoji.
 */
import type { Vars } from '../../../i18n';

export const fitStrings = {
  title: 'How long do you have?',
  nudge: 'Short beats skipped. Pick your minutes and I make it fit.',
  full: 'Full plan',
  minutes: '{n} min',
  low: 'Low battery',
  pace: 'At your pace this plan takes about {n} min. Your last {k} workouts ran {pct}% of my estimate.',
  paceNew: 'About {n} min. I learn your real pace after 3 workouts with ticked sets.',
  fits: 'Fits about {n} min at your pace.',
  lowLine: 'Tired? Warm up, main lift, one Focus move, about {n} min. It counts as a full workout day, and most tired days wake up ten minutes in.',
  dropped: 'Left out today: {list}.',
  cut: 'Cut to {sets} sets: {list}.',
  over: 'The main lift alone takes about {n} min at your pace. Still the best use of your time.',
  started: 'Fitted to {n} min.',
  startedLow: 'Low battery day.',

  // "Didn't feel it here" (on an accessory card in the workout).
  feelBtn: 'Didn’t feel it here',
  feelOn: 'Noted: you didn’t feel the target muscle.',
  feelUndo: 'Undo',
  feelSwap: 'Show swaps',
  feelNext: 'Last time you didn’t feel {name} where it counts. {tip}',
  'tip.upperChest': 'Bench at 30 degrees, not 45. Shoulder blades back and down, lower to the top of the chest, elbows about 45 degrees from your sides. Go lighter for clean 8 to 12. A low-to-high cable fly first wakes the upper chest up; a machine incline press takes the arms out.',
  'tip.shoulders': 'Lead with the elbows, raise out to the side, stop at shoulder height, slow on the way down. Lighter weight, more control.',
  'tip.lats': 'Start each rep by pulling the shoulder blades down, then drive the elbows to your hips. Let the arms be hooks.',
  'tip.midBack': 'Chest on the pad, pull the elbows back and squeeze the shoulder blades together for a second.',
  'tip.chest': 'Shoulder blades pinned, slow stretch at the bottom, think of squeezing the arms together.',
  'tip.default': 'Go lighter, slow the lowering part to three seconds and pause where the muscle is hardest at work.',

  // Pain (PB-7.4): plain words.
  painAcc: 'Pain was logged on {name} in {n} of its last {k} sessions. Swap it today (tap the row). Sharp or joint pain means stop that exercise; if it keeps coming, see a physiotherapist.',
  painMain: 'Pain was logged on {name} in {n} of its last {k} sessions. Keep the load easy, stop at any sharp or joint pain, and see a physiotherapist before pushing it again.',
} as const;

export type FitKey = keyof typeof fitStrings;

export function tf(key: FitKey, vars?: Vars): string {
  let s: string = fitStrings[key];
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}
