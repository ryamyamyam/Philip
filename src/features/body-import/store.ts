/**
 * Story 36 (OBS-1F810A): imported body readings become real weigh-ins, so the charts, the trend and
 * the body-fat average use them like any other. The stamp here is only the receipt - which days this
 * import wrote - so Remove can take exactly those out again and leave his own weigh-ins alone.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { deleteWeight, logWeight, META, restoreWeight } from '../../db/repo';
import type { BodyImportReceipt, YMD } from '../../db/types';
import { blocksOf, type BodyRow } from './parseBody';

export const BODY_IMPORT_KEY = 'bodyImport';

export type BodyImportStamp = BodyImportReceipt;

/**
 * Story 39 (S-A5): the days this receipt names that are now his own work, not the import's.
 *
 * A day he weighed in on again after an import still sits in `dates`, so Remove deleted his reading and
 * then put the import's old one back on top -- the one thing the dialog promises it will not do. A day
 * counts as his when its weigh-in has moved since the import wrote it: `wrote` holds the `updatedAt` the
 * import left, and for receipts written before this story the import's own `at` stands in.
 */
export async function ownedDates(stamp: BodyImportStamp): Promise<Set<YMD>> {
  const wroteAt = new Map((stamp.wrote ?? []).map((w) => [w.date, w.updatedAt]));
  const mine = new Set<YMD>();
  for (const d of stamp.dates) {
    const entry = await db.weightEntries.get(d);
    if (!entry) continue;
    if (entry.updatedAt > (wroteAt.get(d) ?? stamp.at)) mine.add(d);
  }
  return mine;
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
  const before = await loadStamp();
  // Story 39 (S-A5): a day he has taken over since an earlier import stays his, even on "replace".
  const mine = before ? await ownedDates(before) : new Set<YMD>();
  const clash = new Set<YMD>([...(replace ? [] : await clashingDates(rows)), ...mine]);
  const written: YMD[] = [];
  const wrote: { date: YMD; updatedAt: number }[] = [];
  const imported = new Set(before?.dates ?? []);
  const replaced = [...(before?.replaced ?? [])];
  for (const r of [...rows].sort((a, b) => a.date.localeCompare(b.date))) {
    if (clash.has(r.date)) continue;
    const own = imported.has(r.date) ? undefined : await db.weightEntries.get(r.date);
    if (own) replaced.push(own);
    const saved = await logWeight(r.date, r.weightKg, undefined, {
      bodyFatPct: r.bodyFatPct ?? null,
      bodyFatSource: r.bodyFatPct != null ? 'scale' : null,
      musclePct: r.musclePct ?? null,
      bmrKcal: r.bmrKcal ?? null,
      bodyAge: r.bodyAge ?? null,
      visceralLevel: r.visceralLevel ?? null,
    });
    written.push(r.date);
    wrote.push({ date: r.date, updatedAt: saved.updatedAt });
  }
  // A day that is now his drops out of the receipt entirely, so a later Remove cannot reach it and a
  // second import cannot quietly claim it back.
  const keep = (d: YMD) => !mine.has(d);
  const dates = [...new Set([...(before?.dates ?? []).filter(keep), ...written])].sort();
  const freshWrote = new Set(wrote.map((w) => w.date));
  const allWrote = [...(before?.wrote ?? []).filter((w) => keep(w.date) && !freshWrote.has(w.date)), ...wrote];
  /**
   * Story 39 (S-B2): a second paste used to replace the first paste's blocks, so the bulk and cut spans
   * of everything imported earlier disappeared. Both are kept, matched on phase and span.
   */
  const blocks = [...(before?.blocks ?? []), ...blocksOf(rows)];
  const seen = new Set<string>();
  const merged = blocks.filter((b) => {
    const k = `${b.phase}|${b.from}|${b.to}`;
    return seen.has(k) ? false : (seen.add(k), true);
  });
  merged.sort((a, b) => a.from.localeCompare(b.from));
  await db.meta.put({
    key: BODY_IMPORT_KEY,
    value: { at: Date.now(), dates, replaced: replaced.filter((e) => keep(e.date)), blocks: merged, wrote: allWrote } satisfies BodyImportStamp,
  });
  // Story 38: history arrived from outside, so the last export no longer holds all of it (PB_BACKUP.afterImport).
  await db.meta.put({ key: META.lastImportAt, value: Date.now() });
  return written.length;
}

/**
 * Takes out exactly the days this import still owns, and puts back the weigh-ins it wrote over.
 *
 * Story 39 (S-A5): a day he weighed in on again after the import is left alone, and the reading the
 * import had replaced is not put back over it -- the dialog says his own weigh-ins are not touched, and
 * now they are not.
 */
export async function removeImport(): Promise<number> {
  const stamp = await loadStamp();
  if (!stamp) return 0;
  const mine = await ownedDates(stamp);
  let removed = 0;
  for (const d of stamp.dates) {
    if (mine.has(d)) continue;
    await deleteWeight(d);
    removed++;
  }
  for (const e of stamp.replaced ?? []) if (!mine.has(e.date)) await restoreWeight(e);
  await db.meta.delete(BODY_IMPORT_KEY);
  return removed;
}
