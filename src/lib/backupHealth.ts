/**
 * Story 37 (PB-10.1, owner approved 2026-12-25): how safe his record is, and how loudly to say so.
 *
 * Two years of imported history live in IndexedDB on one iPhone with no server. Safari evicts storage from
 * web apps it considers idle, and a reinstall takes everything. iOS will not let a web app write to Files
 * on its own, so the only real off-device copy needs one tap from him — all this part can do is make that
 * tap impossible to forget, and tell him honestly whether the browser has promised to keep the data.
 */

export const PB_BACKUP = {
  /** A quiet line from here. */
  nudgeDays: 7,
  /** One of Philip's lines from here: at this point a loss would cost real history. */
  insistDays: 14,
  /** Events that always ask, however recent the last backup: an import, and a cycle closing. */
  afterImport: true,
} as const;

export type BackupUrgency = 'fine' | 'nudge' | 'insist' | 'never';

export interface BackupState {
  /** Last successful export (ms), or null when he has never made one. */
  lastAt: number | null;
  /** Something was imported since the last export: history worth more than the file on disk. */
  importedSince?: boolean;
  /** Entries worth protecting; under this nothing is said. */
  entries: number;
}

export const BACKUP_MIN_ENTRIES = 5;

/** How loudly to ask. Pure. */
export function backupUrgency(s: BackupState, now: number): BackupUrgency {
  if (s.entries < BACKUP_MIN_ENTRIES) return 'fine';
  if (s.lastAt === null) return 'never';
  if (s.importedSince) return 'insist';
  const days = (now - s.lastAt) / 86_400_000;
  if (days >= PB_BACKUP.insistDays) return 'insist';
  if (days >= PB_BACKUP.nudgeDays) return 'nudge';
  return 'fine';
}

/**
 * PB_BACKUP.afterImport: history arrived since the last export, so the file on disk is already short of
 * what the phone holds. Unknown values read as no import, which is the quiet answer.
 */
export const importedSince = (lastImportAt: number | null | undefined, lastBackupAt: number | null | undefined): boolean =>
  typeof lastImportAt === 'number' && (typeof lastBackupAt !== 'number' || lastImportAt > lastBackupAt);

/** Whole days since the last backup, or null when there has never been one. */
export const daysSinceBackup = (lastAt: number | null, now: number): number | null =>
  lastAt === null ? null : Math.max(0, Math.floor((now - lastAt) / 86_400_000));
