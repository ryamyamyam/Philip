/** Story 19 (OBS-51786D): a swap always exists, and the owner can add his own exercise. */
import { afterEach, describe, expect, it } from 'vitest';
import { t } from '../../i18n';
import type { StringKey } from '../../i18n';
import { setCustomExercises } from './custom';
import { exerciseFor, FREE, MENU, moreFor, optionsFor, slotKey, type ExerciseId } from './exercises';
import { buildSession } from './session';
import { startingKg, startRule, UNCOVERED_EXERCISES } from './startLoad';

const TMS = { squat: 135, bench: 90, rdl: 103.5, ohp: 45 };
const base = { cycle: 1, week: 1 as const, day: 3 as const, phase: 'maintain' as const, tms: TMS, bodyWeightKg: 73, weightUnit: 'kg' as const };

afterEach(() => setCustomExercises([]));

describe('OBS-51786D: every slot has an option without a machine', () => {
  it('hip thrust used to offer only barbell and machine options; now bodyweight and dumbbell ones too', () => {
    const opts = optionsFor(3, 'A1', 'A');
    expect(opts.slice(0, 3)).toEqual(['hip-thrust', 'bb-glute-bridge', 'machine-glute-bridge']);
    expect(opts).toEqual(expect.arrayContaining(['glute-bridge', 'single-leg-glute-bridge', 'db-hip-thrust']));
  });

  it('every day × slot × block offers at least one FREE option (no machine needed)', () => {
    for (const m of MENU) {
      const free = optionsFor(m.day, m.slot, m.block).filter((id) => FREE.has(id));
      expect(free.length, slotKey(m.day, m.slot, m.block)).toBeGreaterThan(0);
    }
  });

  it('every new option has a starting rule and is accepted as a sticky choice', () => {
    expect(UNCOVERED_EXERCISES()).toEqual([]);
    const key = slotKey(3, 'A1', 'A');
    expect(exerciseFor(3, 'A1', 'A', { [key]: 'glute-bridge' })).toBe('glute-bridge');
    // An option from another row is still refused.
    expect(exerciseFor(3, 'A1', 'A', { [key]: 'db-curl' })).toBe('hip-thrust');
    const s = buildSession({ ...base, choices: { [key]: 'db-hip-thrust' } });
    expect(s.exercises.find((e) => e.slot === 'A1')?.exerciseId).toBe('db-hip-thrust');
    expect(startingKg('db-hip-thrust', { tms: TMS, bodyWeightKg: 73, unit: 'kg' })).toBe(30); // rdl TM 103.5 × 0.3
  });
});

describe('OBS-51786D: the owner adds his own exercise', () => {
  it('is offered in its row only, named as he typed, and starts as "Your pick"', () => {
    setCustomExercises([{ id: 'custom-1', name: 'Banded hip thrust', kind: 'machine', row: 'D3-A1', createdAt: 1 }]);
    expect(moreFor(3, 'A1', 'B')).toContain('custom-1');
    expect(moreFor(3, 'A2', 'A')).not.toContain('custom-1');
    expect(t('exercise.custom-1' as StringKey)).toBe('Banded hip thrust');
    expect(startRule('custom-1' as ExerciseId)).toEqual({ kind: 'free' });
    const key = slotKey(3, 'A1', 'A');
    const ex = buildSession({ ...base, choices: { [key]: 'custom-1' as ExerciseId } }).exercises.find((e) => e.slot === 'A1');
    expect(ex?.exerciseId).toBe('custom-1');
    expect(ex?.prescription[0]?.kg).toBeNull();
    // Once logged, his own log drives the next orders.
    const logged = buildSession({ ...base, choices: { [key]: 'custom-1' as ExerciseId }, lastSets: (id) => ((id as string) === 'custom-1' ? [1, 2, 3].map(() => ({ kg: 40, reps: 12, done: true })) : null) });
    expect(logged.exercises.find((e) => e.slot === 'A1')?.prescription[0]?.kg).toBeGreaterThanOrEqual(40);
  });

  it('a bodyweight custom exercise gets reps, not a load', () => {
    setCustomExercises([{ id: 'custom-2', name: 'Frog pump', kind: 'bodyweight', row: 'D3-A1', createdAt: 1 }]);
    const key = slotKey(3, 'A1', 'A');
    const ex = buildSession({ ...base, choices: { [key]: 'custom-2' as ExerciseId } }).exercises.find((e) => e.slot === 'A1');
    expect(ex?.prescription[0]?.kg).toBeNull();
    expect(ex?.prescription[0]?.targetReps).toBeGreaterThan(0);
  });

  it('a custom id from a removed list falls back to Philip\'s pick', () => {
    expect(exerciseFor(3, 'A1', 'A', { [slotKey(3, 'A1', 'A')]: 'custom-9' as ExerciseId })).toBe('hip-thrust');
  });
});
