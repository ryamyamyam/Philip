/**
 * Story 39 (S-A3): one round trip over every optional field of the stored training types.
 *
 * Two fields added in Story 37 -- `TmRecord.bankKg` (PB-4.15's banked share of a step) and
 * `ActualSet.restCutSec` (PB-5.9's rest cut short) -- were written into every backup and silently
 * dropped by every restore, because the readers in `sessions.ts` never named them. Fixing those two
 * does nothing about the third, so this file pins the readers to the types instead:
 *
 *   every fixture below is typed `Required<T>`, so adding an optional field to any of these types
 *   stops this file compiling until the field is named here, and the round trip then fails until the
 *   reader names it too.
 *
 * That is the same trick as Story 38's `BACKUP_SECTIONS` test, one level down: sections there, fields
 * here. Numbers and dates are invented, as every fixture in this repo must be.
 */
import { describe, expect, it } from 'vitest';
import { parseTraining } from './parse';
import { PB_BREAK } from '../../playbook/rules';
import type { FocusSetting, FocusSlot } from '../focusSlots';
import type { CycleBreak } from '../breaks';
import type { Prescribed } from '../session';
import type {
  ActualSet,
  CoachChatMessage,
  CoachNote,
  CycleRecord,
  Gym,
  LoggedPr,
  Machine,
  SessionExercise,
  SlotChoice,
  TmRecord,
  Treadmill,
  WorkoutSession,
} from '../../../db/types';

/** Names every field of T, optional ones included. A new optional field breaks the build here first. */
const allOf = <T>(v: Required<T>): T => v as T;

const tm = allOf<TmRecord>({
  id: 7,
  lift: 'squat',
  tmKg: 11.5,
  effectiveCycle: 3,
  reason: 'cycle',
  createdAt: 1_000_000,
  bankKg: 2.5,
});

const set = allOf<ActualSet>({
  order: 1,
  kg: 22.5,
  reps: 4,
  done: true,
  pain: false,
  copiedFromOrder: false,
  flag: 'heavy',
  note: 'a made-up note',
  doneAt: 1_000_100,
  rir: 2,
  restCutSec: 35,
});

const pre = allOf<Prescribed>({
  order: 1,
  kind: 'top',
  kg: 22.5,
  pct: 0.9,
  repMin: 3,
  repMax: 5,
  timed: false,
  perSide: false,
  rir: 2,
  restSec: 120,
  targetReps: 4,
  estimate: true,
  assist: true,
  corrected: { fromKg: 20, reason: 'aboveBand' },
  bw: 'reps',
  dropOff: 'rest',
  rated: true,
});

const ex = allOf<SessionExercise>({
  slot: 'C1',
  exerciseId: 'made-up-exercise',
  swappedFrom: 'another-made-up-exercise',
  note: 'a made-up exercise note',
  prescription: [pre],
  actual: [set],
  skipped: true,
  originalPrescription: [pre],
  noteSavedAt: 1_000_200,
  otherMachine: true,
  heavyOk: true,
  rirTest: true,
  endedEarly: true,
  continues: true,
  partId: 'part-made-up-session-0-1-b',
  machineId: 'made-up-machine',
  machineRatio: 1.2,
  pairWith: 'B',
  single: true,
  feltOff: true,
  restMore: 2,
});

const session = allOf<WorkoutSession>({
  id: 'made-up-session',
  date: '2001-02-03',
  cycle: 3,
  block: 'C',
  week: 2,
  day: 4,
  status: 'done',
  estMinutes: 60,
  startedAt: 1_000_000,
  finishedAt: 1_003_000,
  exercises: [ex],
  reviewed: true,
  reviewApplied: { tm: [{ lift: 'squat', fromKg: 11.5, toKg: 12 }], restBonusAddedSec: 30, swaps: [{ slotKey: 'made-up-slot', from: null, to: 'made-up-exercise' }], days: { from: null, to: [1, 3, 5] }, orders: [{ day: 1, from: null, to: ['A1', 'B'] }] },
  cardio: { kind: 'incline-walk', planMin: 15, minutes: 15, inclinePct: 9, speed: 3, speedUnit: 'mph', speedMph: 3, inclineSetting: 9, done: true, skipped: false },
  coach: { report: 'a made-up report', reportOutside: true, proposals: [], messages: [], createdAt: 1_000_000, updatedAt: 1_000_500 },
  editing: true,
  editedAt: 1_000_600,
  note: 'a made-up session note',
  noteSavedAt: 1_000_300,
  skipReason: 'deload',
  gymId: 'made-up-gym',
  stayAck: 1_000_400,
  own: true,
  fit: { minutes: 45, low: true },
});

const brk = allOf<CycleBreak>({
  start: '2001-01-01',
  end: '2001-01-08',
  activity: 'none',
  choice: 'shift',
  tier: PB_BREAK.tiers[0]!.id,
  reentry: { sessions: 2, loadPct: 0.9, volume: 0.7 },
  createdAt: 1_000_000,
  confessed: { back: 2 },
  pendingTmPct: 0.9,
  undo: { deadline: '2001-01-09', skippedIds: ['made-up-session'], tmBefore: [{ lift: 'squat', tmKg: 11.5 }], shiftDays: 7, tmPct: 0.9 },
});

const cycle = allOf<CycleRecord>({
  index: 3,
  block: 'C',
  startedAt: 1_000_000,
  phase: 'gain',
  tms: { squat: 11.5, bench: 12.5, rdl: 13.5, ohp: 14.5 },
  goal: { startWeightKg: 61, startBfPct: 19, endWeightKg: 66, weeklyRatePct: 0.5, bfLinePct: 21, source: 'philip', targetPlanId: 4, weeks: 12, deadline: '2001-06-01' },
  restBonusSec: 30,
  cardioMin: 15,
  reachedAt: '2001-05-01',
  endedEarly: { at: 1_002_000, reason: 'goal-reached' },
  breaks: [brk],
  breakAskDismissed: '2001-03-01',
  breakAskDismissedAll: ['2001-03-02'],
  breakAskAgain: ['2001-03-02'],
  deloadCall: { choice: 'skip', at: 1_000_000, since: '2001-02-01', stepLifts: ['squat'], skippedIds: ['made-up-session'] },
  effort: 'full',
});

const choice = allOf<SlotChoice>({ slotKey: 'made-up-slot', exerciseId: 'made-up-exercise', chosenAt: 1_000_000 });
const note = allOf<CoachNote>({ id: 3, text: 'a made-up coach note', source: 'ask', sessionId: 'made-up-session', createdAt: 1_000_000 });
const msg = allOf<CoachChatMessage>({ id: 4, from: 'philip', text: 'a made-up line', at: 1_000_000, outside: true });

const treadmill = allOf<Treadmill>({ name: 'a made-up treadmill', scale: 'level', maxLevel: 20, minMph: 1, maxMph: 8, source: 'me', incline: { scale: 'pct', maxLevel: 15, maxPct: 15 }, calibration: { speedRatio: 1.1, measuredMph: 3.3, fromMph: 3, at: '2001-04-01' } });
const gym = allOf<Gym>({ id: 'made-up-gym', name: 'A Made-Up Gym', plateUnit: 'lb' });
const machine = allOf<Machine>({ id: 'made-up-machine', name: 'A Made-Up Machine', gymIds: ['made-up-gym'], exerciseIds: ['made-up-exercise'], ratios: { 'made-up-exercise': 1.2 }, photo: true, createdAt: 1_000_000 });
const focusSlot = allOf<FocusSlot>({ muscle: 'lats', kind: 'added', sets: 4, was: 'midBack', setsWas: 3, pick: 'made-up-exercise', swaps: ['made-up-a', 'made-up-b'], more: ['made-up-c'], repMin: 8, repMax: 12 });
// Levels name the split groups, so `migrateFocus` has nothing to rewrite and the round trip is the reader's own work.
const focus = allOf<FocusSetting>({ levels: { lats: 'more', midBack: 'grow' }, from: { cycle: 3, week: 2 }, slots: { 'D1-C1-C': focusSlot }, setAt: 1_000_000, replan: true, planner: 2 });

const pr = allOf<LoggedPr>({ id: 'made-up-pr', date: '2001-02-03', lift: 'squat', kg: 11.5, reps: 3, oneRmKg: 12.6, createdAt: 1_000_000 });

/** The whole block, as a file would carry it. */
const file = {
  program: {
    id: 'me',
    startedAt: 1_000_000,
    bar: { barKg: 20, plateUnit: 'kg', plates: [20, 10, 5] },
    weightUnit: 'kg',
    unavailableEquipment: ['made-up-equipment'],
    currentCycle: 3,
    trainingDays: [1, 3, 5],
    availability: { strengthMin: 60, cardioMin: 15 },
    carbDays: true,
    dayOrder: { '1': ['A1', 'B'] },
    nextOverrides: [{ exerciseId: 'made-up-exercise', afterSessionId: 'made-up-session', kg: 22.5, reps: 8, sets: 3 }],
    treadmill,
    weekDays: { weekStart: '2001-02-05', days: [1, 3, 5] },
    dayRotation: [1, 2, 3, 4],
    weekSwap: { cycle: 3, week: 2, order: [2, 1, 3, 4] },
    customExercises: [{ id: 'custom-1', name: 'A Made-Up Lift', kind: 'machine', row: 'D1-C1', createdAt: 1_000_000 }],
    focus,
    gyms: [gym],
    gymId: 'made-up-gym',
    machines: [machine],
    machineLast: { 'made-up-gym|made-up-exercise': 'made-up-machine' },
    mode: 'own',
    keepScreenOn: true,
    loggedPrs: [pr],
    createdAt: 1_000_000,
    updatedAt: 1_000_500,
  },
  tmHistory: [tm],
  cycles: [cycle],
  sessions: [session],
  slotChoices: [choice],
  coachNotes: [note],
  coachMessages: [msg],
  planChanges: [],
};

const { id: _tmId, ...tmWithoutId } = tm;
const { id: _noteId, ...noteWithoutId } = note;
const { id: _msgId, ...msgWithoutId } = msg;

describe('Story 39 (S-A3): the training block survives a round trip with every field set', () => {
  const back = parseTraining(JSON.parse(JSON.stringify(file)));

  it('keeps every field of a training-max record', () => {
    // `id` is Dexie's, re-issued on restore (`restoreTraining` strips it), so it is the one field the
    // reader is meant to drop. `bankKg` is the field this story adds.
    expect(back.tmHistory).toEqual([tmWithoutId]);
    expect(back.tmHistory[0]?.bankKg).toBe(2.5);
  });

  it('keeps every field of a logged set, the rest he cut short included', () => {
    expect(back.sessions[0]?.exercises[0]?.actual).toEqual([set]);
    expect(back.sessions[0]?.exercises[0]?.actual[0]?.restCutSec).toBe(35);
  });

  it('keeps every field of an exercise, a session and a cycle', () => {
    expect(back.sessions).toEqual([session]);
    expect(back.cycles).toEqual([cycle]);
  });

  it('keeps every field of the program, its gyms, machines, treadmill and logged PRs', () => {
    expect(back.program).toEqual(file.program);
  });

  it('keeps the swaps and Philip\'s memory', () => {
    expect(back.slotChoices).toEqual([choice]);
    expect(back.coachNotes).toEqual([noteWithoutId]);
    expect(back.coachMessages).toEqual([msgWithoutId]);
  });
});
