import Dexie, { type EntityTable } from 'dexie';
import type {
  CoachChatMessage,
  CoachNote,
  CycleRecord,
  FoodEntry,
  MetaRow,
  PlanChange,
  Profile,
  SavedFood,
  SavedMeal,
  SlotChoice,
  TargetPlan,
  TmRecord,
  TrainingProgram,
  WeightEntry,
  WorkoutSession,
} from './types';

import { setCustomExercises } from '../lib/training/custom';
import { setFocus } from '../lib/training/focusSlots';

export class PhilipDB extends Dexie {
  profile!: EntityTable<Profile, 'id'>;
  targetPlans!: EntityTable<TargetPlan, 'id'>;
  foodEntries!: EntityTable<FoodEntry, 'id'>;
  savedFoods!: EntityTable<SavedFood, 'id'>;
  meta!: EntityTable<MetaRow, 'key'>;
  weightEntries!: EntityTable<WeightEntry, 'date'>;
  savedMeals!: EntityTable<SavedMeal, 'id'>;
  trainingProgram!: EntityTable<TrainingProgram, 'id'>;
  tmHistory!: EntityTable<TmRecord, 'id'>;
  cycles!: EntityTable<CycleRecord, 'index'>;
  workoutSessions!: EntityTable<WorkoutSession, 'id'>;
  slotChoices!: EntityTable<SlotChoice, 'slotKey'>;
  coachNotes!: EntityTable<CoachNote, 'id'>;
  coachMessages!: EntityTable<CoachChatMessage, 'id'>;
  planChanges!: EntityTable<PlanChange, 'id'>;

  constructor(name = 'philip') {
    super(name);
    this.version(1).stores({
      profile: 'id',
      targetPlans: '++id, effectiveFrom',
      foodEntries: 'id, date, createdAt, savedFoodId, name',
      savedFoods: 'id, name, lastUsedAt, useCount',
      meta: 'key',
    });
    // v2 (QA round 2): weight log keyed by date (one entry per day), and optional profile body fat.
    // Every v1 table and record is kept as is.
    this.version(2)
      .stores({ weightEntries: 'date' })
      .upgrade(async (tx) => {
        await tx
          .table('profile')
          .toCollection()
          .modify((p: Partial<Profile>) => {
            if (p.bodyFatPct === undefined) p.bodyFatPct = null;
          });
      });
    // v3 (Story 3): saved meals — named combinations of foods. Purely additive; no record changes.
    this.version(3).stores({ savedMeals: 'id, name, lastUsedAt' });
    // v4 (Story 5): training program, append-only TM history, cycles, workout sessions and the owner's
    // menu swaps; profile gains an optional long-term body-fat target. Every earlier record is kept.
    this.version(4)
      .stores({
        trainingProgram: 'id',
        tmHistory: '++id, lift, effectiveCycle',
        cycles: 'index',
        workoutSessions: 'id, date, [cycle+week+day], status',
        slotChoices: 'slotKey',
      })
      .upgrade(async (tx) => {
        await tx
          .table('profile')
          .toCollection()
          .modify((p: Partial<Profile>) => {
            if (p.targetBodyFatPct === undefined) p.targetBodyFatPct = null;
          });
      });
    // v5 (Story 9): Philip's memory — durable notes and the Ask Philip chat. Purely additive.
    this.version(5).stores({ coachNotes: '++id, createdAt', coachMessages: '++id, at' });
    // v6 (Story 11): goal events and Philip's plans for them (waiting → ready → applied / undone). Additive.
    this.version(6).stores({ planChanges: '++id, at, status, cycle' });
    // Story 19 (OBS-51786D): whoever reads or writes the program refreshes the custom exercises the
    // pure training code looks up (names, load kind). No schema change.
    this.trainingProgram.hook('reading', (p?: TrainingProgram) => {
      if (p) {
        setCustomExercises(p.customExercises);
        setFocus(p.focus);
      }
      return p as TrainingProgram;
    });
    this.trainingProgram.hook('creating', (_k, p) => {
      setCustomExercises(p?.customExercises);
      setFocus(p?.focus);
    });
    this.trainingProgram.hook('updating', (mods, _k, p) => {
      const m = mods as Partial<TrainingProgram>;
      setCustomExercises('customExercises' in mods ? m.customExercises : p?.customExercises);
      // Story 20 (PB-4.9): the focus menu changes, refreshed the same way.
      setFocus('focus' in mods ? m.focus : p?.focus);
    });
  }
}

export const db = new PhilipDB();

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  // Fallback for older engines.
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

export function defaultProfile(): Profile {
  return {
    id: 'me',
    sex: null,
    birthDate: null,
    heightCm: null,
    weightKg: null,
    bodyFatPct: null,
    activityLevel: null,
    trainingDaysPerWeek: null,
    goal: null,
    targetWeightKg: null,
    weeklyRateKg: null,
    targetBodyFatPct: null,
    unitPrefs: { weight: 'lb', height: 'in' },
    locale: 'en-US',
    geminiKey: null,
    geminiModel: null,
    adherenceEnabled: false,
  };
}

/** Ensures the singleton profile exists. Safe to call repeatedly. */
export async function initDatabase(database: PhilipDB = db): Promise<void> {
  await database.open();
  // Story 37: a read first, so only a genuinely empty database pays for a read-write transaction. Every
  // other cold start used to open one before anything could be drawn.
  if (!(await database.profile.get('me'))) {
    await database.transaction('rw', database.profile, async () => {
      if (!(await database.profile.get('me'))) await database.profile.put(defaultProfile());
    });
  }
}
