/**
 * Story 37: where a cold start's time actually goes. `main.tsx` records one row per boot (it is first-screen
 * code, so it only writes numbers); everything that reads or formats them lives here, in a lazy chunk.
 *
 * The stages are serial, in the order the app pays for them: `shell` is the browser fetching and parsing the
 * document and the entry chunk, `db` is opening IndexedDB, `profile` is the first read, `render` is React's
 * first paint. They sum to roughly what he waits for after tapping the icon.
 */
export interface BootRow {
  /** When this boot happened (ms since the epoch). */
  at: number;
  shellMs: number;
  dbMs: number;
  profileMs: number;
  renderMs: number;
}

export const BOOT_KEEP = 5;

export const bootTotal = (r: BootRow): number => Math.round(r.shellMs + r.dbMs + r.profileMs + r.renderMs);

/** The slowest stage of a boot, for the one line that says where the time went. */
export function slowestStage(r: BootRow): { stage: 'shell' | 'db' | 'profile' | 'render'; ms: number } {
  const stages = [
    { stage: 'shell' as const, ms: r.shellMs },
    { stage: 'db' as const, ms: r.dbMs },
    { stage: 'profile' as const, ms: r.profileMs },
    { stage: 'render' as const, ms: r.renderMs },
  ];
  return stages.reduce((worst, s) => (s.ms > worst.ms ? s : worst));
}

/** The median total over the rows kept, so one bad launch does not read as the normal one. */
export function medianTotal(rows: readonly BootRow[]): number | null {
  if (rows.length === 0) return null;
  const xs = rows.map(bootTotal).sort((a, b) => a - b);
  return xs[xs.length >> 1] ?? null;
}

export const readBootRows = (v: unknown): BootRow[] =>
  Array.isArray(v) ? (v.filter((r) => r && typeof r === 'object' && typeof (r as BootRow).at === 'number') as BootRow[]) : [];
