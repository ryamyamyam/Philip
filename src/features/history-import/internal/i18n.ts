/**
 * Story 32 (D-055): words for importing past training. Data, errors and the remove dialog in plain words;
 * Philip's lines short and in his voice. Never about body, weight or appearance. No emoji.
 */
import type { Vars } from '../../../i18n';

export const histStrings = {
  title: 'Import past training',
  hint: 'Training you logged before Philip, as a CSV (one row per set). It shows as history only: your cycles, training max, calendar and next workouts stay as they are.',
  pick: 'Choose CSV file',
  reading: 'Reading the file…',
  previewTitle: 'Found in {file}',
  previewLine: '{sessions} workouts, {sets} sets, {from} to {to}.',
  previewPrs: 'Tested 1RMs: {list}.',
  previewUnmapped: 'Kept by their own name ({n}): {list}.',
  previewSkipped: '{n} rows could not be read and were skipped.',
  replaceNote: 'This replaces the history you imported before.',
  confirm: 'Yes, import',
  cancel: 'Cancel',
  saved: 'Imported. Your past is on the record now.',
  current: 'Imported: {sessions} workouts, {from} to {to} ({file}).',
  remove: 'Remove imported history',
  removeAsk: 'Remove the imported history? Your Philip workouts are not affected. This cannot be undone.',
  removeYes: 'Remove',
  removed: 'Imported history removed.',
  errEmpty: 'The file is empty.',
  errHeader: 'This file is not in the past-training format (first line must be: type,date,name,exerciseId,lift,kg,reps,perHand,assist).',
  errRead: 'The file could not be read.',

  // Progress › Strength › Past training.
  pastTitle: 'Past training',
  pastLine: '{sessions} workouts from {from} to {to}, about {perWeek} a week.',
  pastLift: '{lift}: best estimate by year {years}. Tested: {tested}.',
  pastNone: 'none',
  pastInjured: '{w} (injured)',
  pastNudge: 'Your all-time best is the faint line on each chart. That is the number we are going back for.',

  // Strength chart.
  bestLabel: 'All-time {w}',
  bestCaption: 'All-time best: {w} ({date}).',
  bestLegend: 'Faint line: your all-time best before Philip',
} as const;

export type HistKey = keyof typeof histStrings;

export function th(key: HistKey, vars?: Vars): string {
  const s: string = histStrings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
