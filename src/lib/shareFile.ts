/**
 * 0.40.6: sharing a file has three outcomes, and they must not read alike.
 *
 * `exportHistoryCsv` used to catch every share failure bare and fall through to a download, saying
 * nothing either way, so a cancel, a real failure and a success were indistinguishable to him. His
 * phone showed an iOS "unable to share - read only" on a first attempt and the app reported neither
 * the failure nor the file it wrote instead.
 *
 * `exportBackupNow` has the same blind spot one level down (it returns `done` whether it shared or
 * downloaded); it is carried as Story 41 item 12 and should move onto this helper rather than grow
 * a second copy of the logic.
 */
export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled';

/** The DOM half, kept separate so the decision above it is testable in the node environment. */
export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Share the file if the browser can, otherwise save it. Returns what actually happened:
 * - `shared` — the share sheet accepted it
 * - `cancelled` — he dismissed the sheet; nothing is written
 * - `downloaded` — no share available, or the share failed; the file was saved instead
 */
export async function shareOrDownload(file: File, title?: string, download: (f: File) => void = downloadFile): Promise<ShareOutcome> {
  const nav: Partial<Navigator> = typeof navigator === 'undefined' ? {} : navigator;
  if (typeof nav.canShare === 'function' && typeof nav.share === 'function' && nav.canShare({ files: [file] })) {
    try {
      await nav.share({ files: [file], ...(title ? { title } : {}) });
      return 'shared';
    } catch (e) {
      // Dismissing the sheet is a choice, not a failure: write nothing and say nothing.
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      // Anything else falls through to the download, which is the path that always works.
    }
  }
  download(file);
  return 'downloaded';
}
