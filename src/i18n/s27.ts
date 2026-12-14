/**
 * Story 27 strings (D-050): QA batch on 0.26.1. Same rules as en.ts: words only (no emoji), Philip's voice
 * for his lines, plain words for data, errors and safety. Never comment on body, weight or appearance.
 */
import type { Vars } from './index';

export const s27Strings = {
  // OBS-62FA80: a first-time estimate is re-set from the first set
  'cal.reset': 'Now I know where you stand on this one. Rest of the sets: {w} × {reps}.',
  'cal.same': 'Right on my guess. Keep it rolling.',
  // OBS-03B5D8 / OBS-6CDF91
  'opt.holdLight': 'Stay at {w}, aim for {n} reps',
  'opt.swapEasier': 'Swap to an easier exercise',
  'heavy.ask': 'How many reps did you get?',
  'heavy.send': 'Tell Philip',
  'miss.light': 'That is already the lightest weight. We keep it and trim the reps, or switch to something kinder.',
  // OBS-42E6EF: every note gets an answer at once
  'note.load': 'Got it: {w} it is. I will log that and set the sets left to match.',
  'opt.noteLoad': 'Use {w} for this set and the sets left',
  'note.heard': 'Heard you. I read every note and answer it in your report when you finish.',
  'note.offline': 'I cannot reach my notes right now. Your note is saved and I answer it in your report when you finish.',
  // OBS-3E7166: the why line follows the exercise
  'why.upperChest': 'Upper chest. The incline puts the work where flat pressing misses.',
  'why.chest': 'Chest. More muscle here, bigger bench.',
  'why.lats': 'Lats. Pulling from overhead trains them best, and strong lats keep the bar steady.',
  'why.midBack': 'Mid back. Rows pull your shoulder blades back and give every press a solid base.',
  'why.shoulders': 'Side delts. Pressing hits the front; these balance it.',
  'why.rearDelts': 'Rear delts. Small muscles, big job for healthy shoulders. Do not skip it.',
  'why.biceps': 'Biceps. Every pull you do gets stronger with them.',
  'why.triceps': 'Triceps. They finish every press you make.',
  'why.core': 'Core. A braced trunk moves more weight.',
  'why.quads': 'Quads. The squat needs them, and so do stairs.',
  'why.hamsGlutes': 'Hamstrings and glutes. They carry your hinge and protect your knees.',
  'why.calves': 'Calves. Small, stubborn, worth the effort.',
  // OBS-5A88D2: rest ran out
  'rest.moreBtn': 'I need more time',
  'rest.more': 'Noted. 30 seconds more rest on the sets left here, and I will look at your rest after the workout.',
  // OBS-7E4681: notifications (plain words: settings and errors)
  'push.waiting': 'Waiting for the test to reach this phone…',
  'push.arrived': 'It reached this phone. Notifications work.',
  'push.missing': 'Sent, but this phone did not receive it. Tap Reconnect to renew the connection, then test again.',
  'push.lost': 'This phone lost its notification connection. Tap Reconnect to renew it.',
  'push.blocked': 'Notifications are blocked for Philip. Allow them in iPhone Settings › Notifications › Philip.',
  'push.reconnect': 'Reconnect',
  'push.reconnected': 'Reconnected. Send a test to check.',
  // Story 27: a weigh-in renews the targets by itself
  'weighIn.auto': 'New weight, new numbers. Updated from today: {fromKcal} to {toKcal} kcal, protein {fromP} to {toP} g.',
  'weighIn.undo': 'Undo, keep my old targets',
  'weighIn.undone': 'Old targets are back from today.',
  // Story 27: Enter yourself page
  'type.back': 'Back to the Meal log',
  'type.backShort': '‹ Meal log',
  'type.for': 'For {meal}, {date}. Type what you ate; your past foods pop up as you type.',
  'type.today': 'today',
} as const;

export type S27Key = keyof typeof s27Strings;

export function t27(key: S27Key, vars?: Vars): string {
  const s: string = s27Strings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
