/** Story 30 (D-053): the training block of a backup: export and restore (moved out of trainingBackup.ts). */
import type { PhilipDB } from '../../../db/db';
import type { ProgramKeep } from '../../../db/repo';
import type { BodyImportReceipt, CoachChatMessage, CoachNote, CycleRecord, ImportedHistory, PlanChange, SlotChoice, TmRecord, TrainingProgram, WorkoutSession } from '../../../db/types';

/** Story 23: where a machine's photo lives in `meta` (same key as `lib/training/machines.ts`). */
export const photoKey = (id: string) => `machinePhoto:${id}`;
/** Story 32: the imported past training (same key as `features/history-import/store.ts`). */
export const HISTORY_META_KEY = 'historyImport';
/** Story 39 (S-B1): the body-import receipt (same key as `features/body-import/store.ts`). */
export const BODY_IMPORT_META_KEY = 'bodyImport';
/** Story 39 (S-A7): the reset stash (same key as `META.programKeep`). */
export const PROGRAM_KEEP_META_KEY = 'programKeep';

export interface TrainingBackup {
  program: TrainingProgram | null;
  tmHistory: TmRecord[];
  cycles: CycleRecord[];
  sessions: WorkoutSession[];
  slotChoices: SlotChoice[];
  /** Story 9: Philip's notes and the Ask Philip chat. Absent in older backups (restores as empty). */
  coachNotes?: CoachNote[];
  coachMessages?: CoachChatMessage[];
  /** Story 11: goal events and the plans applied for them (history only; Undo doesn't survive a restore). */
  planChanges?: PlanChange[];
  /** Story 23: machine photos (JPEG data URLs), stored in `meta` on the device. Absent in older backups. */
  machinePhotos?: { id: string; dataUrl: string }[];
  /** Story 32 (D-055): training logged before Philip, imported from a CSV (`meta`). Absent in older backups. */
  history?: ImportedHistory;
  /**
   * Story 39 (S-B1): the body-import receipt (`meta` `bodyImport`): which days an import wrote, the
   * weigh-ins it wrote over, and the bulk and cut blocks his headers marked. Without it a restore left
   * the blocks behind and "Remove imported readings" had nothing to work from. Absent in older backups.
   */
  bodyImport?: BodyImportReceipt;
  /**
   * Story 39 (S-A7): what a Reset program set aside for the next setup. Present only in a backup made
   * between a reset and the setup after it, which is exactly when losing it would hurt. Absent otherwise.
   */
  programKeep?: ProgramKeep;
}

export const emptyTraining = (): TrainingBackup => ({ program: null, tmHistory: [], cycles: [], sessions: [], slotChoices: [] });

export async function exportTraining(database: PhilipDB): Promise<TrainingBackup> {
  const program = (await database.trainingProgram.get('me')) ?? null;
  const machinePhotos: { id: string; dataUrl: string }[] = [];
  const history = ((await database.meta.get(HISTORY_META_KEY))?.value as ImportedHistory | undefined) ?? null;
  // Story 39 (S-B1): the body-import receipt, so the blocks and Remove survive a restore.
  const bodyImport = ((await database.meta.get(BODY_IMPORT_META_KEY))?.value as BodyImportReceipt | undefined) ?? null;
  // Story 39 (S-A7): the stash a reset left behind, so a backup taken in that window keeps it.
  const programKeep = ((await database.meta.get(PROGRAM_KEEP_META_KEY))?.value as ProgramKeep | undefined) ?? null;
  for (const m of program?.machines ?? []) {
    const row = m.photo ? await database.meta.get(photoKey(m.id)) : undefined;
    if (typeof row?.value === 'string') machinePhotos.push({ id: m.id, dataUrl: row.value });
  }
  return {
    program,
    tmHistory: await database.tmHistory.toArray(),
    cycles: await database.cycles.orderBy('index').toArray(),
    sessions: await database.workoutSessions.orderBy('date').toArray(),
    slotChoices: await database.slotChoices.toArray(),
    coachNotes: await database.coachNotes.orderBy('createdAt').toArray(),
    coachMessages: await database.coachMessages.orderBy('at').toArray(),
    planChanges: await database.planChanges.orderBy('at').toArray(),
    ...(machinePhotos.length ? { machinePhotos } : {}),
    ...(history ? { history } : {}),
    ...(bodyImport ? { bodyImport } : {}),
    ...(programKeep ? { programKeep } : {}),
  };
}

export const TRAINING_TABLES = ['trainingProgram', 'tmHistory', 'cycles', 'workoutSessions', 'slotChoices', 'coachNotes', 'coachMessages', 'planChanges'] as const;

/**
 * Restores the training block inside the caller's transaction.
 *  - replace: clears training and writes the backup's.
 *  - merge: if this device has no program, takes the backup's whole training history; otherwise keeps
 *    the local program, TMs and cycles, adds sessions it doesn't have (same id: the later finished one
 *    wins) and swaps it doesn't have.
 */
export async function restoreTraining(database: PhilipDB, t: TrainingBackup, mode: 'merge' | 'replace'): Promise<RestoredTraining> {
  const localProgram = await database.trainingProgram.get('me');
  if (mode === 'replace') {
    await Promise.all([
      database.trainingProgram.clear(),
      database.tmHistory.clear(),
      database.cycles.clear(),
      database.workoutSessions.clear(),
      database.slotChoices.clear(),
    ]);
    if (t.program) await database.trainingProgram.put(t.program);
    await database.tmHistory.bulkAdd(t.tmHistory.map(({ id: _id, ...r }) => r));
    await database.cycles.bulkPut(t.cycles);
    await database.workoutSessions.bulkPut(t.sessions);
    await database.slotChoices.bulkPut(t.slotChoices);
    await restoreMemory(database, t, mode);
    await restorePhotos(database, t, true);
    await restoreHistory(database, t, true);
    await restoreBodyImport(database, t, true);
    await restoreProgramKeep(database, t, true);
    return { added: t.sessions.length, openSkipped: 0 };
  }
  /**
   * Story 39 (S-A2): a Merge onto a phone with no program used to take the Replace branch above and
   * clear five tables -- so merging a backup into a phone after Reset program wiped the workouts,
   * cycles, training maxes, swaps, imported history and machine photos it was supposed to be adding to.
   * With no local program there is nothing to lose, so the file's program, cycles and training maxes
   * are taken; everything else still goes through the merge rules below.
   */
  if (!localProgram) {
    if (t.program) await database.trainingProgram.put(t.program);
    await database.cycles.bulkPut(t.cycles);
    // `tmHistory` is append-only, so a duplicated row would corrupt the step and bank history.
    const key = (r: { lift: string; effectiveCycle: number; createdAt: number }) => `${r.lift}|${r.effectiveCycle}|${r.createdAt}`;
    const haveTms = new Set((await database.tmHistory.toArray()).map(key));
    await database.tmHistory.bulkAdd(t.tmHistory.filter((r) => !haveTms.has(key(r))).map(({ id: _id, ...r }) => r));
  }
  let added = 0;
  let openSkipped = 0;
  // Story 39 (S-B11): one workout is open at a time. A file carrying its own open session would leave
  // two, and the workout screen can only show one, so the file's is left out and the caller says so.
  const localOpen = (await database.workoutSessions.where('status').equals('in_progress').toArray()).map((s) => s.id);
  const writes: WorkoutSession[] = [];
  for (const s of t.sessions) {
    const local = await database.workoutSessions.get(s.id);
    if (s.status === 'in_progress' && localOpen.some((id) => id !== s.id)) {
      openSkipped++;
      continue;
    }
    if (!local) {
      writes.push(s);
      added++;
    } else if (lastChange(s) > lastChange(local)) writes.push(s);
  }
  await database.workoutSessions.bulkPut(writes);
  for (const c of t.slotChoices) if (!(await database.slotChoices.get(c.slotKey))) await database.slotChoices.put(c);
  await restoreMemory(database, t, 'merge');
  await restorePhotos(database, t, false);
  await restoreHistory(database, t, false);
  await restoreBodyImport(database, t, false);
  await restoreProgramKeep(database, t, false);
  return { added, openSkipped };
}

/**
 * Story 39 (S-B10): when a session last changed. The merge compared `finishedAt` alone, which a log
 * keeps from its first finish, so correcting a finished workout on one phone and merging it into
 * another dropped the correction silently. `editedAt` is stamped by every edit to a finished log.
 */
const lastChange = (s: WorkoutSession): number => Math.max(s.finishedAt ?? 0, s.editedAt ?? 0);

export interface RestoredTraining {
  /** Workout sessions added. */
  added: number;
  /** Open sessions in the file left out because this phone already has one open (S-B11). */
  openSkipped: number;
}

/** Story 32: imported history. Replace takes the backup's (or none); merge keeps this device's if it has one. */
export async function restoreHistory(database: PhilipDB, t: TrainingBackup, replace: boolean): Promise<void> {
  if (replace && !t.history) await database.meta.delete(HISTORY_META_KEY);
  if (!t.history) return;
  if (!replace && (await database.meta.get(HISTORY_META_KEY))) return;
  await database.meta.put({ key: HISTORY_META_KEY, value: t.history });
}

/**
 * Story 39 (S-B1, S-A6): the body-import receipt. Replace takes the file's (or clears the one this
 * phone had, which otherwise made "Remove imported readings" delete restored days); merge keeps this
 * phone's receipt when it has one, because the days it names are this phone's days.
 */
export async function restoreBodyImport(database: PhilipDB, t: TrainingBackup, replace: boolean): Promise<void> {
  if (replace && t.bodyImport == null) {
    await database.meta.delete(BODY_IMPORT_META_KEY);
    return;
  }
  if (t.bodyImport == null) return;
  if (!replace && (await database.meta.get(BODY_IMPORT_META_KEY))) return;
  await database.meta.put({ key: BODY_IMPORT_META_KEY, value: t.bodyImport });
}

/** Story 39 (S-A7): the reset stash. Replace takes the file's; merge keeps this phone's if it has one. */
export async function restoreProgramKeep(database: PhilipDB, t: TrainingBackup, replace: boolean): Promise<void> {
  if (replace && t.programKeep == null) {
    await database.meta.delete(PROGRAM_KEEP_META_KEY);
    return;
  }
  if (t.programKeep == null) return;
  if (!replace && (await database.meta.get(PROGRAM_KEEP_META_KEY))) return;
  await database.meta.put({ key: PROGRAM_KEEP_META_KEY, value: t.programKeep });
}

/** Story 23: machine photos. Replace clears the old ones first; merge only adds photos this device lacks. */
export async function restorePhotos(database: PhilipDB, t: TrainingBackup, replace: boolean): Promise<void> {
  if (replace) await database.meta.where('key').startsWith('machinePhoto:').delete();
  for (const ph of t.machinePhotos ?? []) {
    if (!replace && (await database.meta.get(photoKey(ph.id)))) continue;
    await database.meta.put({ key: photoKey(ph.id), value: ph.dataUrl });
  }
}

/** Story 9: notes and the Ask chat. Replace clears them; merge adds notes and lines this device doesn't have. */
export async function restoreMemory(database: PhilipDB, t: TrainingBackup, mode: 'merge' | 'replace'): Promise<void> {
  const changes = (t.planChanges ?? []).map(({ id: _id, ...c }) => c);
  if (mode === 'replace') {
    await database.planChanges.clear();
    await database.planChanges.bulkAdd(changes);
  } else {
    const have = new Set((await database.planChanges.toArray()).map((c) => `${c.at}|${c.cycle}`));
    await database.planChanges.bulkAdd(changes.filter((c) => !have.has(`${c.at}|${c.cycle}`)));
  }
  const notes = (t.coachNotes ?? []).map(({ id: _id, ...n }) => n);
  const msgs = (t.coachMessages ?? []).map(({ id: _id, ...m }) => m);
  if (mode === 'replace') {
    await Promise.all([database.coachNotes.clear(), database.coachMessages.clear()]);
    await database.coachNotes.bulkAdd(notes);
    await database.coachMessages.bulkAdd(msgs);
    return;
  }
  const haveNotes = new Set((await database.coachNotes.toArray()).map((n) => n.text.toLowerCase().trim()));
  await database.coachNotes.bulkAdd(notes.filter((n) => !haveNotes.has(n.text.toLowerCase().trim())));
  const key = (m: { from: string; at: number; text: string }) => `${m.from}|${m.at}|${m.text}`;
  const haveMsgs = new Set((await database.coachMessages.toArray()).map(key));
  await database.coachMessages.bulkAdd(msgs.filter((m) => !haveMsgs.has(key(m))));
}
