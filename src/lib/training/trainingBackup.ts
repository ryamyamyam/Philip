/**
 * The optional `training` block of a backup (Story 5, T-012). Backups without it (made before
 * Story 5) restore unchanged; `schemaVersion` stays 1. Validation is structural and strict on the
 * fields the app relies on; anything wrong throws `TrainingBackupError` (wrapped as `invalid`).
 */
import { PB_BREAK } from '../playbook/rules';
import type { CycleBreak } from './breaks';
import { CUSTOM_KINDS, cleanCustomName, type CustomExercise } from './custom';
import type { DeloadCall } from './deload';
import { MUSCLES, type FocusLevel, type FocusSetting, type FocusSlot, type Muscle } from './focusSlots';
import { migrateFocus } from './focusMigrate';
import { EXTRA_SLOTS } from './exercises';
import type { PhilipDB } from '../../db/db';
import type {
  AccessoryOverride,
  CardioLog,
  CoachChange,
  CoachChatMessage,
  CoachNote,
  CoachThread,
  IsoWeekday,
  ReviewApplied,
  ActualSet,
  CycleRecord,
  PlanChange,
  SessionExercise,
  SlotChoice,
  TmRecord,
  TrainingAvailability,
  TrainingProgram,
  Treadmill,
  WorkoutSession,
} from '../../db/types';
import { isValidYmd } from '../date';
import type { Prescribed } from './session';
import type { Gym, Machine } from '../../db/types';
import { PB_LOADS } from '../playbook/rules';

/** Story 23: where a machine's photo lives in `meta` (same key as `lib/training/machines.ts`). */
const photoKey = (id: string) => `machinePhoto:${id}`;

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
}

export const emptyTraining = (): TrainingBackup => ({ program: null, tmHistory: [], cycles: [], sessions: [], slotChoices: [] });

export async function exportTraining(database: PhilipDB): Promise<TrainingBackup> {
  const program = (await database.trainingProgram.get('me')) ?? null;
  const machinePhotos: { id: string; dataUrl: string }[] = [];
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
  };
}

export class TrainingBackupError extends Error {
  constructor(msg: string) {
    super(msg);
    this.name = 'TrainingBackupError';
  }
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const LIFTS = ['squat', 'bench', 'rdl', 'ohp'] as const;
const BLOCKS = ['A', 'B', 'C', 'D'] as const;
const PHASES = ['lose', 'maintain', 'gain'] as const;

function fail(path: string, msg: string): never {
  throw new TrainingBackupError(`training.${path}: ${msg}`);
}
function obj(x: unknown, path: string): Obj {
  if (!isObj(x)) fail(path, 'not an object');
  return x;
}
function list(x: unknown, path: string): unknown[] {
  if (x == null) return [];
  if (!Array.isArray(x)) fail(path, 'must be a list');
  return x;
}
function num(o: Obj, k: string, path: string, min = -1e15, max = 1e15): number {
  const v = o[k];
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) fail(path, `${k} must be a number in range`);
  return v;
}
function numOrNull(o: Obj, k: string, path: string, min?: number, max?: number): number | null {
  return o[k] == null ? null : num(o, k, path, min, max);
}
function str(o: Obj, k: string, path: string, max = 200): string {
  const v = o[k];
  if (typeof v !== 'string' || v.length > max) fail(path, `${k} must be text`);
  return v;
}
function oneOf<T extends string>(o: Obj, k: string, allowed: readonly T[], path: string): T {
  const v = o[k];
  if (typeof v !== 'string' || !(allowed as readonly string[]).includes(v)) fail(path, `${k} has an unexpected value`);
  return v as T;
}
function int<T extends number>(o: Obj, k: string, allowed: readonly T[], path: string): T {
  const v = o[k];
  if (typeof v !== 'number' || !(allowed as readonly number[]).includes(v)) fail(path, `${k} has an unexpected value`);
  return v as T;
}
const bool = (o: Obj, k: string) => o[k] === true;

function tms(x: unknown, path: string): Record<(typeof LIFTS)[number], number> {
  const o = obj(x, path);
  return {
    squat: num(o, 'squat', path, 0, 1000),
    bench: num(o, 'bench', path, 0, 1000),
    rdl: num(o, 'rdl', path, 0, 1000),
    ohp: num(o, 'ohp', path, 0, 1000),
  };
}

function program(x: unknown): TrainingProgram | null {
  if (x == null) return null;
  const p = 'program';
  const o = obj(x, p);
  const bar = obj(o.bar, `${p}.bar`);
  const plates = list(bar.plates, `${p}.bar.plates`).map((v) => {
    if (typeof v !== 'number' || !(v > 0) || v > 100) fail(`${p}.bar.plates`, 'bad plate size');
    return v;
  });
  return {
    id: 'me',
    startedAt: num(o, 'startedAt', p),
    bar: { barKg: num(bar, 'barKg', `${p}.bar`, 0, 50), plateUnit: oneOf(bar, 'plateUnit', ['kg', 'lb'], `${p}.bar`), plates },
    weightUnit: oneOf(o, 'weightUnit', ['kg', 'lb'], p),
    unavailableEquipment: list(o.unavailableEquipment, `${p}.unavailableEquipment`).filter((s): s is string => typeof s === 'string'),
    currentCycle: num(o, 'currentCycle', p, 0, 10000),
    createdAt: num(o, 'createdAt', p),
    updatedAt: num(o, 'updatedAt', p),
    ...(o.trainingDays != null ? { trainingDays: trainingDays(o.trainingDays, `${p}.trainingDays`) } : {}),
    ...(o.availability != null ? { availability: availability(o.availability, `${p}.availability`) } : {}),
    ...(typeof o.carbDays === 'boolean' ? { carbDays: o.carbDays } : {}),
    ...(o.dayOrder != null ? { dayOrder: dayOrder(o.dayOrder, `${p}.dayOrder`) } : {}),
    ...(o.nextOverrides != null ? { nextOverrides: list(o.nextOverrides, `${p}.nextOverrides`).map((v, i) => override(v, `${p}.nextOverrides[${i}]`)) } : {}),
    ...(o.treadmill != null ? { treadmill: treadmill(o.treadmill, `${p}.treadmill`) } : {}),
    ...(o.weekDays != null ? { weekDays: weekDays(o.weekDays, `${p}.weekDays`) } : {}),
    ...(o.dayRotation != null ? { dayRotation: dayPerm(o.dayRotation, `${p}.dayRotation`) } : {}),
    ...(o.weekSwap != null ? { weekSwap: weekSwap(o.weekSwap, `${p}.weekSwap`) } : {}),
    ...(o.customExercises != null ? { customExercises: list(o.customExercises, `${p}.customExercises`).map((v, i) => customExercise(v, `${p}.customExercises[${i}]`)) } : {}),
    ...(o.focus != null ? { focus: focus(o.focus, `${p}.focus`) } : {}),
    // Story 23 (optional; schemaVersion stays 1).
    ...(o.gyms != null ? { gyms: list(o.gyms, `${p}.gyms`).map((v, i) => gym(v, `${p}.gyms[${i}]`)) } : {}),
    ...(typeof o.gymId === 'string' ? { gymId: str(o, 'gymId', p, 100) } : {}),
    ...(o.machines != null ? { machines: list(o.machines, `${p}.machines`).map((v, i) => machine(v, `${p}.machines[${i}]`)) } : {}),
    ...(o.machineLast != null ? { machineLast: machineLast(o.machineLast, `${p}.machineLast`) } : {}),
    // Story 28 (optional; schemaVersion stays 1).
    ...(o.mode === 'own' ? { mode: 'own' as const } : {}),
    // Story 29 (optional; schemaVersion stays 1).
    ...(typeof o.keepScreenOn === 'boolean' ? { keepScreenOn: o.keepScreenOn } : {}),
  };
}

/** Story 23: a gym. */
function gym(x: unknown, path: string): Gym {
  const o = obj(x, path);
  return { id: str(o, 'id', path, 100), name: str(o, 'name', path, 60), ...(o.plateUnit != null ? { plateUnit: oneOf(o, 'plateUnit', ['kg', 'lb'] as const, path) } : {}) };
}

const ids = (x: unknown, path: string): string[] => list(x, path).map((v) => (typeof v === 'string' && v.length <= 100 ? v : fail(path, 'bad id')));

/** Story 23: a machine and its calibration ratios (PB-8.6). */
function machine(x: unknown, path: string): Machine {
  const o = obj(x, path);
  const r = obj(o.ratios ?? {}, `${path}.ratios`);
  const ratios: Record<string, number> = {};
  for (const [k, v] of Object.entries(r)) {
    if (typeof v !== 'number' || !(v >= PB_LOADS.machineRatio[0]) || !(v <= PB_LOADS.machineRatio[1])) fail(`${path}.ratios`, 'bad ratio');
    ratios[k.slice(0, 60)] = v;
  }
  return {
    id: str(o, 'id', path, 100),
    name: str(o, 'name', path, 60),
    gymIds: ids(o.gymIds ?? [], `${path}.gymIds`),
    exerciseIds: ids(o.exerciseIds ?? [], `${path}.exerciseIds`),
    ratios,
    ...(o.photo === true ? { photo: true } : {}),
    createdAt: num(o, 'createdAt', path),
  };
}

function machineLast(x: unknown, path: string): Record<string, string> {
  const o = obj(x, path);
  return Object.fromEntries(Object.entries(o).filter((e): e is [string, string] => typeof e[1] === 'string' && e[0].length <= 200 && e[1].length <= 100));
}

/** Story 20 (PB-4.9): muscle priorities and the menu changes they made (optional; schemaVersion stays 1). */
function focus(x: unknown, path: string): FocusSetting {
  const o = obj(x, path);
  const lv = obj(o.levels ?? {}, `${path}.levels`);
  const levels: FocusSetting['levels'] = {};
  // Story 24: backups from before the back split carry one "back" group; migrateFocus maps it.
  const OLD = [...MUSCLES, 'back'] as readonly Muscle[];
  for (const m of OLD) if (lv[m] != null) levels[m] = oneOf(lv, m, ['more', 'grow', 'maintain'] as readonly FocusLevel[], `${path}.levels`);
  const from = obj(o.from, `${path}.from`);
  const so = obj(o.slots ?? {}, `${path}.slots`);
  const slots: Record<string, FocusSlot> = {};
  for (const [k, v] of Object.entries(so)) {
    if (!/^D[1-4]-(A1|A2|B|C[1-6])-[ABCD]$/.test(k)) fail(`${path}.slots`, `bad slot ${k}`);
    const q = `${path}.slots.${k}`;
    const f = obj(v, q);
    const kind = oneOf(f, 'kind', ['sets', 'moved', 'added'] as const, q);
    // Story 21: extra slots (C1–C6) are always `added`, and only they are.
    if ((kind === 'added') !== /-C[1-6]-/.test(k)) fail(q, 'kind');
    const ids = (key: string) => list(f[key] ?? [], `${q}.${key}`).filter((id): id is string => typeof id === 'string').slice(0, 12);
    slots[k] = {
      muscle: oneOf(f, 'muscle', OLD, q),
      was: oneOf(f, 'was', OLD, q),
      kind,
      sets: num(f, 'sets', q, 1, 10),
      setsWas: num(f, 'setsWas', q, 0, 10),
      ...(kind === 'moved' || kind === 'added'
        ? { pick: str(f, 'pick', q, 60), swaps: ids('swaps').slice(0, 2) as [string, string], more: ids('more'), repMin: num(f, 'repMin', q, 1, 120), repMax: num(f, 'repMax', q, 1, 120) }
        : {}),
    };
    if ((kind === 'moved' || kind === 'added') && slots[k]!.swaps!.length !== 2) fail(q, 'swaps');
  }
  const out: FocusSetting = { levels, from: { cycle: num(from, 'cycle', `${path}.from`, 1, 10000), week: int(from, 'week', [1, 2, 3, 4] as const, `${path}.from`) }, slots, setAt: num(o, 'setAt', path), ...(o.replan === true ? { replan: true } : {}) };
  return migrateFocus(out) ?? out;
}

/** Story 20 (PB-9.2): his answer to "Skip the deload?" (optional). */
function deloadCall(x: unknown, path: string): DeloadCall {
  const o = obj(x, path);
  if (!isValidYmd(o.since)) fail(path, 'since');
  return {
    choice: oneOf(o, 'choice', ['skip', 'keep'] as const, path),
    at: num(o, 'at', path),
    since: o.since as string,
    stepLifts: list(o.stepLifts ?? [], `${path}.stepLifts`).map((v) => oneOf({ lift: v }, 'lift', LIFTS, `${path}.stepLifts`)),
    skippedIds: list(o.skippedIds ?? [], `${path}.skippedIds`).filter((v): v is string => typeof v === 'string'),
  };
}

/** Story 19 (OBS-51786D): one of the owner's own exercises (optional field; schemaVersion stays 1). */
function customExercise(x: unknown, path: string): CustomExercise {
  const o = obj(x, path);
  const id = o.id;
  const name = typeof o.name === 'string' ? cleanCustomName(o.name) : null;
  const row = o.row;
  if (typeof id !== 'string' || !/^custom-\d+$/.test(id)) fail(path, 'bad id');
  if (!name) fail(path, 'bad name');
  if (typeof row !== 'string' || !/^D[1-4]-(A1|A2|B)$/.test(row)) fail(path, 'bad row');
  return { id, name, kind: oneOf(o, 'kind', CUSTOM_KINDS, path), row, createdAt: num(o, 'createdAt', path) };
}

/** Story 17: a one-week move of training days (optional). */
function weekDays(x: unknown, path: string): { weekStart: string; days: IsoWeekday[] } {
  const o = obj(x, path);
  if (!isValidYmd(o.weekStart)) fail(path, 'weekStart must be a YYYY-MM-DD date');
  return { weekStart: o.weekStart as string, days: trainingDays(o.days, `${path}.days`) };
}

/** Story 17: an order of the four program days (a permutation of 1–4). */
function dayPerm(x: unknown, path: string): (1 | 2 | 3 | 4)[] {
  const d = list(x, path);
  if (d.length !== 4 || ![1, 2, 3, 4].every((n) => d.includes(n))) fail(path, 'must be the days 1–4 in some order');
  return d as (1 | 2 | 3 | 4)[];
}

function weekSwap(x: unknown, path: string): { cycle: number; week: 1 | 2 | 3 | 4; order: (1 | 2 | 3 | 4)[] } {
  const o = obj(x, path);
  return { cycle: num(o, 'cycle', path, 1, 10000), week: int(o, 'week', [1, 2, 3, 4] as const, path), order: dayPerm(o.order, `${path}.order`) };
}

/** Story 10: the owner's treadmill (optional). */
function treadmill(x: unknown, path: string): Treadmill {
  const o = obj(x, path);
  return {
    name: typeof o.name === 'string' ? o.name.slice(0, 80) : '',
    scale: oneOf(o, 'scale', ['mph', 'kmh', 'level'] as const, path),
    ...(o.maxLevel != null ? { maxLevel: num(o, 'maxLevel', path, 2, 40) } : {}),
    ...(o.minMph != null ? { minMph: num(o, 'minMph', path, 0, 2) } : {}),
    ...(o.maxMph != null ? { maxMph: num(o, 'maxMph', path, 4, 15) } : {}),
    source: oneOf(o, 'source', ['philip', 'me'] as const, path),
    ...(o.incline != null ? { incline: treadmillIncline(o.incline, `${path}.incline`) } : {}),
  };
}

/** Story 17: what the treadmill's incline number means. */
function treadmillIncline(x: unknown, path: string): NonNullable<Treadmill['incline']> {
  const o = obj(x, path);
  return {
    scale: oneOf(o, 'scale', ['pct', 'level'] as const, path),
    ...(o.maxLevel != null ? { maxLevel: num(o, 'maxLevel', path, 2, 40) } : {}),
    ...(o.maxPct != null ? { maxPct: num(o, 'maxPct', path, 1, 40) } : {}),
  };
}

const SLOTS = ['main', 'A1', 'A2', 'B', ...EXTRA_SLOTS] as const;

function dayOrder(x: unknown, path: string): Partial<Record<string, (typeof SLOTS)[number][]>> {
  const o = obj(x, path);
  const out: Partial<Record<string, (typeof SLOTS)[number][]>> = {};
  for (const k of ['1', '2', '3', '4']) {
    if (o[k] == null) continue;
    out[k] = list(o[k], `${path}.${k}`).map((v) => {
      if (typeof v !== 'string' || !(SLOTS as readonly string[]).includes(v)) fail(`${path}.${k}`, 'unknown slot');
      return v as (typeof SLOTS)[number];
    });
  }
  return out;
}

function override(x: unknown, path: string): AccessoryOverride {
  const o = obj(x, path);
  return {
    exerciseId: str(o, 'exerciseId', path, 60),
    afterSessionId: str(o, 'afterSessionId', path, 100),
    kg: numOrNull(o, 'kg', path, 0, 1000),
    reps: numOrNull(o, 'reps', path, 0, 600),
    sets: numOrNull(o, 'sets', path, 0, 20),
  };
}

function cardio(x: unknown, path: string): CardioLog {
  const o = obj(x, path);
  return {
    kind: oneOf(o, 'kind', ['incline-walk'] as const, path),
    planMin: num(o, 'planMin', path, 0, 600),
    minutes: numOrNull(o, 'minutes', path, 0, 600),
    inclinePct: numOrNull(o, 'inclinePct', path, 0, 100),
    speed: numOrNull(o, 'speed', path, 0, 100),
    speedUnit: oneOf(o, 'speedUnit', ['mph', 'kmh', 'level'] as const, path),
    ...(o.speedMph != null ? { speedMph: num(o, 'speedMph', path, 0, 30) } : {}),
    ...(o.inclineSetting != null ? { inclineSetting: num(o, 'inclineSetting', path, 0, 100) } : {}),
    done: bool(o, 'done'),
    skipped: bool(o, 'skipped'),
  };
}

function weekdays(x: unknown, path: string): IsoWeekday[] {
  return trainingDays(x, path);
}

function coachChange(x: unknown, path: string): CoachChange {
  const o = obj(x, path);
  const kind = oneOf(o, 'kind', ['tm', 'rest', 'swap', 'next', 'days', 'order'] as const, path);
  switch (kind) {
    case 'tm':
      return { kind, lift: oneOf(o, 'lift', LIFTS, path), toKg: num(o, 'toKg', path, 0, 1000) };
    case 'rest':
      return { kind, extraSec: num(o, 'extraSec', path, 0, 600) };
    case 'swap':
      return { kind, day: int(o, 'day', [1, 2, 3, 4] as const, path), slot: oneOf(o, 'slot', ['A1', 'A2', 'B'] as const, path), exerciseId: str(o, 'exerciseId', path, 60) };
    case 'next':
      return { kind, exerciseId: str(o, 'exerciseId', path, 60), kg: numOrNull(o, 'kg', path, 0, 1000), reps: numOrNull(o, 'reps', path, 0, 600), sets: numOrNull(o, 'sets', path, 0, 20) };
    case 'days':
      return { kind, days: weekdays(o.days, `${path}.days`) };
    case 'order':
      return {
        kind,
        day: int(o, 'day', [1, 2, 3, 4] as const, path),
        order: list(o.order, `${path}.order`).map((v) => {
          if (v !== 'A1' && v !== 'A2' && v !== 'B') fail(`${path}.order`, 'unknown slot');
          return v as 'A1' | 'A2' | 'B';
        }),
      };
  }
}

function coach(x: unknown, path: string): CoachThread {
  const o = obj(x, path);
  return {
    report: str(o, 'report', path, 4000),
    ...(o.reportOutside === true ? { reportOutside: true } : {}),
    proposals: list(o.proposals, `${path}.proposals`).map((v, i) => {
      const q = `${path}.proposals[${i}]`;
      const p = obj(v, q);
      return { id: str(p, 'id', q, 100), change: coachChange(p.change, `${q}.change`), why: p.why == null ? '' : str(p, 'why', q, 1000), status: oneOf(p, 'status', ['open', 'applied', 'declined'] as const, q) };
    }),
    messages: list(o.messages, `${path}.messages`).map((v, i) => {
      const q = `${path}.messages[${i}]`;
      const m = obj(v, q);
      return { from: oneOf(m, 'from', ['me', 'philip'] as const, q), text: str(m, 'text', q, 4000), at: num(m, 'at', q), ...(m.outside === true ? { outside: true } : {}) };
    }),
    createdAt: num(o, 'createdAt', path),
    updatedAt: num(o, 'updatedAt', path),
  };
}

function trainingDays(x: unknown, path: string): IsoWeekday[] {
  const days = list(x, path).map((v) => {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > 7) fail(path, 'weekdays must be 1–7');
    return v as IsoWeekday;
  });
  if (new Set(days).size !== days.length || days.length > 7) fail(path, 'weekdays must be distinct');
  return days;
}

function reviewApplied(x: unknown, path: string): ReviewApplied {
  const o = obj(x, path);
  return {
    tm: list(o.tm, `${path}.tm`).map((v, i) => {
      const q = `${path}.tm[${i}]`;
      const t = obj(v, q);
      return { lift: oneOf(t, 'lift', LIFTS, q), fromKg: num(t, 'fromKg', q, 0, 1000), toKg: num(t, 'toKg', q, 0, 1000) };
    }),
    restBonusAddedSec: num(o, 'restBonusAddedSec', path, 0, 600),
    ...(o.swaps != null
      ? {
          swaps: list(o.swaps, `${path}.swaps`).map((v, i) => {
            const q = `${path}.swaps[${i}]`;
            const w = obj(v, q);
            return { slotKey: str(w, 'slotKey', q, 30), from: w.from == null ? null : str(w, 'from', q, 60), to: str(w, 'to', q, 60) };
          }),
        }
      : {}),
    ...(o.days != null
      ? (() => {
          const d = obj(o.days, `${path}.days`);
          return { days: { from: d.from == null ? null : trainingDays(d.from, `${path}.days.from`), to: trainingDays(d.to, `${path}.days.to`) } };
        })()
      : {}),
    ...(o.orders != null
      ? {
          orders: list(o.orders, `${path}.orders`).map((v, i) => {
            const q = `${path}.orders[${i}]`;
            const w = obj(v, q);
            const one = (x: unknown) => dayOrder({ 1: x }, q)['1'] ?? [];
            return { day: int(w, 'day', [1, 2, 3, 4] as const, q), from: w.from == null ? null : one(w.from), to: one(w.to) };
          }),
        }
      : {}),
  };
}

function tmRecord(x: unknown, i: number): TmRecord {
  const p = `tmHistory[${i}]`;
  const o = obj(x, p);
  return {
    lift: oneOf(o, 'lift', LIFTS, p),
    tmKg: num(o, 'tmKg', p, 0, 1000),
    effectiveCycle: num(o, 'effectiveCycle', p, 0, 10000),
    reason: oneOf(o, 'reason', ['setup', 'cycle', 'miss', 'pain', 'retest', 'adjust', 'undo', 'unrated'], p),
    createdAt: num(o, 'createdAt', p),
  };
}

/** Story 12: optional planned length and goal date. Older backups have neither. */
function goalLength(g: Record<string, unknown>, path: string): { weeks?: number; deadline?: string } {
  return {
    ...(g.weeks != null ? { weeks: num(g, 'weeks', path, 0.5, 60) } : {}),
    ...(g.deadline != null ? { deadline: isValidYmd(g.deadline) ? g.deadline : fail(path, 'deadline') } : {}),
  };
}

function availability(x: unknown, path: string): TrainingAvailability {
  const o = obj(x, path);
  return { strengthMin: num(o, 'strengthMin', path, 10, 240), cardioMin: num(o, 'cardioMin', path, 0, 240) };
}

function cycle(x: unknown, i: number): CycleRecord {
  const p = `cycles[${i}]`;
  const o = obj(x, p);
  const g = obj(o.goal, `${p}.goal`);
  return {
    index: num(o, 'index', p, 1, 10000),
    block: oneOf(o, 'block', BLOCKS, p),
    startedAt: num(o, 'startedAt', p),
    phase: oneOf(o, 'phase', PHASES, p),
    tms: tms(o.tms, `${p}.tms`),
    goal: {
      startWeightKg: num(g, 'startWeightKg', `${p}.goal`, 20, 400),
      startBfPct: numOrNull(g, 'startBfPct', `${p}.goal`, 3, 60),
      endWeightKg: num(g, 'endWeightKg', `${p}.goal`, 20, 400),
      weeklyRatePct: num(g, 'weeklyRatePct', `${p}.goal`, -5, 5),
      bfLinePct: numOrNull(g, 'bfLinePct', `${p}.goal`, 3, 60),
      source: oneOf(g, 'source', ['philip', 'user'], `${p}.goal`),
      targetPlanId: numOrNull(g, 'targetPlanId', `${p}.goal`),
      ...goalLength(g, `${p}.goal`),
    },
    ...(o.restBonusSec != null ? { restBonusSec: num(o, 'restBonusSec', p, 0, 600) } : {}),
    ...(o.cardioMin != null ? { cardioMin: num(o, 'cardioMin', p, 1, 240) } : {}),
    ...(o.reachedAt != null ? { reachedAt: isValidYmd(o.reachedAt) ? o.reachedAt : fail(p, 'reachedAt') } : {}),
    ...(o.endedEarly != null
      ? { endedEarly: { at: num(obj(o.endedEarly, `${p}.endedEarly`), 'at', p), reason: oneOf(obj(o.endedEarly, `${p}.endedEarly`), 'reason', ['goal-reached', 'restart'], p) } }
      : {}),
    ...(o.breaks != null ? { breaks: list(o.breaks, `${p}.breaks`).map((v, i) => cycleBreak(v, `${p}.breaks[${i}]`)) } : {}),
    ...(o.breakAskDismissed != null ? { breakAskDismissed: isValidYmd(o.breakAskDismissed) ? o.breakAskDismissed : fail(p, 'breakAskDismissed') } : {}),
    // Story 20 (optional).
    ...(o.breakAskDismissedAll != null ? { breakAskDismissedAll: list(o.breakAskDismissedAll, `${p}.breakAskDismissedAll`).map((v) => (isValidYmd(v) ? v : fail(p, 'breakAskDismissedAll'))) } : {}),
    ...(o.deloadCall != null ? { deloadCall: deloadCall(o.deloadCall, `${p}.deloadCall`) } : {}),
    // Story 25 (optional; absent = a cycle from before Story 25).
    ...(o.effort != null ? { effort: oneOf(o, 'effort', ['phaseIn', 'full'] as const, p) } : {}),
  };
}

/** Story 19 (PB-9.1): one break on a cycle (optional field; schemaVersion stays 1). */
function cycleBreak(x: unknown, path: string): CycleBreak {
  const o = obj(x, path);
  const ymd = (k: string) => (isValidYmd(o[k]) ? (o[k] as string) : fail(path, k));
  const start = ymd('start');
  const end = ymd('end');
  if (end < start) fail(path, 'end before start');
  const tier = oneOf(o, 'tier', PB_BREAK.tiers.map((t) => t.id), path);
  let reentry: CycleBreak['reentry'] = null;
  if (o.reentry != null) {
    const r = obj(o.reentry, `${path}.reentry`);
    reentry = { sessions: num(r, 'sessions', path, 0, 20), loadPct: num(r, 'loadPct', path, 0.5, 1), volume: num(r, 'volume', path, 0.3, 1) };
  }
  const u = obj(o.undo ?? {}, `${path}.undo`);
  return {
    start,
    end,
    activity: oneOf(o, 'activity', ['none', 'light', 'trained'], path),
    choice: oneOf(o, 'choice', ['shift', 'keep'], path),
    tier,
    reentry,
    ...(o.confessed != null ? { confessed: { back: num(obj(o.confessed, `${path}.confessed`), 'back', path, 0, 100) } } : {}),
    createdAt: num(o, 'createdAt', path),
    undo: {
      deadline: isValidYmd(u.deadline) ? u.deadline : null,
      skippedIds: list(u.skippedIds ?? [], `${path}.undo.skippedIds`).filter((v): v is string => typeof v === 'string'),
      tmBefore: list(u.tmBefore ?? [], `${path}.undo.tmBefore`).map((v, i) => {
        const t = obj(v, `${path}.undo.tmBefore[${i}]`);
        return { lift: oneOf(t, 'lift', LIFTS, path), tmKg: num(t, 'tmKg', path, 0, 1000) };
      }),
    },
  };
}

function prescribed(x: unknown, path: string): Prescribed {
  const o = obj(x, path);
  return {
    order: num(o, 'order', path, 0, 100),
    kind: oneOf(o, 'kind', ['warmup', 'main', 'amrap', 'top', 'backoff', 'accessory'], path),
    kg: numOrNull(o, 'kg', path, 0, 1000),
    pct: numOrNull(o, 'pct', path, 0, 2),
    repMin: num(o, 'repMin', path, 0, 600),
    repMax: num(o, 'repMax', path, 0, 600),
    timed: bool(o, 'timed'),
    perSide: bool(o, 'perSide'),
    rir: num(o, 'rir', path, 0, 10),
    restSec: num(o, 'restSec', path, 0, 3600),
    ...(o.targetReps != null ? { targetReps: num(o, 'targetReps', path, 0, 600) } : {}),
    ...(o.estimate === true ? { estimate: true } : {}),
    ...(o.assist === true ? { assist: true } : {}),
    // Story 16 (PB-8.4): the check replaced Philip's number (optional).
    ...(o.corrected != null ? { corrected: corrected(o.corrected, `${path}.corrected`) } : {}),
    ...(typeof o.bw === 'string' && BW_CHANGES.includes(o.bw as NonNullable<Prescribed['bw']>) ? { bw: o.bw as NonNullable<Prescribed['bw']> } : {}),
    ...(o.dropOff === 'rest' || o.dropOff === 'set' ? { dropOff: o.dropOff } : {}),
    ...(o.rated === true ? { rated: true as const } : {}),
  };
}

const BW_CHANGES: readonly NonNullable<Prescribed['bw']>[] = ['first', 'reps', 'set', 'offerLoad', 'assisted'];

function corrected(x: unknown, path: string): NonNullable<Prescribed['corrected']> {
  const o = obj(x, path);
  return { fromKg: num(o, 'fromKg', path, 0, 1000), reason: oneOf(o, 'reason', ['aboveBand', 'belowBand', 'overBodyWeight'] as const, path) };
}

function actual(x: unknown, path: string): ActualSet {
  const o = obj(x, path);
  return {
    order: num(o, 'order', path, 0, 100),
    kg: numOrNull(o, 'kg', path, 0, 1000),
    reps: numOrNull(o, 'reps', path, 0, 600),
    done: bool(o, 'done'),
    pain: bool(o, 'pain'),
    copiedFromOrder: bool(o, 'copiedFromOrder'),
    ...(o.flag != null ? { flag: oneOf(o, 'flag', ['breath', 'heavy', 'easy', 'stop', 'pain'] as const, path) } : {}),
    ...(o.note != null ? { note: str(o, 'note', path, 1000) } : {}),
    ...(o.doneAt != null ? { doneAt: num(o, 'doneAt', path, 0) } : {}),
    // Story 25 (PB-4.12, optional): reps he had left, 0–5 (5 = five or more).
    ...(o.rir != null ? { rir: Math.round(num(o, 'rir', path, 0, 5)) } : {}),
  };
}

function exercise(x: unknown, path: string): SessionExercise {
  const o = obj(x, path);
  return {
    slot: oneOf(o, 'slot', ['main', 'A1', 'A2', 'B', ...EXTRA_SLOTS], path),
    exerciseId: str(o, 'exerciseId', path, 60),
    swappedFrom: o.swappedFrom == null ? null : str(o, 'swappedFrom', path, 60),
    note: o.note == null ? '' : str(o, 'note', path, 1000),
    prescription: list(o.prescription, `${path}.prescription`).map((s, i) => prescribed(s, `${path}.prescription[${i}]`)),
    actual: list(o.actual, `${path}.actual`).map((s, i) => actual(s, `${path}.actual[${i}]`)),
    ...(o.skipped === true ? { skipped: true } : {}),
    ...(o.noteSavedAt != null ? { noteSavedAt: num(o, 'noteSavedAt', path, 0) } : {}),
    ...(o.otherMachine === true ? { otherMachine: true } : {}),
    ...(o.endedEarly === true ? { endedEarly: true } : {}),
    ...(o.continues === true ? { continues: true } : {}),
    ...(o.heavyOk === true ? { heavyOk: true } : {}),
    ...(typeof o.machineId === 'string' ? { machineId: str(o, 'machineId', path, 100) } : {}),
    ...(o.machineRatio != null ? { machineRatio: num(o, 'machineRatio', path, PB_LOADS.machineRatio[0], PB_LOADS.machineRatio[1]) } : {}),
    // Story 24 (PB-5.7): supersets.
    ...(o.pairWith != null ? { pairWith: oneOf(o, 'pairWith', ['A1', 'A2', 'B', ...EXTRA_SLOTS] as const, path) } : {}),
    ...(o.single === true ? { single: true } : {}),
    ...(o.originalPrescription != null
      ? { originalPrescription: list(o.originalPrescription, `${path}.originalPrescription`).map((s, i) => prescribed(s, `${path}.originalPrescription[${i}]`)) }
      : {}),
  };
}

function session(x: unknown, i: number): WorkoutSession {
  const p = `sessions[${i}]`;
  const o = obj(x, p);
  if (!isValidYmd(o.date)) fail(p, 'date must be a YYYY-MM-DD date');
  return {
    id: str(o, 'id', p, 100),
    date: o.date,
    // Story 28: an own-menu session sits outside the program (cycle 0).
    cycle: num(o, 'cycle', p, o.own === true ? 0 : 1, 10000),
    block: oneOf(o, 'block', BLOCKS, p),
    week: int(o, 'week', [1, 2, 3, 4] as const, p),
    day: int(o, 'day', [1, 2, 3, 4] as const, p),
    status: oneOf(o, 'status', ['in_progress', 'done', 'skipped'], p),
    estMinutes: num(o, 'estMinutes', p, 0, 600),
    startedAt: num(o, 'startedAt', p),
    finishedAt: numOrNull(o, 'finishedAt', p),
    exercises: list(o.exercises, `${p}.exercises`).map((e, j) => exercise(e, `${p}.exercises[${j}]`)),
    ...(o.reviewed === true ? { reviewed: true } : {}),
    ...(o.reviewApplied != null ? { reviewApplied: reviewApplied(o.reviewApplied, `${p}.reviewApplied`) } : {}),
    ...(o.cardio != null ? { cardio: cardio(o.cardio, `${p}.cardio`) } : {}),
    ...(o.coach != null ? { coach: coach(o.coach, `${p}.coach`) } : {}),
    ...(o.editing === true ? { editing: true } : {}),
    // Story 16 §3.4 (optional).
    ...(o.note != null ? { note: str(o, 'note', p, 1000) } : {}),
    ...(o.noteSavedAt != null ? { noteSavedAt: num(o, 'noteSavedAt', p, 0) } : {}),
    ...(o.skipReason === 'deload' ? { skipReason: 'deload' as const } : {}),
    ...(typeof o.gymId === 'string' ? { gymId: str(o, 'gymId', p, 100) } : {}),
    ...(o.stayAck != null ? { stayAck: num(o, 'stayAck', p, 0) } : {}),
    ...(o.own === true ? { own: true as const } : {}),
  };
}

function choice(x: unknown, i: number): SlotChoice {
  const p = `slotChoices[${i}]`;
  const o = obj(x, p);
  return { slotKey: str(o, 'slotKey', p, 30), exerciseId: str(o, 'exerciseId', p, 60), chosenAt: num(o, 'chosenAt', p) };
}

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
  };
}

/** Story 23: one machine photo. Only JPEG/PNG data URLs, at most ~2 MB each. */
function machinePhotoRow(x: unknown, i: number): { id: string; dataUrl: string } {
  const p = `machinePhotos[${i}]`;
  const o = obj(x, p);
  const dataUrl = str(o, 'dataUrl', p, 2_800_000);
  if (!/^data:image\/(jpeg|png);base64,/.test(dataUrl)) fail(p, 'not an image');
  return { id: str(o, 'id', p, 100), dataUrl };
}

/**
 * Story 11: kept as history. Structural check of what Goal history reads; the nested plan is kept as
 * is (only shown, never applied). Undo data is dropped and unfinished requests become dismissed.
 */
function planChange(x: unknown, i: number): PlanChange {
  const p = `planChanges[${i}]`;
  const o = obj(x, p);
  const ch = obj(o.choice, `${p}.choice`);
  const status = oneOf(o, 'status', ['waiting', 'ready', 'applied', 'undone', 'dismissed'], p);
  return {
    at: num(o, 'at', p, 0),
    cycle: num(o, 'cycle', p, 0, 10000),
    event: oneOf(o, 'event', ['reached', 'offtrack', 'manual'], p),
    reason: oneOf(o, 'reason', ['weight', 'bf', 'stalled', 'tooFast', 'bfCeiling', 'manual'], p),
    restart: o.restart === true,
    choice: {
      phase: oneOf(ch, 'phase', PHASES, `${p}.choice`),
      startWeightKg: num(ch, 'startWeightKg', `${p}.choice`, 20, 400),
      startBfPct: numOrNull(ch, 'startBfPct', `${p}.choice`, 3, 60),
      endWeightKg: num(ch, 'endWeightKg', `${p}.choice`, 20, 400),
      weeklyRatePct: num(ch, 'weeklyRatePct', `${p}.choice`, -5, 5),
      bfLinePct: numOrNull(ch, 'bfLinePct', `${p}.choice`, 3, 60),
      source: oneOf(ch, 'source', ['philip', 'user', 'repeat'], `${p}.choice`),
      ...goalLength(ch, `${p}.choice`),
    },
    status: status === 'waiting' || status === 'ready' ? 'dismissed' : status,
    prompt: typeof o.prompt === 'string' ? o.prompt.slice(0, 40000) : '',
    jobId: null,
    ranges: isObj(o.ranges) ? (o.ranges as unknown as PlanChange['ranges']) : null,
    proposal: isObj(o.proposal) ? (o.proposal as unknown as PlanChange['proposal']) : null,
    accepted: isObj(o.accepted) ? (o.accepted as unknown as PlanChange['accepted']) : null,
    undo: null,
    appliedAt: o.appliedAt == null ? null : num(o, 'appliedAt', p, 0),
  };
}

function coachNote(x: unknown, i: number): CoachNote {
  const p = `coachNotes[${i}]`;
  const o = obj(x, p);
  const source = o.source === 'ask' ? 'ask' : o.source === 'report' ? 'report' : fail(p, 'source');
  return { text: str(o, 'text', p, 400), source, sessionId: o.sessionId == null ? null : str(o, 'sessionId', p), createdAt: num(o, 'createdAt', p, 0) };
}

function coachMessage(x: unknown, i: number): CoachChatMessage {
  const p = `coachMessages[${i}]`;
  const o = obj(x, p);
  const from = o.from === 'me' ? 'me' : o.from === 'philip' ? 'philip' : fail(p, 'from');
  // Story 29 (optional; schemaVersion stays 1).
  return { from, text: str(o, 'text', p, 2000), at: num(o, 'at', p, 0), ...(o.outside === true ? { outside: true } : {}) };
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
  return added;
}

/** Story 23: machine photos. Replace clears the old ones first; merge only adds photos this device lacks. */
async function restorePhotos(database: PhilipDB, t: TrainingBackup, replace: boolean): Promise<void> {
  if (replace) await database.meta.where('key').startsWith('machinePhoto:').delete();
  for (const ph of t.machinePhotos ?? []) {
    if (!replace && (await database.meta.get(photoKey(ph.id)))) continue;
    await database.meta.put({ key: photoKey(ph.id), value: ph.dataUrl });
  }
}

/** Story 9: notes and the Ask chat. Replace clears them; merge adds notes and lines this device doesn't have. */
async function restoreMemory(database: PhilipDB, t: TrainingBackup, mode: 'merge' | 'replace'): Promise<void> {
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
