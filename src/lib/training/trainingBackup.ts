/**
 * The optional `training` block of a backup (Story 5, T-012). Backups without it (made before
 * Story 5) restore unchanged; `schemaVersion` stays 1. Validation is structural and strict on the
 * fields the app relies on; anything wrong throws `TrainingBackupError` (wrapped as `invalid`).
 *
 * Story 30 (D-053): the code lives in `./backup/` (io, check, program, sessions, parse); this file keeps
 * the public API in place for its importers.
 */
export { BODY_IMPORT_META_KEY, emptyTraining, exportTraining, HISTORY_META_KEY, restoreTraining, TRAINING_TABLES, type RestoredTraining, type TrainingBackup } from './backup/io';
export { TrainingBackupError } from './backup/check';
export { parseTraining } from './backup/parse';
