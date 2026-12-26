/**
 * Story 27 strings (D-050): QA batch on 0.26.1. Same rules as en.ts: words only (no emoji), Philip's voice
 * for his lines, plain words for data, errors and safety. Never comment on body, weight or appearance.
 */
import type { Vars } from './index';

export const s27Strings = {
  // OBS-7E4681: notifications (plain words: settings and errors)
  // Story 27: a weigh-in renews the targets by itself
  'weighIn.auto': 'New weight, new numbers. Updated from today: {fromKcal} to {toKcal} kcal, protein {fromP} to {toP} g, {why}',
  'weighIn.undo': 'Undo, keep my old targets',
  'weighIn.undone': 'Old targets are back from today.',
  // Story 27: Enter yourself page
  // Story 39 (F-B16): the arrow alone did not say whether it estimated or just moved on.
  'type.sendKey': 'Estimate',
  'type.sendNoKey': 'Next',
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
