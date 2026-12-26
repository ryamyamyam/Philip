/**
 * Story 36 (OBS-1F810A): words for importing past body readings. Data and the remove dialog in plain
 * words. Never about body, weight or appearance - numbers only. No emoji.
 */
import type { Vars } from '../../../i18n';

export const bodyStrings = {
  title: 'Import past body data',
  hint: 'Readings you kept before Philip: weight, body fat, muscle, BMR, body age, visceral level. Paste them as you wrote them, one line a reading, with the year on its own line above.',
  paste: 'Paste your readings',
  read: 'Read it',
  previewTitle: 'Found in your paste',
  previewLine: '{rows} readings, {from} to {to}.',
  previewHas: 'With body fat: {bf}. With muscle: {muscle}.',
  previewClash: '{n} fall on days you already weighed in. Those days are kept as they are.',
  previewReplace: 'Replace the readings on those days instead.',
  previewAssumed: '{n} row has five numbers instead of six, so its last value was read by size and its body age left empty. Check {dates} after importing.',
  previewSkipped: '{n} lines looked like readings and could not be read. They are skipped.',
  // Story 39 (S-B3): the range the paste is about to write, so a paste read in the wrong unit shows.
  previewRange: 'Lightest {low} kg, heaviest {high} kg.',
  // Story 39 (S-B3): the last line for a date wins, which it used to do without saying so.
  previewDuplicates: '{n} dates appear on more than one line, so the last line for each wins: {dates}.',
  previewBlocks: 'Blocks found: {list}.',
  confirm: 'Yes, import',
  cancel: 'Cancel',
  saved: 'Imported. {n} readings on the record.',
  current: 'Imported: {n} readings, {from} to {to}.',
  remove: 'Remove imported readings',
  removeAsk: 'Remove the {n} readings this import added? Weigh-ins you logged in Philip are not touched. This cannot be undone.',
  removeYes: 'Remove',
  removed: 'Imported readings removed.',
  errEmpty: 'There is nothing to read.',
  errNone: 'No readings could be read from that. Each one needs a date like 5/30 and a weight.',
  blocksTitle: 'Past blocks',
  blocksHint: 'From the 增肌期 and 減脂期 headers in what you imported. Numbers only.',
  blockGain: 'Bulk',
  blockLose: 'Cut',
  blockNone: 'No phase',
  blockLine: '{from} to {to}, {weeks} weeks: {kg} kg ({rate} kg a week).',
  blockBody: 'Body fat {bf}, muscle {muscle}.',
  blockNoBody: 'No body fat or muscle readings in this block.',
} as const;

export type BodyKey = keyof typeof bodyStrings;

export function tb(key: BodyKey, vars?: Vars): string {
  const s: string = bodyStrings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
