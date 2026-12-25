/** Story 28 (D-051): words for Settings › App › Extra features. Plain settings copy, no emoji. */
import type { Vars } from '../../../i18n';

export const extrasStrings = {
  title: 'Extra features',
  intro: 'Hidden to keep the app simple at the gym. Turning one off only hides it: your data and history stay.',
  'strengthBoard.label': 'Strength board on Home',
  'strengthBoard.hint': 'The Big 4 charts above the Meal log.',
  'gyms.label': 'Gyms, machines and treadmill',
  'gyms.hint': 'Gym picker, machine photos and load conversion, treadmill speed and incline conversion.',
  'planTools.label': 'Focus, estimation table and export',
  'planTools.hint': 'Muscle priorities, the next-four-weeks table and CSV export.',
  'measurements.label': 'Tape measurements',
  'measurements.hint': 'Shoulders, chest, waist, upper arm and thigh, logged with a weigh-in. In Progress › Body.',
  'calibration.label': 'Calorie check-ins',
  'calibration.hint': 'Philip asks to adjust calories when your weight trend and food log disagree.',
  'diagnostics.label': 'Why isn’t this moving?',
  'diagnostics.hint': 'The decisions behind your training max, your chart points and the strength date. In Settings › Philip & AI.',
} as const;

export type ExtrasKey = keyof typeof extrasStrings;

export function tx(key: ExtrasKey, vars?: Vars): string {
  const s: string = extrasStrings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
