/**
 * Story 19 strings (D-042): more swap options and the owner's own exercises, the "Different machine"
 * tag, Time away (PB-9) and the Progress takeaways and charts. A lazy pack like s17/s18. Words only
 * (no emoji); Philip's voice for his lines, plain words for data and errors. Never comments on body,
 * weight or appearance.
 */
import type { Vars } from './index';

export const s19Strings = {
  // Swaps (OBS-51786D)
  'more.open': 'More options ({n})',
  'more.close': 'Fewer options',
  'more.hint': 'Same muscles, other kit. The ones marked "no machine" need dumbbells, a bench or your body only.',
  'more.free': 'no machine',
  'more.mine': 'yours',
  'own.add': 'Add my own exercise',
  'own.title': 'Your own exercise',
  'own.name': 'Name',
  'own.namePh': 'e.g. Banded glute bridge',
  'own.kind': 'Loaded with',
  'own.kind.machine': 'Machine or cable',
  'own.kind.pair': 'Two dumbbells',
  'own.kind.barbell': 'Barbell',
  'own.kind.bodyweight': 'Body weight',
  'own.save': 'Add and use it',
  'own.cancel': 'Cancel',
  'own.bad': 'Give it a name of at least 2 letters.',
  'own.failed': 'Could not save the exercise. Try again.',
  'own.note': 'First time it says "Your pick": lift what feels right at the target reps. From then on I build on your log.',
} as const;

export type S19Key = keyof typeof s19Strings;

export function t19(key: S19Key, vars?: Vars): string {
  const s: string = s19Strings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
