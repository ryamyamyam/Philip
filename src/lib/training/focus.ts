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
import type { ExerciseId, Slot } from './exercises';
import { exerciseFor, slotKey, FREE } from './exercises';
import { focusSetting, MUSCLES, setFocus, type FocusLevels, type FocusSetting, type FocusSlot, type Muscle } from './focusSlots';
import { DAY_LIFT, type Block, type Day, type LiftId, type Phase, type Week } from './program';
import { buildSession, SESSION_BUDGET_MIN, type PlannedSession } from './session';
import { PB_FOCUS } from '../playbook/rules';

export const BLOCKS: readonly Block[] = ['A', 'B', 'C', 'D'];
const DAYS: readonly Day[] = [1, 2, 3, 4];
const SLOTS: readonly Slot[] = ['A1', 'A2', 'B'];
const CYCLE_OF: Record<Block, number> = { A: 1, B: 2, C: 3, D: 4 };

/** Main-lift work sets count toward these muscles. */
export const MAIN_MUSCLE: Record<LiftId, Muscle> = { squat: 'quads', bench: 'chest', rdl: 'hamsGlutes', ohp: 'shoulders' };

/** What each menu row trains (by block where a block trains something else). */
export function rowMuscle(day: Day, slot: Slot, block: Block): Muscle {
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
    case '4-A1':
      return 'back';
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

const INCLINE = new Set<string>(['incline-db-press', 'incline-bb-press', 'incline-machine-press']);
const FLAT_CHEST = new Set<string>(['db-bench-press', 'machine-chest-press', 'weighted-push-up', 'dips', 'close-grip-bench', 'db-fly', 'pec-deck']);

/** The muscle an exercise in a row trains (incline work is upper chest; flat pressing in an incline row is chest). */
export function muscleOf(id: string, row: Muscle): Muscle {
  if ((row === 'chest' || row === 'upperChest') && INCLINE.has(id)) return 'upperChest';
  if (row === 'upperChest' && FLAT_CHEST.has(id)) return 'chest';
  return row;
}

/** Re-pick candidates per muscle from the existing library, with rep ranges (PB-4.9; cable fly = low-to-high). */
export const FOCUS_POOL: Record<Muscle, readonly (readonly [ExerciseId, number, number])[]> = {
  upperChest: [['incline-db-press', 8, 12], ['cable-fly', 12, 15], ['incline-machine-press', 8, 12], ['incline-bb-press', 6, 10]],
  chest: [['machine-chest-press', 10, 12], ['db-fly', 10, 15], ['pec-deck', 12, 15], ['db-bench-press', 8, 12]],
  back: [['seated-cable-row', 10, 12], ['lat-pulldown', 10, 12], ['cs-db-row', 8, 12], ['neutral-pulldown', 10, 12]],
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
}

interface WorkSlot {
  day: Day;
  slot: Slot;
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

function buildWeek(block: Block, ctx: PlanContext): PlannedSession[] {
  return DAYS.map((day) =>
    buildSession({ cycle: CYCLE_OF[block], week: 1 as Week, day, phase: ctx.phase, tms: TMS, ...(ctx.choices ? { choices: ctx.choices } : {}), budgetMin: ctx.budgetMin ?? SESSION_BUDGET_MIN }),
  );
}

export interface WeekCount {
  /** Direct work sets a week per muscle (upper chest also counts as chest). */
  sets: Record<Muscle, number>;
  /** Training days a week the muscle gets work. */
  days: Record<Muscle, number>;
  /** Estimated lifting minutes per program day. */
  minutes: Record<Day, number>;
}

const zero = (): Record<Muscle, number> => Object.fromEntries(MUSCLES.map((m) => [m, 0])) as Record<Muscle, number>;

/** Counts a built week (one non-deload week of `block`). */
export function countWeek(sessions: readonly PlannedSession[], block: Block, slots: Record<string, FocusSlot> | null): WeekCount {
  const sets = zero();
  const daySets: Record<Muscle, Set<Day>> = Object.fromEntries(MUSCLES.map((m) => [m, new Set<Day>()])) as Record<Muscle, Set<Day>>;
  const minutes = { 1: 0, 2: 0, 3: 0, 4: 0 } as Record<Day, number>;
  for (const s of sessions) {
    minutes[s.day] = s.estMinutes;
    for (const e of s.exercises) {
      const n = e.prescription.filter((p) => p.kind !== 'warmup').length;
      if (n === 0) continue;
      let m: Muscle;
      if (e.slot === 'main') m = MAIN_MUSCLE[DAY_LIFT[s.day]];
      else {
        const f = slots?.[slotKey(s.day, e.slot, block)];
        m = f?.kind === 'moved' ? f.muscle : muscleOf(e.exerciseId, rowMuscle(s.day, e.slot, block));
      }
      sets[m] += n;
      daySets[m].add(s.day);
      if (m === 'upperChest') {
        sets.chest += n;
        daySets.chest.add(s.day);
      }
    }
  }
  const days = Object.fromEntries(MUSCLES.map((m) => [m, daySets[m].size])) as Record<Muscle, number>;
  return { sets, days, minutes };
}

const levelOf = (levels: FocusLevels, m: Muscle) => levels[m] ?? 'grow';

function toSlots(work: readonly WorkSlot[], block: Block): Record<string, FocusSlot> {
  const out: Record<string, FocusSlot> = {};
  for (const w of work) {
    if (!w.moved && w.sets === w.setsWas && w.muscle === w.was) continue;
    out[slotKey(w.day, w.slot, block)] = w.moved
      ? { muscle: w.muscle, kind: 'moved', sets: w.sets, was: w.was, setsWas: w.setsWas, pick: w.moved.pick, swaps: w.moved.swaps, more: w.moved.more, repMin: w.moved.repMin, repMax: w.moved.repMax }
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

export interface BlockPlan {
  block: Block;
  slots: Record<string, FocusSlot>;
  before: WeekCount;
  after: WeekCount;
}

/** The menu changes for one block (planned against today's menu, whatever focus is stored). */
export const planBlock = (levels: FocusLevels, block: Block, ctx: PlanContext): BlockPlan => withSlots(null, () => planBlockInner(levels, block, ctx));

function planBlockInner(levels: FocusLevels, block: Block, ctx: PlanContext): BlockPlan {
  const base = withSlots(null, () => buildWeek(block, ctx));
  const before = countWeek(base, block, null);
  const mainSets = zero();
  for (const s of base) {
    const main = s.exercises.find((e) => e.slot === 'main');
    if (main) mainSets[MAIN_MUSCLE[DAY_LIFT[s.day]]] += main.prescription.filter((p) => p.kind !== 'warmup').length;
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
  if (MUSCLES.every((m) => levelOf(levels, m) === 'grow')) return { block, slots: {}, before, after: before };

  // 1. Maintain.
  const freed: WorkSlot[] = [];
  for (const m of MUSCLES) {
    if (levelOf(levels, m) !== 'maintain') continue;
    const mine = work.filter((w) => w.muscle === m);
    const need = Math.max(0, PB_FOCUS.maintain.min - mainSets[m]);
    mine.forEach((w, i) => {
      if (need === 0 || i > 0) freed.push(w);
      else w.sets = Math.min(w.sets, Math.max(PB_FOCUS.minSlotSets, need));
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
  // 3. Freed slots → Grow more first, then Grow.
  const pool = [...freed];
  while (pool.length) {
    const c = count();
    const short = more.filter((m) => c[m] < PB_FOCUS.growMore.min).sort((a, b) => PB_FOCUS.growMore.min - c[b] - (PB_FOCUS.growMore.min - c[a]) || more.indexOf(a) - more.indexOf(b));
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
  // 4. Extra sets for Grow more muscles still under the range, inside the budget.
  const minutes = (): Record<Day, number> => {
    const built = withSlots(toSlots(work, block), () => buildWeek(block, ctx));
    return Object.fromEntries(built.map((s) => [s.day, s.estMinutes])) as Record<Day, number>;
  };
  let mins = minutes();
  for (let round = 0; round < 12; round++) {
    const c = count();
    const short = more.filter((m) => c[m] < PB_FOCUS.growMore.min);
    if (!short.length) break;
    let added = false;
    for (const m of short) {
      const perDay = (d: Day) => work.filter((w) => w.day === d && (w.muscle === m || (m === 'chest' && w.muscle === 'upperChest'))).reduce((s, w) => s + w.sets, 0) + (MAIN_MUSCLE[DAY_LIFT[d]] === m ? mainSets[m] : 0);
      const w = work
        .filter((x) => x.muscle === m && x.sets < PB_FOCUS.maxSlotSets && perDay(x.day) < PB_FOCUS.maxPerSession && mins[x.day] < budget)
        .sort((a, b) => a.sets - b.sets)[0];
      if (!w) continue;
      w.sets += 1;
      w.extra += 1;
      mins = minutes();
      if (mins[w.day] > budget) {
        w.sets -= 1;
        w.extra -= 1;
        mins = minutes();
        continue;
      }
      added = true;
    }
    if (!added) break;
  }
  // A day over budget gives back added sets first.
  for (const day of DAYS) {
    while (mins[day] > budget) {
      const w = work.filter((x) => x.day === day && (x.extra > 0 || (x.moved && x.sets > PB_FOCUS.minSlotSets + 1))).sort((a, b) => b.extra - a.extra || b.sets - a.sets)[0];
      if (!w) break;
      w.sets -= 1;
      if (w.extra > 0) w.extra -= 1;
      mins = minutes();
    }
  }
  const slots = toSlots(work, block);
  const after = countWeek(withSlots(slots, () => buildWeek(block, ctx)), block, slots);
  return { block, slots, before, after };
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

/** Where a muscle's weekly sets sit against its level's range (Grow has no range: today's dose). */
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
export const settingFor = (plan: FocusPlan, from: { cycle: number; week: Week }, now: number): FocusSetting => ({ levels: { ...plan.levels }, from, slots: plan.slots, setAt: now });

/** Menu rows the focus changed, for Settings › Exercise menu and the reports: "D2-A2" → what it trains now. */
export function changedRows(slots: Record<string, FocusSlot>, block: Block): { day: Day; slot: Slot; f: FocusSlot }[] {
  const out: { day: Day; slot: Slot; f: FocusSlot }[] = [];
  for (const day of DAYS) for (const slot of SLOTS) {
    const f = slots[slotKey(day, slot, block)];
    if (f) out.push({ day, slot, f });
  }
  return out;
}
