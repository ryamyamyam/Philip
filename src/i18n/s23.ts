/**
 * Story 23 strings (D-046): gyms, machines and their calibration (PB-8.6), and the workout's end time.
 * Same rules as en.ts: words only (no emoji), Philip's voice for his lines, plain words for data, delete
 * and safety text. Never comment on body, weight or appearance.
 */
import type { Vars } from './index';

export const s23Strings = {
  // Gym chip (session)
  'gym.usual': 'My usual gym',
  'gym.pick': 'Where are you today?',
  // Machine picker (Different machine)
  'm.title': 'Which machine?',
  'm.usual': 'My usual machine',
  'm.here': 'At this gym',
  'm.elsewhere': 'From other gyms (same model)',
  'm.new': 'New machine',
  'm.photo': 'Add photo',
  'm.photoRetake': 'Change photo',
  'm.photoFail': 'Could not read that photo. Try another one, or save without a photo.',
  'm.name': 'Name or label (e.g. "Hammer Strength incline, left")',
  'm.save': 'Use this machine',
  'm.cancel': 'Cancel',
  'm.calibrated': 'calibrated',
  'm.new.hint': 'Take a photo so you can spot it next time, or just type its name.',
  'm.last': 'Last time here: {name}.',
  'm.lastUse': 'Use it again',
  // Calibration (PB-8.6)
  'cal.first': 'New machine. My numbers here are a careful guess. Do your first set, leave {rir}+ in the tank, and log it. I will set the rest from it.',
  'cal.done': 'Read it. This machine runs at {pct}% of your usual one. The rest of today is set to match, and I will remember it.',
  'cal.known': 'Known machine: {pct}% of your usual one. Orders converted.',
  'cal.on': 'On {name}. Logged in this machine\'s numbers.',
  'cal.counts': 'Counts toward progress after conversion.',
  'cal.notYet': 'Not counted toward progress until calibrated.',
  // End time
  'leave.ask': 'Still at the gym? You started at {start}. If you already left, tell me when.',
  'leave.left': 'I left at {time}',
  'leave.pick': 'Pick the time',
  'leave.stay': 'Still here',
  'leave.title': 'When did you leave the gym?',
  'leave.hint': 'Suggested: your last set plus a few minutes.',
  'leave.time': 'Left at',
  'leave.bad': 'Pick a time after the start ({start}) and not in the future.',
  'end.edit': 'Finished at',
} as const;

export type S23Key = keyof typeof s23Strings;

export function t23(key: S23Key, vars?: Vars): string {
  const s: string = s23Strings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
