/** Story 30 (D-053): validators for the training program and its settings (moved out of trainingBackup.ts). */
import { CUSTOM_KINDS, cleanCustomName, type CustomExercise } from '../custom';
import type { DeloadCall } from '../deload';
import { MUSCLES, type FocusLevel, type FocusSetting, type FocusSlot, type Muscle } from '../focusSlots';
import { migrateFocus } from '../focusMigrate';
import { BASE_SLOTS, EXTRA_SLOTS } from '../exercises';
import type { AccessoryOverride, LoggedPr, CardioLog, CoachChange, CoachThread, IsoWeekday, ReviewApplied, TrainingProgram, Treadmill } from '../../../db/types';
import type { ProgramKeep } from '../../../db/repo';
import { isValidYmd } from '../../date';
import type { Gym, Machine } from '../../../db/types';
import { PB_LOADS } from '../../playbook/rules';
import { CALIBRATION } from '../treadmill';
import { LIFTS, fail, obj, list, num, numOrNull, str, oneOf, int, bool } from './check';
import { availability } from './sessions';

export function program(x: unknown): TrainingProgram | null {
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
    // Story 31 (optional; schemaVersion stays 1).
    ...(o.loggedPrs != null ? { loggedPrs: list(o.loggedPrs, `${p}.loggedPrs`).map((v, i) => loggedPr(v, `${p}.loggedPrs[${i}]`)) } : {}),
  };
}

/** Story 31 (PB-8.7): a PR he logged. */
export function loggedPr(x: unknown, path: string): LoggedPr {
  const o = obj(x, path);
  const date = str(o, 'date', path, 10);
  if (!isValidYmd(date)) fail(`${path}.date`, 'bad date');
  return {
    id: str(o, 'id', path, 100),
    date,
    lift: oneOf(o, 'lift', LIFTS, path),
    kg: num(o, 'kg', path, 0, 1000),
    reps: Math.round(num(o, 'reps', path, 1, 12)),
    oneRmKg: num(o, 'oneRmKg', path, 0, 1500),
    createdAt: num(o, 'createdAt', path),
  };
}

/** Story 23: a gym. */
export function gym(x: unknown, path: string): Gym {
  const o = obj(x, path);
  return { id: str(o, 'id', path, 100), name: str(o, 'name', path, 60), ...(o.plateUnit != null ? { plateUnit: oneOf(o, 'plateUnit', ['kg', 'lb'] as const, path) } : {}) };
}

export const ids = (x: unknown, path: string): string[] => list(x, path).map((v) => (typeof v === 'string' && v.length <= 100 ? v : fail(path, 'bad id')));

/** Story 23: a machine and its calibration ratios (PB-8.6). */
export function machine(x: unknown, path: string): Machine {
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

export function machineLast(x: unknown, path: string): Record<string, string> {
  const o = obj(x, path);
  return Object.fromEntries(Object.entries(o).filter((e): e is [string, string] => typeof e[1] === 'string' && e[0].length <= 200 && e[1].length <= 100));
}

/** Story 20 (PB-4.9): muscle priorities and the menu changes they made (optional; schemaVersion stays 1). */
export function focus(x: unknown, path: string): FocusSetting {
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
  const out: FocusSetting = { levels, from: { cycle: num(from, 'cycle', `${path}.from`, 1, 10000), week: int(from, 'week', [1, 2, 3, 4] as const, `${path}.from`) }, slots, setAt: num(o, 'setAt', path), ...(o.replan === true ? { replan: true } : {}), ...(o.planner != null ? { planner: num(o, 'planner', path, 1, 100) } : {}) };
  return migrateFocus(out) ?? out;
}

/** Story 20 (PB-9.2): his answer to "Skip the deload?" (optional). */
export function deloadCall(x: unknown, path: string): DeloadCall {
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
/**
 * Story 39 (S-A1): the slots an own exercise can sit in, built from the same lists the menu is built
 * from, so a row the app writes can never be a row the reader refuses. This check named A1, A2 and B
 * only, so one own exercise in a Focus slot (C1-C6) failed the whole file with "bad row" on import.
 */
const CUSTOM_ROW = new RegExp(`^D[1-4]-(${[...BASE_SLOTS, ...EXTRA_SLOTS].join('|')})$`);

export function customExercise(x: unknown, path: string): CustomExercise {
  const o = obj(x, path);
  const id = o.id;
  const name = typeof o.name === 'string' ? cleanCustomName(o.name) : null;
  const row = o.row;
  if (typeof id !== 'string' || !/^custom-\d+$/.test(id)) fail(path, 'bad id');
  if (!name) fail(path, 'bad name');
  if (typeof row !== 'string' || !CUSTOM_ROW.test(row)) fail(path, 'bad row');
  return { id, name, kind: oneOf(o, 'kind', CUSTOM_KINDS, path), row, createdAt: num(o, 'createdAt', path) };
}

/** Story 17: a one-week move of training days (optional). */
export function weekDays(x: unknown, path: string): { weekStart: string; days: IsoWeekday[] } {
  const o = obj(x, path);
  if (!isValidYmd(o.weekStart)) fail(path, 'weekStart must be a YYYY-MM-DD date');
  return { weekStart: o.weekStart as string, days: trainingDays(o.days, `${path}.days`) };
}

/** Story 17: an order of the four program days (a permutation of 1–4). */
export function dayPerm(x: unknown, path: string): (1 | 2 | 3 | 4)[] {
  const d = list(x, path);
  if (d.length !== 4 || ![1, 2, 3, 4].every((n) => d.includes(n))) fail(path, 'must be the days 1–4 in some order');
  return d as (1 | 2 | 3 | 4)[];
}

export function weekSwap(x: unknown, path: string): { cycle: number; week: 1 | 2 | 3 | 4; order: (1 | 2 | 3 | 4)[] } {
  const o = obj(x, path);
  return { cycle: num(o, 'cycle', path, 1, 10000), week: int(o, 'week', [1, 2, 3, 4] as const, path), order: dayPerm(o.order, `${path}.order`) };
}

/** Story 10: the owner's treadmill (optional). */
export function treadmill(x: unknown, path: string): Treadmill {
  const o = obj(x, path);
  return {
    name: typeof o.name === 'string' ? o.name.slice(0, 80) : '',
    scale: oneOf(o, 'scale', ['mph', 'kmh', 'level'] as const, path),
    ...(o.maxLevel != null ? { maxLevel: num(o, 'maxLevel', path, 2, 40) } : {}),
    ...(o.minMph != null ? { minMph: num(o, 'minMph', path, 0, 2) } : {}),
    ...(o.maxMph != null ? { maxMph: num(o, 'maxMph', path, 4, 15) } : {}),
    source: oneOf(o, 'source', ['philip', 'me'] as const, path),
    ...(o.incline != null ? { incline: treadmillIncline(o.incline, `${path}.incline`) } : {}),
    // Story 33 (optional; schemaVersion stays 1).
    ...(o.calibration != null ? { calibration: treadmillCalibration(o.calibration, `${path}.calibration`) } : {}),
  };
}

/** Story 33 (OBS-AEAF05): the speed correction he measured on this machine. */
export function treadmillCalibration(x: unknown, path: string): NonNullable<Treadmill['calibration']> {
  const o = obj(x, path);
  return {
    speedRatio: num(o, 'speedRatio', path, CALIBRATION.ratio[0], CALIBRATION.ratio[1]),
    measuredMph: num(o, 'measuredMph', path, 0, 20),
    fromMph: num(o, 'fromMph', path, 0, 20),
    at: str(o, 'at', path, 10),
  };
}

/** Story 17: what the treadmill's incline number means. */
export function treadmillIncline(x: unknown, path: string): NonNullable<Treadmill['incline']> {
  const o = obj(x, path);
  return {
    scale: oneOf(o, 'scale', ['pct', 'level'] as const, path),
    ...(o.maxLevel != null ? { maxLevel: num(o, 'maxLevel', path, 2, 40) } : {}),
    ...(o.maxPct != null ? { maxPct: num(o, 'maxPct', path, 1, 40) } : {}),
  };
}

export const SLOTS = ['main', 'A1', 'A2', 'B', ...EXTRA_SLOTS] as const;

export function dayOrder(x: unknown, path: string): Partial<Record<string, (typeof SLOTS)[number][]>> {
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

export function override(x: unknown, path: string): AccessoryOverride {
  const o = obj(x, path);
  return {
    exerciseId: str(o, 'exerciseId', path, 60),
    afterSessionId: str(o, 'afterSessionId', path, 100),
    kg: numOrNull(o, 'kg', path, 0, 1000),
    reps: numOrNull(o, 'reps', path, 0, 600),
    sets: numOrNull(o, 'sets', path, 0, 20),
  };
}

export function cardio(x: unknown, path: string): CardioLog {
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

export function weekdays(x: unknown, path: string): IsoWeekday[] {
  return trainingDays(x, path);
}

export function coachChange(x: unknown, path: string): CoachChange {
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

export function coach(x: unknown, path: string): CoachThread {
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

export function trainingDays(x: unknown, path: string): IsoWeekday[] {
  const days = list(x, path).map((v) => {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > 7) fail(path, 'weekdays must be 1–7');
    return v as IsoWeekday;
  });
  if (new Set(days).size !== days.length || days.length > 7) fail(path, 'weekdays must be distinct');
  return days;
}

export function reviewApplied(x: unknown, path: string): ReviewApplied {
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

/**
 * Story 39 (S-A7): the stash a Reset program leaves for the next setup. The same records the program
 * row carries, validated by the same readers, so a backup taken between a reset and the setup after it
 * restores them exactly as the program itself would.
 */
export function programKeep(x: unknown): ProgramKeep {
  const p = 'programKeep';
  const o = obj(x, p);
  return {
    ...(o.loggedPrs != null ? { loggedPrs: list(o.loggedPrs, `${p}.loggedPrs`).map((v, i) => loggedPr(v, `${p}.loggedPrs[${i}]`)) } : {}),
    ...(o.customExercises != null ? { customExercises: list(o.customExercises, `${p}.customExercises`).map((v, i) => customExercise(v, `${p}.customExercises[${i}]`)) } : {}),
    ...(o.gyms != null ? { gyms: list(o.gyms, `${p}.gyms`).map((v, i) => gym(v, `${p}.gyms[${i}]`)) } : {}),
    ...(typeof o.gymId === 'string' ? { gymId: str(o, 'gymId', p, 100) } : {}),
    ...(o.machines != null ? { machines: list(o.machines, `${p}.machines`).map((v, i) => machine(v, `${p}.machines[${i}]`)) } : {}),
    ...(o.machineLast != null ? { machineLast: machineLast(o.machineLast, `${p}.machineLast`) } : {}),
    ...(o.treadmill != null ? { treadmill: treadmill(o.treadmill, `${p}.treadmill`) } : {}),
  };
}
