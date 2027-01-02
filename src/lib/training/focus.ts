/**
 * Story 20 (D-043, PB-4.9): muscle priorities → menu changes. Pure; loaded with Settings › Training ›
 * Focus only. The four Big 4 days, the wave and the main lifts never change; only the three accessory
 * slots a day are re-picked from the existing library and given more or fewer sets:
 *
 * 1. Maintain: main-lift sets count first; a muscle keeps one slot (never under 2 sets) only as far as it
 *    needs to reach PB_FOCUS.maintain.min; its other slots are freed. Maintain never adds sets.
 * 2. Upper chest on Grow more: the bench-day chest slot becomes incline work (it still counts as chest).
 * 3. Freed slots go to Grow more muscles first (largest shortfall, a new day first for frequency), then
 *    back to Grow muscles so no slot is empty.
 * 4. Grow more muscles still under the range get extra sets on their slots (≤ maxSlotSets a slot,
 *    ≤ maxPerSession a muscle a session) while the day stays inside the session budget.
 * Grow everywhere = no change (today's menu).
 */
import type { BaseSlot, ExerciseId, Slot } from './exercises';
import { EXTRA_SLOTS, exerciseFor, slotKey, FREE } from './exercises';
import { FOCUS_PLANNER, focusSetting, focusSlotFor, MUSCLES, setFocus, type FocusLevels, type FocusSetting, type FocusSlot, type Muscle } from './focusSlots';
import { hardReps, hardSets } from './sessionLog';
import { addDays } from '../date';
import type { WorkoutSession } from '../../db/types';
import { DAY_LIFT, type Block, type Day, type LiftId, type Phase, type Week } from './program';
import { buildSession, SESSION_BUDGET_MIN, type PlannedSession } from './session';
import { isHardRir, PB_FOCUS } from '../playbook/rules';
import { moverOf } from './movers';

export const BLOCKS: readonly Block[] = ['A', 'B', 'C', 'D'];
const DAYS: readonly Day[] = [1, 2, 3, 4];
const SLOTS: readonly BaseSlot[] = ['A1', 'A2', 'B'];
const CYCLE_OF: Record<Block, number> = { A: 1, B: 2, C: 3, D: 4 };

/** Main-lift work sets count toward these muscles. */
export const MAIN_MUSCLE: Record<LiftId, Muscle> = { squat: 'quads', bench: 'chest', rdl: 'hamsGlutes', ohp: 'shoulders' };
/** D-066 (PB-4.9 update): how much of a main-lift set counts for its muscle (the press is indirect side-delt work). */
export const MAIN_SHARE: Record<LiftId, number> = { squat: 1, bench: 1, rdl: 1, ohp: PB_FOCUS.pressShare };

/** What each menu row trains (by block where a block trains something else). */
export function rowMuscle(day: Day, slot: BaseSlot, block: Block): Muscle {
  const k = `${day}-${slot}`;
  switch (k) {
    case '1-A1':
    case '3-A2':
      return 'quads';
    case '1-A2':
    case '3-A1':
      return 'hamsGlutes';
    case '1-B':
      return 'core';
    case '2-A1':
      return 'midBack';
    case '4-A1':
      return 'lats';
    case '2-A2':
      return block === 'A' ? 'upperChest' : 'chest';
    case '2-B':
      return block === 'D' ? 'arms' : 'rearDelts';
    case '3-B':
      return block === 'C' ? 'core' : 'calves';
    case '4-A2':
      return 'shoulders';
    default:
      return 'arms';
  }
}

const INCLINE = new Set<string>(['incline-db-press', 'incline-bb-press', 'incline-machine-press', 'low-to-high-cable-fly']);
const FLAT_CHEST = new Set<string>(['db-bench-press', 'machine-chest-press', 'weighted-push-up', 'dips', 'close-grip-bench', 'db-fly', 'pec-deck', 'cable-fly']);

/**
 * The muscle an exercise in a row trains (incline work is upper chest; flat pressing in an incline row is
 * chest). Story 24: in a back row, a vertical pull is lats and a row is mid back.
 */
export function muscleOf(id: string, row: Muscle): Muscle {
  if ((row === 'chest' || row === 'upperChest') && INCLINE.has(id)) return 'upperChest';
  if (row === 'upperChest' && FLAT_CHEST.has(id)) return 'chest';
  if (row === 'lats' || row === 'midBack') {
    const m = moverOf(id);
    if (m === 'vPull') return 'lats';
    if (m === 'hPull') return 'midBack';
  }
  return row;
}

/** Re-pick candidates per muscle from the existing library, with rep ranges (PB-4.9; cable fly = low-to-high). */
export const FOCUS_POOL: Record<Muscle, readonly (readonly [ExerciseId, number, number])[]> = {
  upperChest: [['incline-db-press', 8, 12], ['low-to-high-cable-fly', 12, 15], ['incline-machine-press', 8, 12], ['incline-bb-press', 6, 10]],
  chest: [['machine-chest-press', 10, 12], ['db-fly', 10, 15], ['pec-deck', 12, 15], ['db-bench-press', 8, 12]],
  // Story 24: lats = vertical pulls (width), mid back = rows (the owner prefers the machine row).
  lats: [['lat-pulldown', 8, 12], ['pull-up', 6, 10], ['neutral-pulldown', 10, 12], ['single-arm-pulldown', 10, 12]],
  midBack: [['machine-row', 8, 12], ['seated-cable-row', 10, 12], ['cs-db-row', 8, 12], ['single-arm-db-row', 8, 12]],
  shoulders: [['cable-lateral-raise', 12, 20], ['db-lateral-raise', 12, 20], ['machine-lateral-raise', 12, 20], ['seated-db-lateral-raise', 12, 15]],
  rearDelts: [['face-pull', 15, 20], ['rear-delt-fly', 15, 20], ['reverse-pec-deck', 15, 20], ['cable-rear-delt-fly', 15, 20]],
  arms: [['triceps-pushdown', 10, 12], ['cable-curl', 10, 15], ['overhead-cable-extension', 10, 12], ['hammer-curl', 8, 12]],
  core: [['cable-crunch', 10, 15], ['hanging-knee-raise', 10, 15], ['ab-wheel', 8, 12], ['reverse-crunch', 10, 15], ['pallof-press', 10, 12], ['dead-bug', 8, 12]],
  quads: [['leg-press', 10, 15], ['hack-squat', 8, 12], ['bulgarian-split-squat', 8, 10], ['goblet-squat', 10, 12]],
  hamsGlutes: [['seated-leg-curl', 10, 15], ['lying-leg-curl', 10, 12], ['hip-thrust', 8, 12], ['back-extension', 10, 15]],
  calves: [['standing-calf-raise', 10, 15], ['seated-calf-raise', 15, 20], ['leg-press-calf-raise', 10, 15], ['single-leg-calf-raise', 10, 15]],
};

export interface PlanContext {
  phase: Phase;
  choices?: Readonly<Record<string, ExerciseId>>;
  budgetMin?: number;
  /**
   * Story 21: training days a week (3–5, default 4). The four program days rotate through the calendar,
   * so a calendar week holds days ÷ 4 rotations: the weekly targets are met per calendar week.
   */
  daysPerWeek?: number;
}

/** Story 21: rotations of the four program days per calendar week. */
export const weekFactor = (daysPerWeek: number | undefined): number => (daysPerWeek ?? 4) / 4;

interface WorkSlot {
  day: Day;
  slot: Slot;
  /** Story 21: an extra slot (C1, …) the planner added because the day had time. */
  added?: boolean;
  muscle: Muscle;
  sets: number;
  was: Muscle;
  setsWas: number;
  moved?: { pick: ExerciseId; swaps: [ExerciseId, ExerciseId]; more: ExerciseId[]; repMin: number; repMax: number };
  /** Sets added for Grow more beyond the slot's planned number (taken back first when a day runs long). */
  extra: number;
}

/** Runs `fn` with a candidate focus in the registry (synchronous; the stored one is put back). */
function withSlots<T>(slots: Record<string, FocusSlot> | null, fn: () => T): T {
  const saved = focusSetting();
  setFocus(slots ? { levels: {}, from: { cycle: 0, week: 1 }, slots, setAt: 0 } : null);
  try {
    return fn();
  } finally {
    setFocus(saved);
  }
}

const TMS: Record<LiftId, number> = { squat: 100, bench: 80, rdl: 100, ohp: 50 };

/**
 * One non-deload week of `block`. `raw` (Story 21): with no time limit, so the planner sees the real
 * minutes of what it planned (the builder would otherwise trim a long day and hide the overrun).
 */
function buildWeek(block: Block, ctx: PlanContext, raw = false): PlannedSession[] {
  return DAYS.map((day) =>
    // D-066: planned on the phase-in table, the lighter one a block's first cycle runs on. Its main lifts order
    // fewer sets at RIR 4 or closer, so the plan never counts hard main sets a phase-in week doesn't have.
    buildSession({ cycle: CYCLE_OF[block], week: 1 as Week, day, phase: ctx.phase, tms: TMS, effort: 'phaseIn', ...(ctx.choices ? { choices: ctx.choices } : {}), budgetMin: raw ? 999 : (ctx.budgetMin ?? SESSION_BUDGET_MIN) }),
  );
}

export interface WeekCount {
  /** Direct work sets a week per muscle (upper chest also counts as chest). */
  sets: Record<Muscle, number>;
  /** Training days a week the muscle gets work. */
  days: Record<Muscle, number>;
  /** Estimated lifting minutes per program day. */
  minutes: Record<Day, number>;
  /** Story 21: exercises per program day (main lift included). */
  exercises: Record<Day, number>;
}

const zero = (): Record<Muscle, number> => Object.fromEntries(MUSCLES.map((m) => [m, 0])) as Record<Muscle, number>;

/** Counts a built week (one non-deload week of `block`). */
export function countWeek(sessions: readonly PlannedSession[], block: Block, slots: Record<string, FocusSlot> | null): WeekCount {
  const sets = zero();
  const daySets: Record<Muscle, Set<Day>> = Object.fromEntries(MUSCLES.map((m) => [m, new Set<Day>()])) as Record<Muscle, Set<Day>>;
  const minutes = { 1: 0, 2: 0, 3: 0, 4: 0 } as Record<Day, number>;
  const exercises = { 1: 0, 2: 0, 3: 0, 4: 0 } as Record<Day, number>;
  for (const s of sessions) {
    minutes[s.day] = s.estMinutes;
    exercises[s.day] = s.exercises.length;
    for (const e of s.exercises) {
      // Story 25 (PB-4.11): a main lift counts only its sets ordered at RIR 4 or closer (hard sets).
      const n = e.prescription.filter((p) => p.kind !== 'warmup' && (e.slot !== 'main' || isHardRir(p.rir))).length;
      if (n === 0) continue;
      let m: Muscle;
      let share = 1;
      if (e.slot === 'main') {
        m = MAIN_MUSCLE[DAY_LIFT[s.day]];
        share = MAIN_SHARE[DAY_LIFT[s.day]];
      } else {
        const f = slots?.[slotKey(s.day, e.slot, block)];
        m = f?.kind === 'moved' || f?.kind === 'added' ? f.muscle : muscleOf(e.exerciseId, rowMuscle(s.day, e.slot as BaseSlot, block));
      }
      sets[m] += n * share;
      daySets[m].add(s.day);
      if (m === 'upperChest') {
        sets.chest += n;
        daySets.chest.add(s.day);
      }
    }
  }
  const days = Object.fromEntries(MUSCLES.map((m) => [m, daySets[m].size])) as Record<Muscle, number>;
  return { sets, days, minutes, exercises };
}

const levelOf = (levels: FocusLevels, m: Muscle) => levels[m] ?? 'grow';

function toSlots(work: readonly WorkSlot[], block: Block): Record<string, FocusSlot> {
  const out: Record<string, FocusSlot> = {};
  for (const w of work) {
    if (!w.moved && w.sets === w.setsWas && w.muscle === w.was) continue;
    out[slotKey(w.day, w.slot, block)] = w.moved
      ? { muscle: w.muscle, kind: w.added ? 'added' : 'moved', sets: w.sets, was: w.was, setsWas: w.setsWas, pick: w.moved.pick, swaps: w.moved.swaps, more: w.moved.more, repMin: w.moved.repMin, repMax: w.moved.repMax }
      : { muscle: w.muscle, kind: 'sets', sets: w.sets, was: w.was, setsWas: w.setsWas };
  }
  return out;
}

/** Candidates for a moved slot: not used elsewhere that day, then not used elsewhere that week. */
function repick(m: Muscle, day: Day, work: readonly WorkSlot[], block: Block, ctx: PlanContext): WorkSlot['moved'] {
  const used = (d: Day | null) =>
    new Set(work.filter((w) => d === null || w.day === d).map((w) => (w.moved ? w.moved.pick : exerciseFor(w.day, w.slot, block, ctx.choices ?? {}))));
  const today = used(day);
  const week = used(null);
  const pool = FOCUS_POOL[m];
  const sorted = [...pool].sort((a, b) => Number(week.has(a[0])) - Number(week.has(b[0])));
  const fresh = sorted.filter((c) => !today.has(c[0]));
  const [first, ...rest] = fresh.length ? fresh : sorted;
  const ids = rest.map((c) => c[0]);
  const swaps: [ExerciseId, ExerciseId] = [ids[0] ?? pool[1]![0], ids[1] ?? pool[2]![0]];
  // More options: the rest of the pool, plus any library move for that muscle that needs no machine.
  const more = [...new Set([...ids.slice(2), ...pool.map((c) => c[0]).filter((id) => FREE.has(id))])].filter((id) => id !== first![0] && !swaps.includes(id));
  return { pick: first![0], swaps, more, repMin: first![1], repMax: first![2] };
}

/** Story 21: why a Grow more muscle stays short: no time left, or every day with time is at the per-session cap. */
export type ShortReason = 'time' | 'cap';

export interface BlockPlan {
  block: Block;
  slots: Record<string, FocusSlot>;
  before: WeekCount;
  after: WeekCount;
  /** Story 21: Grow more muscles (and Maintain floors) still short per calendar week, and why. */
  short: Partial<Record<Muscle, ShortReason>>;
  /** Story 21: rotations per calendar week (days a week ÷ 4); multiply counts by it for weekly numbers. */
  factor: number;
}

/** The menu changes for one block (planned against today's menu, whatever focus is stored). */
export const planBlock = (levels: FocusLevels, block: Block, ctx: PlanContext): BlockPlan => withSlots(null, () => planBlockInner(levels, block, ctx));

function planBlockInner(levels: FocusLevels, block: Block, ctx: PlanContext): BlockPlan {
  const base = withSlots(null, () => buildWeek(block, ctx));
  const before = countWeek(base, block, null);
  const mainSets = zero();
  for (const s of base) {
    const main = s.exercises.find((e) => e.slot === 'main');
    // Story 25 (PB-4.11): only main-lift sets ordered at RIR 4 or closer count as hard sets for their muscle.
    if (main) mainSets[MAIN_MUSCLE[DAY_LIFT[s.day]]] += main.prescription.filter((p) => p.kind !== 'warmup' && isHardRir(p.rir)).length * MAIN_SHARE[DAY_LIFT[s.day]];
  }
  const work: WorkSlot[] = [];
  for (const s of base) {
    for (const slot of SLOTS) {
      const e = s.exercises.find((x) => x.slot === slot);
      const n = e ? e.prescription.length : 0;
      const m = muscleOf(e?.exerciseId ?? '', rowMuscle(s.day, slot, block));
      work.push({ day: s.day, slot, muscle: m, was: m, sets: n, setsWas: n, extra: 0 });
    }
  }
  const budget = ctx.budgetMin ?? SESSION_BUDGET_MIN;
  const factor = weekFactor(ctx.daysPerWeek);
  if (MUSCLES.every((m) => levelOf(levels, m) === 'grow')) return { block, slots: {}, before, after: before, short: {}, factor };
  // Story 21: weekly targets, as sets per rotation of the four program days.
  const perRotation = (weekly: number) => Math.ceil(weekly / factor - 1e-9);
  const moreMin = perRotation(PB_FOCUS.growMore.min);
  const maintainMin = perRotation(PB_FOCUS.maintain.min);
  const moreMinDays = PB_FOCUS.growMore.minDays / factor;

  // 1. Maintain: one slot as far as the floor needs (raised up to it, Story 21), the rest freed.
  const freed: WorkSlot[] = [];
  for (const m of MUSCLES) {
    if (levelOf(levels, m) !== 'maintain') continue;
    const mine = work.filter((w) => w.muscle === m);
    const need = Math.max(0, maintainMin - mainSets[m]);
    mine.forEach((w, i) => {
      if (need === 0 || i > 0) freed.push(w);
      else w.sets = Math.min(PB_FOCUS.maxSlotSets, Math.max(PB_FOCUS.minSlotSets, need));
    });
  }
  // 2. Upper chest on Grow more: the chest slot becomes incline work.
  if (levelOf(levels, 'upperChest') === 'more') {
    for (const w of work) {
      if (w.muscle !== 'chest' || freed.includes(w)) continue;
      w.muscle = 'upperChest';
      w.moved = repick('upperChest', w.day, work, block, ctx);
    }
  }
  // Running count from the slot plan (main sets + slot sets).
  const count = (): Record<Muscle, number> => {
    const c = { ...mainSets };
    for (const w of work) {
      if (freed.includes(w)) continue;
      c[w.muscle] += w.sets;
      if (w.muscle === 'upperChest') c.chest += w.sets;
    }
    return c;
  };
  const daysOf = (m: Muscle): Set<Day> => {
    const d = new Set<Day>(work.filter((w) => !freed.includes(w) && (w.muscle === m || (m === 'chest' && w.muscle === 'upperChest'))).map((w) => w.day));
    for (const day of DAYS) if (MAIN_MUSCLE[DAY_LIFT[day]] === m) d.add(day);
    return d;
  };
  const more = MUSCLES.filter((m) => levelOf(levels, m) === 'more');
  const maintain = MUSCLES.filter((m) => levelOf(levels, m) === 'maintain');
  const shortOf = (c: Record<Muscle, number>, m: Muscle): number =>
    levelOf(levels, m) === 'more' ? Math.max(0, moreMin - c[m]) + (daysOf(m).size < moreMinDays ? 1 : 0) : levelOf(levels, m) === 'maintain' ? Math.max(0, maintainMin - c[m]) : 0;
  // 3. Freed slots → Grow more first, then Grow.
  const pool = [...freed];
  while (pool.length) {
    const c = count();
    const short = more.filter((m) => c[m] < moreMin).sort((a, b) => moreMin - c[b] - (moreMin - c[a]) || more.indexOf(a) - more.indexOf(b));
    const target = short[0] ?? MUSCLES.filter((m) => levelOf(levels, m) === 'grow').sort((a, b) => c[a] - c[b] || daysOf(a).size - daysOf(b).size)[0];
    if (!target) break;
    const have = daysOf(target);
    const i = Math.max(0, pool.findIndex((w) => !have.has(w.day)));
    const w = pool.splice(i, 1)[0]!;
    freed.splice(freed.indexOf(w), 1);
    w.muscle = target;
    w.moved = repick(target, w.day, work.filter((x) => x !== w), block, ctx);
    w.sets = levelOf(levels, target) === 'more' ? PB_FOCUS.slotSets : Math.max(PB_FOCUS.minSlotSets, w.setsWas);
  }
  // Slots nobody needed stay as they were.
  for (const w of freed) {
    w.muscle = w.was;
    w.sets = w.setsWas;
  }
  freed.length = 0;

  // 4. Story 21: fill the days up to his minutes, only toward targets (never padding). A short muscle
  //    first gets a set on one of its slots (≤ 5 a slot); past that, another exercise on a day with time
  //    (a new day first, for frequency). Never more than 10 hard sets for one muscle in one session.
  const minutes = (): Record<Day, number> => {
    const built = withSlots(toSlots(work, block), () => buildWeek(block, ctx, true));
    return Object.fromEntries(built.map((s) => [s.day, s.estMinutes])) as Record<Day, number>;
  };
  const perDay = (m: Muscle, d: Day) =>
    work.filter((w) => w.day === d && (w.muscle === m || (m === 'chest' && w.muscle === 'upperChest'))).reduce((s, w) => s + w.sets, 0) + (MAIN_MUSCLE[DAY_LIFT[d]] === m ? mainSets[m] : 0);
  let mins = minutes();
  const stuck = new Set<Muscle>();
  for (let round = 0; round < 80; round++) {
    const c = count();
    const needy = [...more, ...maintain].filter((m) => !stuck.has(m) && shortOf(c, m) > 0).sort((a, b) => {
      const pa = levelOf(levels, a) === 'more' ? 0 : 1;
      const pb = levelOf(levels, b) === 'more' ? 0 : 1;
      return pa - pb || shortOf(c, b) - shortOf(c, a);
    });
    const m = needy[0];
    if (!m) break;
    const needDays = levelOf(levels, m) === 'more' && daysOf(m).size < moreMinDays;
    // (a) one more set on an existing slot (not when the muscle needs another day).
    const slot = needDays
      ? undefined
      : work
          .filter((x) => x.muscle === m && x.sets < PB_FOCUS.maxSlotSets && perDay(m, x.day) < PB_FOCUS.maxPerSession && mins[x.day] < budget)
          .sort((a, b) => a.sets - b.sets || mins[a.day] - mins[b.day])[0];
    if (slot) {
      slot.sets += 1;
      slot.extra += 1;
      mins = minutes();
      if (mins[slot.day] <= budget) continue;
      slot.sets -= 1;
      slot.extra -= 1;
      mins = minutes();
    }
    // (b) another exercise for it on a day with time.
    const have = daysOf(m);
    const days = DAYS.filter((d) => perDay(m, d) + PB_FOCUS.minSlotSets <= PB_FOCUS.maxPerSession && mins[d] < budget && work.filter((x) => x.day === d && x.added).length < EXTRA_SLOTS.length).sort(
      (a, b) => Number(have.has(a)) - Number(have.has(b)) || mins[a] - mins[b],
    );
    let placed = false;
    for (const d of days) {
      const name = EXTRA_SLOTS[work.filter((x) => x.day === d && x.added).length]!;
      const want = Math.min(PB_FOCUS.slotSets, Math.max(PB_FOCUS.minSlotSets, shortOf(count(), m)), PB_FOCUS.maxPerSession - perDay(m, d));
      const w: WorkSlot = { day: d, slot: name, added: true, muscle: m, was: m, sets: want, setsWas: 0, extra: 0 };
      w.moved = repick(m, d, work, block, ctx);
      work.push(w);
      mins = minutes();
      while (mins[d] > budget && w.sets > PB_FOCUS.minSlotSets) {
        w.sets -= 1;
        mins = minutes();
      }
      if (mins[d] <= budget) {
        placed = true;
        break;
      }
      work.splice(work.indexOf(w), 1);
      mins = minutes();
    }
    if (!placed) stuck.add(m);
  }
  // A day over budget gives back added sets first, then its extra exercises.
  for (const day of DAYS) {
    while (mins[day] > budget) {
      const w = work.filter((x) => x.day === day && (x.extra > 0 || (x.moved && !x.added && x.sets > PB_FOCUS.minSlotSets + 1))).sort((a, b) => b.extra - a.extra || b.sets - a.sets)[0];
      if (w) {
        w.sets -= 1;
        if (w.extra > 0) w.extra -= 1;
      } else {
        const x = [...work].reverse().find((y) => y.day === day && y.added);
        if (!x) break;
        work.splice(work.indexOf(x), 1);
      }
      mins = minutes();
    }
  }
  // Why the short ones are short.
  const final = count();
  const short: Partial<Record<Muscle, ShortReason>> = {};
  for (const m of [...more, ...maintain]) {
    if (shortOf(final, m) <= 0) continue;
    const roomy = DAYS.filter((d) => budget - mins[d] >= 4);
    short[m] = roomy.length > 0 && roomy.every((d) => perDay(m, d) + PB_FOCUS.minSlotSets > PB_FOCUS.maxPerSession) ? 'cap' : 'time';
  }
  const slots = toSlots(work, block);
  const after = countWeek(withSlots(slots, () => buildWeek(block, ctx)), block, slots);
  return { block, slots, before, after, short, factor };
}

export interface FocusPlan {
  levels: FocusLevels;
  slots: Record<string, FocusSlot>;
  blocks: BlockPlan[];
}

/** Every block's menu changes (the setting stores them all; the session builder reads its block's). */
export function planFocus(levels: FocusLevels, ctx: PlanContext): FocusPlan {
  const blocks = BLOCKS.map((b) => planBlock(levels, b, ctx));
  return { levels, slots: Object.assign({}, ...blocks.map((b) => b.slots)) as Record<string, FocusSlot>, blocks };
}

export type RangeStatus = 'ok' | 'short' | 'over' | null;

/** Where a muscle's weekly sets sit against its level's range (Grow has no range: today's dose). Weekly numbers (× the week factor). */
export function rangeStatus(level: 'more' | 'grow' | 'maintain', sets: number, days: number): RangeStatus {
  if (level === 'grow') return null;
  const r = level === 'more' ? PB_FOCUS.growMore : PB_FOCUS.maintain;
  if (sets < r.min || (level === 'more' && days < PB_FOCUS.growMore.minDays)) return 'short';
  if (sets > r.max) return 'over';
  return 'ok';
}

/** The first program week a confirmed focus applies to: the first week with nothing logged yet (PB-4.9, owner: mid-cycle from the next week). */
export function focusStart(sessions: readonly { cycle: number; week: Week; status: string }[], cycle: number): { cycle: number; week: Week } {
  if (cycle < 1) return { cycle: 1, week: 1 };
  const started = sessions.filter((s) => s.cycle === cycle && s.status !== 'skipped').map((s) => s.week);
  const last = started.length ? Math.max(...started) : 0;
  if (last === 0) return { cycle, week: 1 };
  if (last >= 4) return { cycle: cycle + 1, week: 1 };
  return { cycle, week: (last + 1) as Week };
}

/** The stored setting for a confirmed plan. */
export const settingFor = (plan: FocusPlan, from: { cycle: number; week: Week }, now: number): FocusSetting => ({ levels: { ...plan.levels }, from, slots: plan.slots, setAt: now, planner: FOCUS_PLANNER });

/** Menu rows the focus changed, for Settings › Exercise menu and the reports: "D2-A2" → what it trains now. */
export function changedRows(slots: Record<string, FocusSlot>, block: Block): { day: Day; slot: Slot; f: FocusSlot }[] {
  const out: { day: Day; slot: Slot; f: FocusSlot }[] = [];
  for (const day of DAYS) for (const slot of [...SLOTS, ...EXTRA_SLOTS]) {
    const f = slots[slotKey(day, slot, block)];
    if (f) out.push({ day, slot, f });
  }
  return out;
}

/* ---------------- Story 21: what would close the gap ---------------- */

/** Weekly sets still missing (Grow more to 14, Maintain to 4) in a block plan, per calendar week. */
export function weeklyShortfall(levels: FocusLevels, b: BlockPlan): number {
  let n = 0;
  for (const m of MUSCLES) {
    const lv = levelOf(levels, m);
    const wk = b.after.sets[m] * b.factor;
    if (lv === 'more') n += Math.max(0, PB_FOCUS.growMore.min - wk) + (b.after.days[m] * b.factor < PB_FOCUS.growMore.minDays ? 1 : 0);
    if (lv === 'maintain') n += Math.max(0, PB_FOCUS.maintain.min - wk);
  }
  return Math.round(n * 10) / 10;
}

export type Suggestion =
  | { kind: 'minutes'; to: number; plan: BlockPlan; left: number }
  | { kind: 'days'; to: number; plan: BlockPlan; left: number }
  | { kind: 'maintain'; muscle: Muscle; plan: BlockPlan; left: number };

/** Limits of "Your time" the suggestions stay inside (AVAILABILITY_RULES: 3–5 days, 30–90 min). */
export const SUGGEST_LIMITS = { maxDays: 5, maxMinutes: 90, minuteStep: 10 } as const;

/**
 * Story 21 (PB-4.9): when a Grow more muscle is short, the changes that would close the gap, each from a
 * re-run of the planner on the changed draft (real numbers, nothing guessed): 10 more lifting minutes, one
 * more day a week, or a Grow muscle on Maintain. Only changes that help, best first, at most `max`.
 */
export function suggestFor(levels: FocusLevels, ctx: PlanContext, block: Block, current: BlockPlan, max = 3): Suggestion[] {
  const before = weeklyShortfall(levels, current);
  if (before <= 0) return [];
  const out: Suggestion[] = [];
  const budget = ctx.budgetMin ?? SESSION_BUDGET_MIN;
  const days = ctx.daysPerWeek ?? 4;
  if (budget + SUGGEST_LIMITS.minuteStep <= SUGGEST_LIMITS.maxMinutes) {
    const to = budget + SUGGEST_LIMITS.minuteStep;
    const plan = planBlock(levels, block, { ...ctx, budgetMin: to });
    out.push({ kind: 'minutes', to, plan, left: weeklyShortfall(levels, plan) });
  }
  if (days + 1 <= SUGGEST_LIMITS.maxDays) {
    const plan = planBlock(levels, block, { ...ctx, daysPerWeek: days + 1 });
    out.push({ kind: 'days', to: days + 1, plan, left: weeklyShortfall(levels, plan) });
  }
  for (const m of MUSCLES) {
    if (levelOf(levels, m) !== 'grow') continue;
    const next = { ...levels, [m]: 'maintain' as const };
    const plan = planBlock(next, block, ctx);
    out.push({ kind: 'maintain', muscle: m, plan, left: weeklyShortfall(next, plan) });
  }
  return out
    .filter((x) => x.left < before)
    .sort((a, b) => a.left - b.left || (a.kind === 'maintain' ? 1 : 0) - (b.kind === 'maintain' ? 1 : 0))
    .slice(0, max);
}

/* ---------------- Story 24 (PB-4.10): hard sets he actually did ---------------- */

export interface HardCount {
  hard: number;
  done: number;
}

/**
 * Work sets done per muscle in the 7 days up to `today`, and how many of them were hard (within
 * `PB_HARD.dropReps` of the exercise's first work set, and Story 25: at RIR 4 or closer, logged or estimated). Main lifts count for their muscle; accessories for
 * the muscle their slot trains under the stored focus.
 */
export function hardWeek(sessions: readonly WorkoutSession[], today: string): Partial<Record<Muscle, HardCount>> {
  const from = addDays(today, -6);
  const out: Partial<Record<Muscle, HardCount>> = {};
  for (const s of sessions) {
    if (s.status !== 'done' || s.date < from || s.date > today) continue;
    for (const e of s.exercises) {
      const reps = hardReps(e);
      if (!reps.length) continue;
      let m: Muscle | null;
      let share = 1;
      if (e.slot === 'main') {
        m = MAIN_MUSCLE[DAY_LIFT[s.day]];
        share = MAIN_SHARE[DAY_LIFT[s.day]];
      } else {
        const f = focusSlotFor(s.day, e.slot, s.block, { cycle: s.cycle, week: s.week });
        m = f && f.kind !== 'sets' ? f.muscle : isBase(e.slot) ? muscleOf(e.exerciseId, rowMuscle(s.day, e.slot, s.block)) : null;
      }
      if (!m) continue;
      const c = (out[m] ??= { hard: 0, done: 0 });
      // D-066: the press counts half for shoulders here too, so what he did reads on the plan's scale.
      c.hard += hardSets(e) * share;
      c.done += reps.length * share;
    }
  }
  return out;
}

const isBase = (s: string): s is BaseSlot => s === 'A1' || s === 'A2' || s === 'B';

/**
 * Story 32 (PB-5.8): the muscle a planned accessory trains today (the same rule `hardWeek` uses): a slot the
 * focus moved or added trains its own muscle, a base slot its row's (incline work is upper chest, and so on).
 */
export function plannedMuscle(day: Day, slot: string, exerciseId: string, block: Block, at?: { cycle: number; week: Week }): Muscle | null {
  const f = focusSlotFor(day, slot, block, at);
  if (f && f.kind !== 'sets') return f.muscle;
  return isBase(slot) ? muscleOf(exerciseId, rowMuscle(day, slot, block)) : null;
}
