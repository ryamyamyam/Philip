/**
 * Story 23 (D-046), Settings side: add, change and remove gyms, and remove machines. Kept apart from
 * gymRepo.ts so each screen's chunk carries only its own data code (D-030 budgets).
 */
import { db, newId, type PhilipDB } from './db';
import type { Gym, TrainingProgram } from './types';
import type { PlateUnit } from '../lib/training/plates';

async function program(database: PhilipDB): Promise<TrainingProgram> {
  const p = await database.trainingProgram.get('me');
  if (!p) throw new Error('No training program');
  return p;
}

const put = (database: PhilipDB, changes: Partial<TrainingProgram>) => database.trainingProgram.update('me', { ...changes, updatedAt: Date.now() });

export async function addGym(name: string, plateUnit?: PlateUnit, database: PhilipDB = db): Promise<string> {
  const p = await program(database);
  const gym: Gym = { id: newId(), name: name.trim().slice(0, 40), ...(plateUnit ? { plateUnit } : {}) };
  await put(database, { gyms: [...(p.gyms ?? []), gym], ...(p.gymId ? {} : { gymId: gym.id }) });
  return gym.id;
}

export async function updateGym(id: string, changes: { name?: string; plateUnit?: PlateUnit | null }, database: PhilipDB = db): Promise<void> {
  const p = await program(database);
  const gyms = (p.gyms ?? []).map((g) => {
    if (g.id !== id) return g;
    const next: Gym = { ...g, ...(changes.name !== undefined ? { name: changes.name.trim().slice(0, 40) } : {}) };
    if (changes.plateUnit === null) delete next.plateUnit;
    else if (changes.plateUnit) next.plateUnit = changes.plateUnit;
    return next;
  });
  await put(database, { gyms });
}

/** Removes a gym; its machines stay (they may stand in other gyms) but forget this gym. Logs keep their id. */
export async function removeGym(id: string, database: PhilipDB = db): Promise<void> {
  const p = await program(database);
  const gyms = (p.gyms ?? []).filter((g) => g.id !== id);
  const machines = (p.machines ?? []).map((m) => ({ ...m, gymIds: m.gymIds.filter((g) => g !== id) }));
  const machineLast = Object.fromEntries(Object.entries(p.machineLast ?? {}).filter(([k]) => !k.startsWith(`${id}|`)));
  await put(database, { gyms, machines, machineLast, gymId: p.gymId === id ? (gyms[0]?.id ?? undefined) : p.gymId });
}

/** Removes a machine and its photo. Logs done on it keep their numbers (they just lose the name). */
export async function removeMachine(machineId: string, database: PhilipDB = db): Promise<void> {
  await database.transaction('rw', [database.trainingProgram, database.meta], async () => {
    const p = await program(database);
    const machineLast = Object.fromEntries(Object.entries(p.machineLast ?? {}).filter(([, v]) => v !== machineId));
    await put(database, { machines: (p.machines ?? []).filter((m) => m.id !== machineId), machineLast });
    await database.meta.delete(`machinePhoto:${machineId}`);
  });
}
