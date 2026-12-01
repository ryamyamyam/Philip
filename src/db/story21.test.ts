/** Story 21 (D-044): a Focus with extra exercises and sessions that hold them survive a backup (schemaVersion 1). */
import { afterEach, describe, expect, it } from 'vitest';
import { freshDb } from '../test/helpers';
import { saveWorkoutSession, setUpTraining, startCycle } from './repo';
import { saveFocus } from './focusRepo';
import { createBackup, parseBackup, restoreBackup } from '../lib/backup';
import { buildSession } from '../lib/training/session';
import { createSession } from '../lib/training/sessionLog';
import { isExtraSlot } from '../lib/training/exercises';
import { setFocus } from '../lib/training/focusSlots';

const TMS = { squat: 135, bench: 90, rdl: 103.5, ohp: 45 };

afterEach(() => setFocus(null));

describe('Story 21: backups keep extra Focus exercises', () => {
  it('round-trips added slots and a session that trained one', async () => {
    const db = await freshDb();
    await setUpTraining({ bar: { barKg: 20, plateUnit: 'kg', plates: [25, 20, 15, 10, 5, 2.5, 1.25] }, weightUnit: 'kg', tms: TMS }, db);
    await startCycle({ index: 1, block: 'A', startedAt: new Date('2026-11-30T08:00:00').getTime(), phase: 'gain', tms: TMS, goal: { startWeightKg: 73, startBfPct: 15, endWeightKg: 74, weeklyRatePct: 0.3, bfLinePct: 16, source: 'philip', targetPlanId: null } }, db);
    const { planFocus, settingFor } = await import('../lib/training/focus');
    const setting = settingFor(
      planFocus({ upperChest: 'more', shoulders: 'more', arms: 'more', core: 'more', chest: 'maintain', quads: 'maintain', hamsGlutes: 'maintain', calves: 'maintain' }, { phase: 'gain', budgetMin: 60, daysPerWeek: 4 }),
      { cycle: 1, week: 1 },
      9,
    );
    expect(Object.values(setting.slots).some((f) => f.kind === 'added')).toBe(true);
    await saveFocus(setting, db);
    setFocus(setting);
    const plan = [1, 2, 3, 4].map((day) => buildSession({ cycle: 1, week: 1, day: day as 1, phase: 'gain', tms: TMS, weightUnit: 'kg' })).find((p) => p.exercises.some((e) => isExtraSlot(e.slot)))!;
    await saveWorkoutSession(createSession(plan, 's-1', '2026-11-30', 1), db);
    const backup = await createBackup(db);
    expect(backup.schemaVersion).toBe(1);
    const db2 = await freshDb();
    await restoreBackup(db2, parseBackup(JSON.stringify(backup)).file, 'replace');
    expect((await db2.trainingProgram.get('me'))?.focus).toEqual(setting);
    expect((await db2.workoutSessions.get('s-1'))?.exercises.some((e) => isExtraSlot(e.slot))).toBe(true);
  });
});
