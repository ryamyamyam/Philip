/**
 * Story 39 (0.39.1): what an outside check of saving, backup, restore and import found in 0.37.5.
 *
 * Every figure here is invented. The program and session shapes are the smallest the readers accept.
 */
import { describe, expect, it } from 'vitest';
import { freshDb } from '../test/helpers';
import { getMeta, META, programKeepFrom, resetTrainingProgram, setUpTraining } from '../db/repo';
import { getPlaybookUpdate } from '../db/playbookRepo';
import { checkBackup, createBackup, deleteAllData, hasOwnData, parseBackup, restoreBackup, RESTORE_CLEARS, RESTORE_KEEPS, RESTORE_OWN } from './backup';
import { historyCsvName } from './historyCsv';
import type { PhilipDB } from '../db/db';
import type { TrainingProgram, WorkoutSession } from '../db/types';

const PROGRAM: TrainingProgram = {
  id: 'me',
  startedAt: 1_000_000,
  bar: { barKg: 20, plateUnit: 'kg', plates: [20, 10, 5] },
  weightUnit: 'kg',
  unavailableEquipment: [],
  currentCycle: 1,
  createdAt: 1_000_000,
  updatedAt: 1_000_000,
};

const session = (id: string, over: Partial<WorkoutSession> = {}): WorkoutSession => ({
  id,
  date: '2001-02-03',
  cycle: 1,
  block: 'A',
  week: 1,
  day: 1,
  status: 'done',
  estMinutes: 60,
  startedAt: 1_000_000,
  finishedAt: 1_001_000,
  exercises: [],
  ...over,
});

const text = async (database: PhilipDB) => JSON.stringify(await createBackup(database));

describe('S-A1: an own exercise in a Focus slot does not fail the whole file', () => {
  it('accepts the C1-C6 rows the menu itself writes', async () => {
    const a = await freshDb();
    await a.trainingProgram.put({ ...PROGRAM, customExercises: [{ id: 'custom-1', name: 'A Made-Up Lift', kind: 'machine', row: 'D1-C1', createdAt: 1_000_000 }] });
    const parsed = parseBackup(await text(a));
    expect(parsed.file.data.training?.program?.customExercises?.[0]?.row).toBe('D1-C1');
  });

  it('still refuses a row that is not a slot at all', async () => {
    const a = await freshDb();
    await a.trainingProgram.put({ ...PROGRAM, customExercises: [{ id: 'custom-1', name: 'A Made-Up Lift', kind: 'machine', row: 'D1-Z9', createdAt: 1_000_000 }] });
    await expect(async () => parseBackup(await text(a))).rejects.toThrow(/bad row/);
  });

  it('the file check reports what import would refuse, instead of calling it healthy', async () => {
    const a = await freshDb();
    const broken = JSON.stringify({ format: 'philip-backup', schemaVersion: 1, exportedAt: '2001-02-03T00:00:00.000Z', data: { ...(await createBackup(a)).data, foodEntries: [{ nonsense: true }] } });
    const checked = checkBackup(broken);
    expect('error' in checked ? null : checked.refused).toBeTruthy();
  });

  it('says nothing about a file import accepts', async () => {
    const a = await freshDb();
    const checked = checkBackup(await text(a));
    expect('error' in checked ? 'unreadable' : checked.refused).toBeUndefined();
  });
});

describe('S-A2: a merge into a phone with no program adds, it does not clear', () => {
  it('keeps the local workouts, and takes the file\'s program', async () => {
    const a = await freshDb();
    await a.trainingProgram.put(PROGRAM);
    await a.cycles.put({ index: 1, block: 'A', startedAt: 1_000_000, phase: 'gain', tms: { squat: 11, bench: 12, rdl: 13, ohp: 14 }, goal: { startWeightKg: 61, startBfPct: null, endWeightKg: 66, weeklyRatePct: 0.5, bfLinePct: null, source: 'philip', targetPlanId: null } });
    const file = parseBackup(await text(a)).file;

    // The phone has workouts but no program: exactly the state Reset program leaves behind.
    const b = await freshDb();
    await b.workoutSessions.put(session('local-session'));
    const summary = await restoreBackup(b, file, 'merge');

    expect((await b.workoutSessions.toArray()).map((s) => s.id)).toContain('local-session');
    expect(await b.trainingProgram.get('me')).toBeTruthy();
    expect(await b.cycles.count()).toBe(1);
    expect(summary.sessionsAdded).toBe(0);
  });
});

describe('S-A4: a merge onto a phone with nothing of its own', () => {
  it('does not count a blank profile row as data', async () => {
    const b = await freshDb();
    await b.profile.put({ ...(await b.profile.get('me'))!, id: 'me' } as never);
    expect(await hasOwnData(b)).toBe(false);
  });

  it('counts a single weigh-in as data', async () => {
    const b = await freshDb();
    await b.weightEntries.put({ date: '2001-02-03', weightKg: 61, createdAt: 1, updatedAt: 1 });
    expect(await hasOwnData(b)).toBe(true);
  });

  it('fills the profile fields this phone has left blank', async () => {
    const a = await freshDb();
    const base = (await a.profile.get('me'))!;
    await a.profile.put({ ...base, sex: 'male', heightCm: 175, birthDate: '1990-05-06' });
    const file = parseBackup(await text(a)).file;

    const b = await freshDb();
    await b.profile.put({ ...(await b.profile.get('me'))!, heightCm: 181 });
    await restoreBackup(b, file, 'merge');

    const after = (await b.profile.get('me'))!;
    expect(after.heightCm).toBe(181); // this phone had an answer
    expect(after.sex).toBe('male'); // it did not
    expect(after.birthDate).toBe('1990-05-06');
  });
});

describe('S-A6: what a Replace clears from meta, and what it keeps', () => {
  it('clears the rows that describe a plan, and keeps the ones that describe the phone', async () => {
    const a = await freshDb();
    const file = parseBackup(await text(a)).file;

    const b = await freshDb();
    await b.meta.put({ key: META.calibrationOffer, value: { week: '2001-W05' } });
    await b.meta.put({ key: META.goalPrompts, value: [{ cycle: 1 }] });
    await b.meta.put({ key: META.restTimer, value: { sessionId: 'gone' } });
    await b.meta.put({ key: META.restAlertSub, value: { endpoint: 'made-up' } });
    await b.meta.put({ key: META.playbookUpdate, value: { status: 'applied' } });
    await restoreBackup(b, file, 'replace');

    expect(await b.meta.get(META.calibrationOffer)).toBeUndefined();
    expect(await b.meta.get(META.goalPrompts)).toBeUndefined();
    expect(await b.meta.get(META.restTimer)).toBeUndefined();
    expect(await b.meta.get(META.restAlertSub)).toBeTruthy();
    expect(await b.meta.get(META.playbookUpdate)).toBeTruthy();
  });

  it('names every meta key on exactly one side, so a new one forces the decision', () => {
    const all = Object.values(META);
    const named = [...RESTORE_CLEARS, ...RESTORE_KEEPS, ...RESTORE_OWN] as string[];
    expect([...new Set(named)].length).toBe(named.length);
    for (const key of all) expect(named).toContain(key);
  });
});

describe('S-A7: Reset program keeps what is not part of the plan', () => {
  const full: TrainingProgram = {
    ...PROGRAM,
    loggedPrs: [{ id: 'made-up-pr', date: '2001-02-03', lift: 'squat', kg: 11.5, reps: 3, oneRmKg: 12.6, createdAt: 1_000_000 }],
    customExercises: [{ id: 'custom-1', name: 'A Made-Up Lift', kind: 'machine', row: 'D1-C1', createdAt: 1_000_000 }],
    gyms: [{ id: 'made-up-gym', name: 'A Made-Up Gym', plateUnit: 'lb' }],
    gymId: 'made-up-gym',
    machines: [{ id: 'made-up-machine', name: 'A Made-Up Machine', gymIds: ['made-up-gym'], exerciseIds: ['made-up-exercise'], ratios: {}, createdAt: 1_000_000 }],
    treadmill: { name: 'A Made-Up Treadmill', scale: 'level', maxLevel: 20, source: 'me' },
  };

  it('sets the five aside and the next setup puts them back', async () => {
    const a = await freshDb();
    await a.trainingProgram.put(full);
    await resetTrainingProgram(a);

    // The program itself is gone, so the app still knows setup is needed.
    expect(await a.trainingProgram.get('me')).toBeUndefined();
    expect(await a.tmHistory.count()).toBe(0);

    await setUpTraining({ bar: full.bar, weightUnit: 'kg', tms: { squat: 11.5 } }, a);
    const after = (await a.trainingProgram.get('me'))!;
    expect(after.loggedPrs).toHaveLength(1);
    expect(after.customExercises).toHaveLength(1);
    expect(after.gyms).toHaveLength(1);
    expect(after.machines).toHaveLength(1);
    expect(after.treadmill?.name).toBe('A Made-Up Treadmill');
    // The stash is spent, not left lying around.
    expect(await getMeta(META.programKeep)).toBeUndefined();
  });

  it('a backup made between the reset and the setup carries them', async () => {
    const a = await freshDb();
    await a.trainingProgram.put(full);
    await resetTrainingProgram(a);
    const file = parseBackup(await text(a)).file;
    expect(file.data.training?.programKeep?.machines).toHaveLength(1);

    const b = await freshDb();
    await restoreBackup(b, file, 'replace');
    await setUpTraining({ bar: full.bar, weightUnit: 'kg', tms: { squat: 11.5 } }, b);
    expect((await b.trainingProgram.get('me'))!.gyms).toHaveLength(1);
  });

  it('takes only the records that are not part of a plan', () => {
    expect(Object.keys(programKeepFrom(full)).sort()).toEqual(['customExercises', 'gymId', 'gyms', 'loggedPrs', 'machines', 'treadmill']);
  });
});

describe('S-B4: delete all data leaves the one-time updates as a new install would', () => {
  it('marks both fresh, so a later restore does not re-run them', async () => {
    const a = await freshDb();
    await deleteAllData(a);
    expect((await getPlaybookUpdate(a, 'playbook'))?.status).toBe('fresh');
    expect((await getPlaybookUpdate(a, 'tdee'))?.status).toBe('fresh');
  });
});

describe('S-B10: a merge sees a correction to a finished workout', () => {
  it('takes the edited copy although the first finish time is unchanged', async () => {
    const a = await freshDb();
    await a.trainingProgram.put(PROGRAM);
    await a.workoutSessions.put(session('shared', { note: 'corrected on the other phone', editedAt: 2_000_000 }));
    const file = parseBackup(await text(a)).file;

    const b = await freshDb();
    await b.trainingProgram.put(PROGRAM);
    await b.workoutSessions.put(session('shared', { note: 'as it first finished' }));
    await restoreBackup(b, file, 'merge');

    expect((await b.workoutSessions.get('shared'))!.note).toBe('corrected on the other phone');
  });

  it('does not take an older copy over a newer local edit', async () => {
    const a = await freshDb();
    await a.trainingProgram.put(PROGRAM);
    await a.workoutSessions.put(session('shared', { note: 'from the file' }));
    const file = parseBackup(await text(a)).file;

    const b = await freshDb();
    await b.trainingProgram.put(PROGRAM);
    await b.workoutSessions.put(session('shared', { note: 'edited here, later', editedAt: 3_000_000 }));
    await restoreBackup(b, file, 'merge');

    expect((await b.workoutSessions.get('shared'))!.note).toBe('edited here, later');
  });
});

describe('S-B11: a merge never leaves two workouts open', () => {
  it('leaves the file\'s open workout out and says so', async () => {
    const a = await freshDb();
    await a.trainingProgram.put(PROGRAM);
    await a.workoutSessions.put(session('from-file', { status: 'in_progress', finishedAt: null }));
    const file = parseBackup(await text(a)).file;

    const b = await freshDb();
    await b.trainingProgram.put(PROGRAM);
    await b.workoutSessions.put(session('open-here', { status: 'in_progress', finishedAt: null }));
    const summary = await restoreBackup(b, file, 'merge');

    expect(summary.openSkipped).toBe(1);
    expect(await b.workoutSessions.get('from-file')).toBeUndefined();
    expect((await b.workoutSessions.get('open-here'))!.status).toBe('in_progress');
  });

  it('brings it in when nothing is open here', async () => {
    const a = await freshDb();
    await a.trainingProgram.put(PROGRAM);
    await a.workoutSessions.put(session('from-file', { status: 'in_progress', finishedAt: null }));
    const file = parseBackup(await text(a)).file;

    const b = await freshDb();
    await b.trainingProgram.put(PROGRAM);
    const summary = await restoreBackup(b, file, 'merge');

    expect(summary.openSkipped).toBe(0);
    expect(await b.workoutSessions.get('from-file')).toBeTruthy();
  });
});

describe('S-B12: the CSV is named for the local day', () => {
  it('uses the date it is where he is, not in UTC', () => {
    // 22:30 on the 3rd in UTC+8 is still the 2nd in UTC: the file used to be named for the wrong day.
    const evening = new Date(2001, 1, 3, 22, 30);
    expect(historyCsvName(evening)).toBe('philip-history-2001-02-03.csv');
  });
});
