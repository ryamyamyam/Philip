/**
 * Story 36 (OBS-1F810A): imported body readings become real weigh-ins, so the charts, the trend and
 * the body-fat average use them like any other. The stamp here is only the receipt - which days this
 * import wrote - so Remove can take exactly those out again and leave his own weigh-ins alone.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { deleteWeight, logWeight, META, restoreWeight } from '../../db/repo';
import type { WeightEntry, YMD } from '../../db/types';
import { blocksOf, type BodyBlock, type BodyRow } from './parseBody';

export const BODY_IMPORT_KEY = 'bodyImport';

export interface BodyImportStamp {
  at: number;
  dates: YMD[];
  /** His own weigh-ins that "replace" wrote over, as they were, so Remove can put them back. */
  replaced?: WeightEntry[];
  /**
   * The bulk and cut blocks his headers marked. Kept here because a stored weigh-in has no phase on
   * it: the blocks are what the paste said, not something read back out of the weigh-ins.
   */
  blocks: BodyBlock[];
}

export async function loadStamp(): Promise<BodyImportStamp | null> {
  const row = await db.meta.get(BODY_IMPORT_KEY);
  return (row?.value as BodyImportStamp | undefined) ?? null;
}

export function useBodyImport(): BodyImportStamp | null | undefined {
  return useLiveQuery(async () => (await loadStamp()) ?? null, []);
}

/** The dates in the paste that already have a weigh-in. Those days are his, not the import's. */
export async function clashingDates(rows: readonly BodyRow[]): Promise<YMD[]> {
  const out: YMD[] = [];
  for (const r of rows) if (await db.weightEntries.get(r.date)) out.push(r.date);
  return out;
}

/**
 * Writes the rows as weigh-ins, oldest first so the newest one is the last to touch the profile.
 * A day he already weighed in on is left alone unless `replace` says otherwise.
 */
export async function importRows(rows: readonly BodyRow[], replace: boolean): Promise<number> {
  const clash = new Set(replace ? [] : await clashingDates(rows));
  const written: YMD[] = [];
  const before = await loadStamp();
  const imported = new Set(before?.dates ?? []);
  const replaced = [...(before?.replaced ?? [])];
  for (const r of [...rows].sort((a, b) => a.date.localeCompare(b.date))) {
    if (clash.has(r.date)) continue;
    const own = imported.has(r.date) ? undefined : await db.weightEntries.get(r.date);
    if (own) replaced.push(own);
    await logWeight(r.date, r.weightKg, undefined, {
      bodyFatPct: r.bodyFatPct ?? null,
      bodyFatSource: r.bodyFatPct != null ? 'scale' : null,
      musclePct: r.musclePct ?? null,
      bmrKcal: r.bmrKcal ?? null,
      bodyAge: r.bodyAge ?? null,
      visceralLevel: r.visceralLevel ?? null,
    });
    written.push(r.date);
  }
  const dates = [...new Set([...(before?.dates ?? []), ...written])].sort();
  await db.meta.put({ key: BODY_IMPORT_KEY, value: { at: Date.now(), dates, replaced, blocks: blocksOf(rows) } satisfies BodyImportStamp });
  // Story 38: history arrived from outside, so the last export no longer holds all of it (PB_BACKUP.afterImport).
  await db.meta.put({ key: META.lastImportAt, value: Date.now() });
  return written.length;
}

/** Takes out exactly the days this import wrote, and puts back the weigh-ins it replaced. */
export async function removeImport(): Promise<number> {
  const stamp = await loadStamp();
  if (!stamp) return 0;
  for (const d of stamp.dates) await deleteWeight(d);
  for (const e of stamp.replaced ?? []) await restoreWeight(e);
  await db.meta.delete(BODY_IMPORT_KEY);
  return stamp.dates.length;
}
