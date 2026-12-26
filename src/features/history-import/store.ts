/**
 * Story 32 (D-055): where the imported history lives (`meta`, key `historyImport`) and what it adds up to.
 * Reading it never touches cycles, the training max, adherence or the calendar.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { META } from '../../db/repo';
import type { ImportedHistory } from '../../db/types';
import type { LiftId } from '../../lib/training/program';

export const HISTORY_KEY = 'historyImport';

export async function loadHistory(): Promise<ImportedHistory | null> {
  const row = await db.meta.get(HISTORY_KEY);
  return (row?.value as ImportedHistory | undefined) ?? null;
}

export async function saveHistory(h: ImportedHistory): Promise<void> {
  await db.meta.put({ key: HISTORY_KEY, value: h });
  // Story 38: history arrived from outside, so the last export no longer holds all of it (PB_BACKUP.afterImport).
  await db.meta.put({ key: META.lastImportAt, value: Date.now() });
}

export async function removeHistory(): Promise<void> {
  await db.meta.delete(HISTORY_KEY);
}

export function useHistory(): ImportedHistory | null | undefined {
  return useLiveQuery(async () => (await loadHistory()) ?? null, []);
}

/** Each Big 4 lift's best tested 1RM from before Philip (the faint "All-time best" line). */
export function allTimeBests(h: ImportedHistory | null | undefined): Partial<Record<LiftId, { kg: number; date: string }>> {
  const out: Partial<Record<LiftId, { kg: number; date: string }>> = {};
  for (const p of h?.prs ?? []) {
    const cur = out[p.lift];
    if (!cur || p.kg > cur.kg) out[p.lift] = { kg: p.kg, date: p.date };
  }
  return out;
}

