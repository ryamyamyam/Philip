/**
 * Story 38: making a backup, in one place.
 *
 * It used to live inside the Settings screen, so Home's backup warning could only send him to Settings
 * to find the button. The warning now does the thing it is warning about. Lazily imported by Home so
 * none of this lands in the first-screen chunk.
 */
import { db } from '../db/db';
import { META, setMeta } from '../db/repo';
import { backupFileName, checkBackup, createBackup } from './backup';

export interface ExportResult {
  json: string;
  /** 'cancelled' when he dismissed the share sheet: nothing was written and nothing was recorded. */
  status: 'done' | 'cancelled';
}

export async function exportBackupNow(opts: { includeApiKey?: boolean; shareTitle?: string } = {}): Promise<ExportResult> {
  const backup = await createBackup(db, { includeApiKey: opts.includeApiKey ?? false });
  const json = JSON.stringify(backup, null, 2);
  const name = backupFileName();
  const file = new File([json], name, { type: 'application/json' });

  let shared = false;
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], ...(opts.shareTitle ? { title: opts.shareTitle } : {}) });
      shared = true;
    } catch (e) {
      // He dismissed the sheet: that is a cancel, not a failure, and no backup was made.
      if (e instanceof DOMException && e.name === 'AbortError') return { json, status: 'cancelled' };
      // Anything else: fall through to the download, which is the path that always works.
    }
  }
  if (!shared) {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  await setMeta(META.lastBackupAt, Date.now());
  // Story 38: record what the file turned out to hold, so the check survives a reload.
  // Story 39 (S-A1): the stored check runs the real import too, so Home cannot call a file healthy
  // that import would refuse.
  const read = checkBackup(json);
  await setMeta(META.lastBackupCheck, 'error' in read ? null : read);
  return { json, status: 'done' };
}
