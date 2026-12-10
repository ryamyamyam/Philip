/**
 * Builds one day's session — Philip's orders — and keeps it inside the lifting budget (60 minutes since Story 12; cardio and stretching are never counted) (Story 5 §4.6, T-012).
 * Pure. The result is frozen onto the stored session; later rule changes never rewrite it.
 */
import { exerciseFor, exerciseInfo, isExtraSlot, MAIN_EXERCISE, menuSlot, type ExerciseId, type Slot } from './exercises';
import { extraSlotsFor, focusSlotFor } from './focusSlots';
import { startingKg, startRule } from './startLoad';
import type { LoadReason } from '../playbook/loads';
import { PB_BODYWEIGHT, PB_FOCUS, PB_HARD } from '../playbook/rules';
import { pairIndexes, restFor } from './movers';
import { DEFAULT_BAR_SETUP, incrementKg, loadFor, roundToStep, type BarSetup, type PlateUnit } from './plates';
import {
  accessoryRules,
  blockForCycle,
  DAY_LIFT,
  DELOAD_WEEK,
  nextAccessoryKg,
  nextBodyweight,
  type BodyweightNext,
  nextTargetReps,
  tmIncrement,
  warmupSets,
  workSets,
  type Block,
  type Day,
  type EffortMode,
  type LiftId,
  type LoggedAccessorySet,
  type MainKind,
  type Phase,
  type Week,
} from './program';

export type SessionSlot = 'main' | Slot;

export interface Prescribed {
  order: number;
  kind: MainKind | 'accessory';
  /** Load in kg (what's on the bar for barbell lifts; added load for bodyweight moves). null = Philip has no number yet. */
  kg: number | null;
  /** Share of the TM, for main-lift sets. */
  pct: number | null;
  repMin: number;
  repMax: number;
  /** Reps, or seconds for timed holds. */
  timed: boolean;
  perSide: boolean;
  rir: number;
  restSec: number;
  /** Philip's single rep (or seconds) target inside repMin–repMax (Story 6 §6). Older sessions: absent. */
  targetReps?: number;
  /** The load is Philip's first-time estimate (no log for this exercise yet). */
  estimate?: boolean;
  /** The load is machine assistance (counterweight), not added weight. */
  assist?: boolean;
  /** Story 16 (PB-8.4): the plausibility check replaced Philip's number; what it was and why. */
  corrected?: { fromKg: number; reason: LoadReason };
  /** Story 17 (PB-4.8): a bodyweight move's progression step (kg = added load; null = body weight only). */
  bw?: BodyweightNext['change'];
  /** Story 24 (PB-4.10): reps fell off last time; `rest` = 30 s more rest, `set` = one set fewer (two in a row). */
  dropOff?: 'rest' | 'set';
  /** Story 25 (PB-4.13): the rated last set of a Block B or D main lift. */
  rated?: true;
}

export interface PlannedExercise {
  slot: SessionSlot;
  exerciseId: ExerciseId;
  prescription: Prescribed[];
}

/** Story 21: `dropExtra` = an extra Focus slot left out because the day ran over its minutes. */
export type Trim = 'dropBulkRound' | 'dropExtra' | 'restFloor' | 'slotBTwoSets';

export interface PlannedSession {
  cycle: number;
  block: Block;
  week: Week;
  day: Day;
  lift: LiftId;
  phase: Phase;
  exercises: PlannedExercise[];
  estMinutes: number;
  /** Trims applied to fit the lifting-time budget, in order. */
  trims: Trim[];
  /** Story 19 (PB-9.1): a re-entry session after time away (lighter loads, fewer sets). */
  reentry?: boolean;
}

export interface SessionInput {
  cycle: number;
  week: Week;
  day: Day;
  /** Phase snapshotted when the cycle started. */
  phase: Phase;
  /** Current TMs (kg). */
  tms: Readonly<Record<LiftId, number>>;
  /** Owner's sticky swaps by slot key. */
  choices?: Readonly<Record<string, ExerciseId>>;
  /** Last logged sets for an accessory (any earlier session), or null. */
  lastSets?: (id: ExerciseId) => readonly LoggedAccessorySet[] | null;
  bar?: BarSetup;
  /** The unit the owner loads dumbbells and stacks in (drives accessory rounding and increments). */
  weightUnit?: PlateUnit;
  /** Extra rest (s) on every work set, accepted in a review (owner feedback, Nov 5). */
  restBonusSec?: number;
  /** Body weight (kg) for bodyweight-anchored starting estimates (Story 6 §6). */
  bodyWeightKg?: number | null;
  /** Story 7: a next-time order from Philip's report for this exercise (weight, reps, sets), or null. */
  override?: (id: ExerciseId) => { kg: number | null; reps: number | null; sets: number | null } | null;
  /** Story 12: the owner's lifting minutes for this session ("Your time"). Default: SESSION_BUDGET_MIN. */
  budgetMin?: number;
  /**
   * Story 16 (PB-8.4): the plausibility check every accessory load passes before it's shown
   * (`lib/playbook/loadContext.ts#sessionLoadCheck`). Injected so the eager Home card doesn't load it.
   */
  loadCheck?: (id: ExerciseId, kg: number, reps: number, rir: number) => { kg: number; reason: LoadReason } | null;
  /** Story 24 (PB-4.10): this exercise's drop-offs in a row in its latest logs (0 = none). */
  dropOffs?: (id: ExerciseId) => number;
  /**
   * Story 25 (PB-4.11): the main-lift table this cycle uses (`CycleRecord.effort`; a cycle started before
   * Story 25 has none and passes 'legacy'). Default 'full' (forward-looking plans and tests).
   */
  effort?: EffortMode;
}

/** How the phase changes accessory volume (outside the deload). Read by "Why this plan" (Story 14). */
export const PHASE_ACCESSORY = { cutSlotBSets: 2, bulkExtraSets: 1 } as const;

/** Lifting minutes per session (owner, 2026-11-13: 60; was 45). Excludes the cardio finisher and stretching. */
export const SESSION_BUDGET_MIN = 60;

/* ---------------- Time model ---------------- */

export const TIME = {
  setupSec: 120,
  transitionSec: 60,
  switchSec: 15,
  mainShortSec: 45,
  mainLongSec: 60,
  accShortSec: 40,
  accLongSec: 50,
} as const;

function workSec(p: Prescribed): number {
  let sec: number;
  if (p.timed) sec = p.repMax;
  else if (p.kind === 'accessory') sec = p.repMax > 10 ? TIME.accLongSec : TIME.accShortSec;
  else sec = p.repMax > 5 ? TIME.mainLongSec : TIME.mainShortSec;
  return p.perSide ? sec * 2 : sec;
}

/**
 * Estimated seconds for a session: setup, transitions, every set's work and rest. Story 24 (PB-5.7):
 * neighbouring accessories that can pair (in slot order) run as a superset, one rest per round.
 */
export function estimateSeconds(exercises: readonly PlannedExercise[]): number {
  let total = TIME.setupSec;
  const main = exercises.find((e) => e.slot === 'main');
  for (const p of main?.prescription ?? []) total += workSec(p) + p.restSec;
  if (main) total += TIME.transitionSec;
  // Slot order, whatever order he runs the day in (the estimate reads slots, not his order).
  const rank = (x: SessionSlot) => ['A1', 'A2', 'B'].indexOf(x) + 1 || 9 + Number(x.slice(1));
  const acc = exercises.filter((e) => e.slot !== 'main' && e.prescription.length).sort((a, b) => rank(a.slot) - rank(b.slot));
  const pairs = pairIndexes(acc.map((e) => e.exerciseId));
  acc.forEach((e, i) => {
    const j = pairs[i]!;
    if (j >= 0 && j < i) return;
    total += TIME.transitionSec;
    const s1 = e.prescription;
    const s2 = j >= 0 ? acc[j]!.prescription : [];
    for (let k = 0; k < Math.max(s1.length, s2.length); k++) {
      const x = s1[k];
      const y = s2[k];
      if (x && y) total += workSec(x) + workSec(y) + TIME.switchSec + Math.max(x.restSec, y.restSec);
      else if (x) total += workSec(x) + x.restSec;
      else if (y) total += workSec(y) + y.restSec;
    }
  });
  return total;
}

export const estimateMinutes = (exercises: readonly PlannedExercise[]): number =>
  Math.ceil(estimateSeconds(exercises) / 60);

/* ---------------- Builder ---------------- */

const MAIN_REST_FLOOR = 150;
const ACC_REST_FLOOR = 60;

function mainExercise(input: SessionInput, block: Block, lift: LiftId, bar: BarSetup): PlannedExercise {
  const tm = input.tms[lift];
  const sets = [...warmupSets(block, input.week), ...workSets(block, input.week, lift, input.effort ?? 'full')];
  const id = block === 'D' && input.week !== DELOAD_WEEK ? MAIN_EXERCISE[lift].control : MAIN_EXERCISE[lift].normal;
  return {
    slot: 'main',
    exerciseId: id,
    prescription: sets.map((s, i) => ({
      order: i,
      kind: s.kind,
      kg: loadFor(tm * s.pct, bar).totalKg,
      pct: s.pct,
      repMin: s.reps,
      repMax: s.reps,
      timed: false,
      perSide: false,
      rir: s.rir,
      restSec: s.restSec,
      ...(s.rated ? { rated: true as const } : {}),
    })),
  };
}

function accessory(input: SessionInput, block: Block, slot: Slot, unit: PlateUnit): PlannedExercise {
  const at = { cycle: input.cycle, week: input.week };
  const id = exerciseFor(input.day, slot, block, input.choices, at);
  const m = menuSlot(input.day, slot, block, at);
  const info = exerciseInfo(id);
  const rules = accessoryRules(block, input.week);
  let sets = rules.sets;
  // Story 20 (PB-4.9): the focus sets this slot's work sets outright (phase already counted when it was planned).
  const focus = input.week !== DELOAD_WEEK ? focusSlotFor(input.day, slot, block, at) : null;
  if (focus) sets = focus.sets;
  else if (input.week !== DELOAD_WEEK) {
    if (input.phase === 'lose' && slot === 'B') sets = PHASE_ACCESSORY.cutSlotBSets;
    if (input.phase === 'gain' && slot !== 'B') sets += PHASE_ACCESSORY.bulkExtraSets;
  }
  const last = input.lastSets?.(id) ?? null;
  // Story 24 (PB-5.6): rest by exercise type; (PB-4.10) a drop-off last time adds rest, two in a row cut a set.
  const deload = input.week === DELOAD_WEEK;
  const drops = deload || info.timed ? 0 : Math.min(PB_HARD.setCutAfter, input.dropOffs?.(id) ?? 0);
  const dropOff: Prescribed['dropOff'] = drops >= PB_HARD.setCutAfter ? 'set' : drops > 0 ? 'rest' : undefined;
  const restSec = deload ? rules.restSec : restFor(id) + (dropOff ? PB_HARD.restAddSec : 0);
  const cut = (n: number) => (dropOff === 'set' ? Math.max(PB_FOCUS.minSlotSets, n - 1) : n);
  // Story 17 (OBS-0E95EF, PB-4.8): bodyweight moves progress by reps, then sets, then (his yes) added load.
  if (info.bodyweight) {
    const bw = nextBodyweight(last, sets, m.repMin, m.repMax, input.bodyWeightKg ?? null, PB_BODYWEIGHT);
    // Story 22 (OBS-70CF9A): a no-load move never carries added load, and at the top of the range Philip
    // slows the reps down instead of offering weight.
    if (info.noLoad && bw.change === 'offerLoad') bw.change = 'top';
    let added: number | null = bw.addedKg > 0 && !info.noLoad ? bw.addedKg : null;
    let reps = bw.targetReps;
    let n = input.week === DELOAD_WEEK ? rules.sets : cut(bw.sets);
    const o = input.override?.(id) ?? null;
    if (o) {
      if (o.kg !== null && !info.noLoad) added = o.kg > 0 ? o.kg : null;
      if (o.reps !== null) reps = o.reps;
      if (o.sets !== null) n = o.sets;
    }
    return {
      slot,
      exerciseId: id,
      prescription: Array.from({ length: n }, (_, i) => ({
        order: i,
        kind: 'accessory' as const,
        kg: added,
        pct: null,
        repMin: m.repMin,
        repMax: m.repMax,
        timed: false,
        perSide: !!info.perSide,
        rir: rules.rir,
        restSec,
        targetReps: reps,
        bw: o && (o.kg !== null || o.reps !== null || o.sets !== null) ? 'reps' : bw.change,
        ...(dropOff ? { dropOff } : {}),
      })),
    };
  }
  const next = nextAccessoryKg(last, rules.sets, m.repMax, incrementKg(unit), info.timed || startRule(id).kind === 'assist' ? undefined : m.repMin, rules.rir);
  let kg = next.kg === null ? null : input.week === DELOAD_WEEK ? next.kg : roundToStep(next.kg, unit);
  // Story 6 §6: no log for this exercise yet → Philip's starting estimate instead of "Your pick".
  let estimate = false;
  if (kg === null) {
    kg = startingKg(id, { tms: input.tms, bodyWeightKg: input.bodyWeightKg ?? null, unit });
    estimate = kg !== null;
  }
  const assist = startRule(id).kind === 'assist';
  let targetReps = nextTargetReps(last, m.repMin, m.repMax, next.change);
  // Story 7: an applied report proposal sets this exercise's next orders once.
  const o = input.override?.(id) ?? null;
  if (o) {
    if (o.kg !== null) {
      kg = o.kg;
      estimate = false;
    }
    if (o.reps !== null) targetReps = o.reps;
    if (o.sets !== null) sets = o.sets;
  }
  if (!o || o.sets === null) sets = cut(sets);
  // Story 16 (PB-8.4): every load Philip shows passes the plausibility check first.
  let corrected: Prescribed['corrected'];
  if (input.loadCheck && kg !== null && !assist && !info.timed && input.week !== DELOAD_WEEK) {
    const v = input.loadCheck(id, kg, targetReps, rules.rir);
    if (v) {
      corrected = { fromKg: kg, reason: v.reason };
      kg = v.kg;
    }
  }
  return {
    slot,
    exerciseId: id,
    prescription: Array.from({ length: sets }, (_, i) => ({
      order: i,
      kind: 'accessory' as const,
      kg,
      pct: null,
      repMin: m.repMin,
      repMax: m.repMax,
      timed: !!info.timed,
      perSide: !!info.perSide,
      rir: rules.rir,
      restSec,
      targetReps,
      ...(dropOff ? { dropOff } : {}),
      ...(estimate ? { estimate: true } : {}),
      ...(assist ? { assist: true } : {}),
      ...(corrected ? { corrected } : {}),
    })),
  };
}

/** Philip's orders for one day, trimmed to fit the lifting budget (§4.6 trim order). */
export function buildSession(input: SessionInput): PlannedSession {
  const block = blockForCycle(input.cycle);
  const lift = DAY_LIFT[input.day];
  const bar = input.bar ?? DEFAULT_BAR_SETUP;
  const unit = input.weightUnit ?? bar.plateUnit;
  let exercises: PlannedExercise[] = [
    mainExercise(input, block, lift, bar),
    accessory(input, block, 'A1', unit),
    accessory(input, block, 'A2', unit),
    accessory(input, block, 'B', unit),
  ];
  // Story 21 (PB-4.9): the extra slots Focus gave this day (not in the deload week).
  if (input.week !== DELOAD_WEEK) {
    const at = { cycle: input.cycle, week: input.week };
    for (const x of extraSlotsFor(input.day, block, at)) exercises.push(accessory(input, block, x as Slot, unit));
  }
  const bonus = input.restBonusSec ?? 0;
  if (bonus > 0) {
    exercises = exercises.map((e) => ({
      ...e,
      prescription: e.prescription.map((p) => (p.kind === 'warmup' ? p : { ...p, restSec: p.restSec + bonus })),
    }));
  }
  const trims: Trim[] = [];
  const budget = input.budgetMin ?? SESSION_BUDGET_MIN;
  const over = () => estimateMinutes(exercises) > budget;
  const baseSets = accessoryRules(block, input.week).sets;

  if (over() && input.phase === 'gain' && input.week !== DELOAD_WEEK) {
    exercises = exercises.map((e) =>
      e.slot === 'A1' || e.slot === 'A2' ? { ...e, prescription: e.prescription.slice(0, baseSets) } : e,
    );
    trims.push('dropBulkRound');
  }
  // Story 21: a day over its minutes (less time set since Focus was planned) drops extra slots, last first.
  while (over() && exercises.some((e) => isExtraSlot(e.slot))) {
    const i = exercises.map((e) => isExtraSlot(e.slot)).lastIndexOf(true);
    exercises = exercises.filter((_, j) => j !== i);
    if (!trims.includes('dropExtra')) trims.push('dropExtra');
  }
  if (over()) {
    exercises = exercises.map((e) => ({
      ...e,
      prescription: e.prescription.map((p) => ({
        ...p,
        restSec:
          p.kind === 'accessory'
            ? Math.min(p.restSec, Math.max(ACC_REST_FLOOR, p.restSec - 30))
            : p.kind === 'warmup'
              ? p.restSec
              : Math.min(p.restSec, MAIN_REST_FLOOR),
      })),
    }));
    trims.push('restFloor');
  }
  if (over()) {
    exercises = exercises.map((e) => (e.slot === 'B' ? { ...e, prescription: e.prescription.slice(0, 2) } : e));
    trims.push('slotBTwoSets');
  }
  return {
    cycle: input.cycle,
    block,
    week: input.week,
    day: input.day,
    lift,
    phase: input.phase,
    exercises,
    estMinutes: estimateMinutes(exercises),
    trims,
  };
}

/* ---------------- 4-week outlook for one lift (owner feedback, Nov 5) ---------------- */

export interface OutlookSet {
  kg: number;
  reps: number;
  plus: boolean;
}

export interface LiftOutlook {
  weeks: { week: Week; sets: OutlookSet[] }[];
  /** Next cycle's week 1, if every key set is hit (TM + the phase increment). */
  next: { block: Block; tmKg: number; sets: OutlookSet[] };
}

const outlookSets = (block: Block, week: Week, lift: LiftId, tm: number, bar: BarSetup, mode: EffortMode = 'full'): OutlookSet[] =>
  workSets(block, week, lift, mode).map((s) => ({ kg: loadFor(tm * s.pct, bar).totalKg, reps: s.reps, plus: s.kind === 'amrap' }));

/** The main lift's work sets for all 4 weeks of this cycle, plus next cycle's first week. */
export function liftOutlook(lift: LiftId, tmKg: number, cycle: number, phase: Phase, bar: BarSetup = DEFAULT_BAR_SETUP, effort: EffortMode = 'full'): LiftOutlook {
  const block = blockForCycle(cycle);
  const nextBlock = blockForCycle(cycle + 1);
  const nextTm = tmKg + tmIncrement(lift, phase);
  return {
    weeks: ([1, 2, 3, 4] as const).map((week) => ({ week, sets: outlookSets(block, week, lift, tmKg, bar, effort) })),
    next: { block: nextBlock, tmKg: nextTm, sets: outlookSets(nextBlock, 1, lift, nextTm, bar) },
  };
}
