/**
 * Story 35 strings (D-058): body fat and the rest of the tape on a weigh-in. Same rules as en.ts:
 * words only (no emoji), plain words for data. Never comment on body, weight or appearance — these
 * are measurements, so they are read out as numbers and nothing else.
 */
import type { Vars } from './index';

export const s35Strings = {
  // Weigh-in form
  'bf.label': 'Body fat (%)',
  'bf.source': 'Read with',
  'bf.source.scale': 'Scale',
  'bf.source.calipers': 'Calipers',
  'bf.source.dexa': 'DEXA',
  'bf.source.guess': 'Guess',
  'bf.hint': 'Optional. Your targets use the average of your last three readings from the same method.',
  // The rest of the tape
  'body.chest': 'Chest (cm)',
  'body.upperArm': 'Upper arm (cm)',
  'body.thigh': 'Thigh (cm)',
  'body.chestRow': 'Chest',
  'body.upperArmRow': 'Upper arm',
  'body.thighRow': 'Thigh',
  'body.tapeHint': 'Optional. Measure the same side and the same spot each time.',
  'scale.musclePct': 'Muscle (%)',
  'scale.bmrKcal': 'Basal metabolic rate (kcal)',
  'scale.bodyAge': 'Body age',
  'scale.visceralLevel': 'Visceral fat level',
  'scale.musclePctRow': 'Muscle',
  'scale.bmrKcalRow': 'Basal metabolic rate',
  'scale.bodyAgeRow': 'Body age',
  'scale.visceralLevelRow': 'Visceral fat level',
  'scale.hint': 'Optional, straight off the scale. Your targets do not use these.',
  // Progress › Body
  'bf.title': 'Body fat',
  'bf.latest': '{pct} % · {source} · {date}',
  'bf.none': 'No body fat logged yet.',
  'bf.usingRow': 'Targets use',
  'bf.usingOne': '{pct} % (one reading)',
  'bf.usingMany': '{pct} % (average of {n})',
  'bf.latestRow': 'Latest',
  'bf.changeRow': 'Change',
  'bf.change': '{d} points since {date}',
  'bf.historyTitle': 'Readings',
  'bf.historyRow': '{pct} % · {source}',
} as const;

export type S35Key = keyof typeof s35Strings;

export function t35(key: S35Key, vars?: Vars): string {
  const s: string = s35Strings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
