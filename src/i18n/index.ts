import { en, type StringKey, type Strings } from './en';
import { customById } from '../lib/training/custom';

export type { StringKey };
export type Vars = Record<string, string | number>;

const catalogs: Record<string, Strings> = { 'en-US': en };
let active: Strings = en;
let activeLocale = 'en-US';

export function setLocale(locale: string): void {
  active = catalogs[locale] ?? en;
  activeLocale = catalogs[locale] ? locale : 'en-US';
}

export function getLocale(): string {
  return activeLocale;
}

/** Translate a key with optional {placeholders}. Falls back to English. */
export function t(key: StringKey, vars?: Vars): string {
  // Story 19: the owner's own exercises are named by him (`exercise.custom-<n>`).
  const template = active[key] ?? en[key] ?? (key.startsWith('exercise.custom-') ? customById(key.slice(9))?.name : undefined) ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));
}
