/** Story 30 (D-053): parseTraining, the entry that validates a backup's training block (moved out of trainingBackup.ts). */
import { type TrainingBackup, emptyTraining } from './io';
import { obj, list } from './check';
import { bodyImport, history } from './history';
import { program, programKeep } from './program';
import { tmRecord, cycle, session, choice, machinePhotoRow, planChange, coachNote, coachMessage } from './sessions';

/** Validates the raw `training` block (absent → empty). Throws TrainingBackupError. */
export function parseTraining(raw: unknown): TrainingBackup {
  if (raw == null) return emptyTraining();
  const o = obj(raw, '');
  const sessions = list(o.sessions, 'sessions').map(session);
  const seen = new Set<string>();
  return {
    program: program(o.program),
    tmHistory: list(o.tmHistory, 'tmHistory').map(tmRecord),
    cycles: list(o.cycles, 'cycles').map(cycle),
    sessions: sessions.filter((s) => (seen.has(s.id) ? false : (seen.add(s.id), true))),
    slotChoices: list(o.slotChoices, 'slotChoices').map(choice),
    coachNotes: list(o.coachNotes, 'coachNotes').map(coachNote),
    coachMessages: list(o.coachMessages, 'coachMessages').map(coachMessage),
    planChanges: list(o.planChanges, 'planChanges').map(planChange),
    ...(o.machinePhotos != null ? { machinePhotos: list(o.machinePhotos, 'machinePhotos').map(machinePhotoRow) } : {}),
    // Story 32 (optional; schemaVersion stays 1).
    ...(o.history != null ? { history: history(o.history) } : {}),
    // Story 39 (S-B1, optional; schemaVersion stays 1).
    ...(o.bodyImport != null ? { bodyImport: bodyImport(o.bodyImport) } : {}),
    // Story 39 (S-A7, optional; schemaVersion stays 1).
    ...(o.programKeep != null ? { programKeep: programKeep(o.programKeep) } : {}),
  };
}
