/**
 * Story 23 (D-046), workout side: today's gym, machines and their photos (Settings side: gymSettingsRepo.ts). Gyms and machines live on the training program
 * (small); a machine's photo is a JPEG data URL in `meta` under `machinePhoto:<id>` so the program row
 * stays light. All local; backups carry them (schemaVersion stays 1).
 */
import { db, newId, type PhilipDB } from './db';
import type { Machine, TrainingProgram } from './types';
import { memoryKey, photoKey } from '../lib/training/machines';

async function program(database: PhilipDB): Promise<TrainingProgram> {
  const p = await database.trainingProgram.get('me');
  if (!p) throw new Error('No training program');
  return p;
}

const put = (database: PhilipDB, changes: Partial<TrainingProgram>) => database.trainingProgram.update('me', { ...changes, updatedAt: Date.now() });




/** Today's gym: remembered as his default for the next workout. */
export async function setCurrentGym(gymId: string, database: PhilipDB = db): Promise<void> {
  await put(database, { gymId });
}

/**
 * A new machine for an exercise at a gym, with an optional photo (data URL). Returns its id.
 * Name falls back to "Machine N" when he skips it.
 */
export async function addMachine(
  input: { name: string; gymId: string | null; exerciseId: string; photo?: string | null },
  database: PhilipDB = db,
): Promise<Machine> {
  return database.transaction('rw', [database.trainingProgram, database.meta], async () => {
    const p = await program(database);
    const n = (p.machines ?? []).length + 1;
    const m: Machine = {
      id: newId(),
      name: input.name.trim().slice(0, 60) || `Machine ${n}`,
      gymIds: input.gymId ? [input.gymId] : [],
      exerciseIds: [input.exerciseId],
      ratios: {},
      ...(input.photo ? { photo: true } : {}),
      createdAt: Date.now(),
    };
    if (input.photo) await database.meta.put({ key: photoKey(m.id), value: input.photo });
    await put(database, { machines: [...(p.machines ?? []), m] });
    return m;
  });
}

/** He picked a known machine (maybe from another gym, or for another exercise): it now stands here too. */
export async function pickMachine(machineId: string, gymId: string | null, exerciseId: string, database: PhilipDB = db): Promise<Machine | null> {
  const p = await program(database);
  let picked: Machine | null = null;
  const machines = (p.machines ?? []).map((m) => {
    if (m.id !== machineId) return m;
    picked = {
      ...m,
      gymIds: gymId && !m.gymIds.includes(gymId) ? [...m.gymIds, gymId] : m.gymIds,
      exerciseIds: m.exerciseIds.includes(exerciseId) ? m.exerciseIds : [...m.exerciseIds, exerciseId],
    };
    return picked;
  });
  const machineLast = gymId ? { ...(p.machineLast ?? {}), [memoryKey(gymId, exerciseId)]: machineId } : p.machineLast;
  await put(database, { machines, ...(machineLast ? { machineLast } : {}) });
  return picked;
}

/** Back on his usual machine at this gym: forget the remembered pick. */
export async function forgetMachineChoice(gymId: string | null, exerciseId: string, database: PhilipDB = db): Promise<void> {
  if (!gymId) return;
  const p = await program(database);
  const machineLast = { ...(p.machineLast ?? {}) };
  delete machineLast[memoryKey(gymId, exerciseId)];
  await put(database, { machineLast });
}

/** PB-8.6: the calibration result for this machine and exercise. */
export async function setMachineRatio(machineId: string, exerciseId: string, ratio: number, database: PhilipDB = db): Promise<void> {
  const p = await program(database);
  const machines = (p.machines ?? []).map((m) => (m.id === machineId ? { ...m, ratios: { ...m.ratios, [exerciseId]: Math.round(ratio * 1000) / 1000 } } : m));
  await put(database, { machines });
}



export async function machinePhoto(machineId: string, database: PhilipDB = db): Promise<string | null> {
  const row = await database.meta.get(photoKey(machineId));
  return typeof row?.value === 'string' ? row.value : null;
}
