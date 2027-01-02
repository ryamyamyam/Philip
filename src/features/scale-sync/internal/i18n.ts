/**
 * 0.42.6 (D-069): words for scale readings that arrive from Apple Health. Numbers only, never about
 * body, weight or appearance. Setup and errors stay plain. No emoji.
 */
import type { Vars } from '../../../i18n';

export const scaleStrings = {
  title: 'Scale from Apple Health',
  hint: 'Your scale app writes weight and body fat into Apple Health. An iPhone Shortcut sends each new reading to your Worker, and Philip saves it as that day’s weigh-in the next time you open him.',
  needsCloud: 'Pair Philip in the cloud first (Philip’s brain, above). The Shortcut uses the same token.',
  none: 'This build has no Worker URL, so there is nowhere to send readings.',
  address: 'Shortcut address',
  copyAddress: 'Copy address',
  copyToken: 'Copy token for the Shortcut',
  copied: 'Copied.',
  copyFailed: 'Could not copy. Press and hold the address to copy it instead.',
  check: 'Check for readings now',
  checking: 'Checking…',
  last: 'Last reading: {date}, {kg} kg.',
  lastBf: 'Last reading: {date}, {kg} kg, body fat {bf} %.',
  never: 'No reading has arrived yet.',
  nothing: 'Nothing new from the scale.',
  oldWorker: 'Your Worker does not have the scale inbox yet. On the Mac: cd push-worker, then npm run deploy.',
  unreachable: 'Could not reach your Worker. Check your connection and try again.',
  unauthorized: 'The Worker refused this phone’s token. Pair Philip in the cloud again.',
  saved: 'Scale reading saved: {kg} kg.',
  savedBf: 'Scale reading saved: {kg} kg, body fat {bf} %.',
  savedMany: '{n} scale readings saved. Newest: {kg} kg.',
  only: 'Apple Health carries weight and body fat only. Muscle, visceral level and body age stay in the scale app.',
} as const;

export type ScaleKey = keyof typeof scaleStrings;

export function ts(key: ScaleKey, vars?: Vars): string {
  const s: string = scaleStrings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
