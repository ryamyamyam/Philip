/** Story 30 (D-053): the training block of a backup: export and restore (moved out of trainingBackup.ts). */
import type { PhilipDB } from '../../../db/db';
import type { CoachChatMessage, CoachNote, CycleRecord, ImportedHistory, PlanChange, SlotChoice, TmRecord, TrainingProgram, WorkoutSession } from '../../../db/types';

/** Story 23: where a machine's photo lives in `meta` (same key as `lib/training/machines.ts`). */
export const photoKey = (id: string) => `machinePhoto:${id}`;
/** Story 32: the imported past training (same key as `features/history-import/store.ts`). */
export const HISTORY_META_KEY = 'historyImport';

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
}

export const emptyTraining = (): TrainingBackup => ({ program: null, tmHistory: [], cycles: [], sessions: [], slotChoices: [] });

export async function exportTraining(database: PhilipDB): Promise<TrainingBackup> {
  const program = (await database.trainingProgram.get('me')) ?? null;
  const machinePhotos: { id: string; dataUrl: string }[] = [];
  const history = ((await database.meta.get(HISTORY_META_KEY))?.value as ImportedHistory | undefined) ?? null;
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
export async function restoreTraining(database: PhilipDB, t: TrainingBackup, mode: 'merge' | 'replace'): Promise<number> {
  if (mode === 'replace' || !(await database.trainingProgram.get('me'))) {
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
    return t.sessions.length;
  }
  let added = 0;
  const writes: WorkoutSession[] = [];
  for (const s of t.sessions) {
    const local = await database.workoutSessions.get(s.id);
    if (!local) {
      writes.push(s);
      added++;
    } else if ((s.finishedAt ?? 0) > (local.finishedAt ?? 0)) writes.push(s);
  }
  await database.workoutSessions.bulkPut(writes);
  for (const c of t.slotChoices) if (!(await database.slotChoices.get(c.slotKey))) await database.slotChoices.put(c);
  await restoreMemory(database, t, 'merge');
  await restorePhotos(database, t, false);
  await restoreHistory(database, t, false);
  return added;
}

/** Story 32: imported history. Replace takes the backup's (or none); merge keeps this device's if it has one. */
export async function restoreHistory(database: PhilipDB, t: TrainingBackup, replace: boolean): Promise<void> {
  if (replace && !t.history) await database.meta.delete(HISTORY_META_KEY);
  if (!t.history) return;
  if (!replace && (await database.meta.get(HISTORY_META_KEY))) return;
  await database.meta.put({ key: HISTORY_META_KEY, value: t.history });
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
