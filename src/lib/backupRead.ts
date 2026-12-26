/**
 * Story 37 (Part A3): reading a backup back, so he can see the history is really in the file before
 * trusting it. Its own module because `backupHealth` is read by Home, which is first-screen code.
 */
import type { YMD } from '../db/types';

/**
 * Story 38: the sections `createBackup` always writes. Counting the arrays a file happens to contain
 * cannot tell a whole export from a truncated one, so a file short of any of these is reported as
 * incomplete rather than summarised as if it were fine. `story38read.test.ts` pins this to what
 * `createBackup` actually produces, so the two cannot drift apart.
 */
export const BACKUP_SECTIONS = ['profile', 'targetPlans', 'foodEntries', 'savedFoods', 'weightEntries', 'savedMeals', 'training'] as const;

export interface BackupContents {
  schemaVersion: number | null;
  tables: { name: string; rows: number }[];
  /** Sections `createBackup` always writes that this file does not have at all. Empty means complete. */
  missing: string[];
  /** Earliest and latest date found anywhere in the file. */
  from: YMD | null;
  to: YMD | null;
  /** Fields added since schemaVersion froze at 1, found in the file. */
  newerFields: string[];
  /**
   * Story 39 (S-A1): why import would refuse this file, when it would. Set by `checkBackup`, which runs
   * the real parser; `readBackup` alone cannot know. Absent means the parser accepted it.
   */
  refused?: string;
}

const TRACKED_FIELDS = ['bodyFatPct', 'bodyFatSource', 'chestCm', 'upperArmCm', 'thighCm', 'musclePct', 'visceralLevel', 'bodyAge', 'bmr', 'bankKg', 'doneAt', 'rir'] as const;

/**
 * Re-reads a file just exported and says what is in it, so he can see the history is really there before
 * trusting it. Never throws on a shape it does not know: an unreadable file is the thing worth reporting.
 */
export function readBackup(text: string): BackupContents | { error: 'unreadable' } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { error: 'unreadable' };
  }
  if (!parsed || typeof parsed !== 'object') return { error: 'unreadable' };
  const root = parsed as Record<string, unknown>;
  const data = (root.data && typeof root.data === 'object' ? root.data : root) as Record<string, unknown>;
  const tables: { name: string; rows: number }[] = [];
  const dates: string[] = [];
  const found = new Set<string>();
  const walk = (v: unknown, depth: number): void => {
    if (depth > 6 || v === null || typeof v !== 'object') return;
    if (Array.isArray(v)) {
      for (const x of v) walk(x, depth + 1);
      return;
    }
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if ((TRACKED_FIELDS as readonly string[]).includes(k) && x !== null && x !== undefined) found.add(k);
      if (k === 'date' && typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)) dates.push(x);
      walk(x, depth + 1);
    }
  };
  for (const [name, v] of Object.entries(data)) {
    if (Array.isArray(v)) tables.push({ name, rows: v.length });
    else if (v && typeof v === 'object') tables.push({ name, rows: 1 });
    walk(v, 0);
  }
  dates.sort();
  // A present-but-null `profile` is a real export of an app with no profile yet; only an absent key is missing.
  const missing = BACKUP_SECTIONS.filter((k) => !(k in data));
  return {
    schemaVersion: typeof root.schemaVersion === 'number' ? root.schemaVersion : null,
    tables: tables.sort((a, b) => b.rows - a.rows),
    missing,
    from: dates[0] ?? null,
    to: dates[dates.length - 1] ?? null,
    newerFields: [...found].sort(),
  };
}
