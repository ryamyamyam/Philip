/**
 * Training program engine (Story 5 §4, T-012). Pure: no React, no DB.
 * 4 days a week (squat, bench, Romanian deadlift, overhead press), 4-week cycles (3 build weeks +
 * deload), weights from a training max (TM = 90% of 1RM). Cycles rotate blocks A → B → C → D.
 * The numbers are Philip's coaching defaults; the evidence labels live in the spec and D-025.
 */

import { shortSetLoad } from '../playbook/effort';
import { estRir, orderRir, PB_EFFORT, PB_WAVE } from '../playbook/rules';

export type LiftId = 'squat' | 'bench' | 'rdl' | 'ohp';
export type Block = 'A' | 'B' | 'C' | 'D';
export type Phase = 'lose' | 'maintain' | 'gain';
export type Week = 1 | 2 | 3 | 4;
export type Day = 1 | 2 | 3 | 4;

export const LIFTS: readonly LiftId[] = ['squat', 'bench', 'rdl', 'ohp'];
export const DAY_LIFT: Readonly<Record<Day, LiftId>> = { 1: 'squat', 2: 'bench', 3: 'rdl', 4: 'ohp' };
export const UPPER: ReadonlySet<LiftId> = new Set(['bench', 'ohp']);
export const BLOCK_ORDER: readonly Block[] = ['A', 'B', 'C', 'D'];
export const DELOAD_WEEK: Week = 4;

/** TM as a share of the 1RM. */
export const TM_SHARE = PB_WAVE.tmShare;

/** Block for a 1-based cycle number: 1 = A, 2 = B, 3 = C, 4 = D, 5 = A … */
export function blockForCycle(cycle: number): Block {
  const i = (((Math.trunc(cycle) - 1) % 4) + 4) % 4;
  return BLOCK_ORDER[i] ?? 'A';
}

/** Epley estimate of the 1RM from a set; a single is its own 1RM. */
export function epley(kg: number, reps: number): number {
  if (reps <= 1) return kg;
  return kg * (1 + reps / 30);
}

/** Epley gets rough above 10 reps (setup shows a warning; Strength charts skip those sets). */
export const EPLEY_MAX_REPS = 10;

export const tmFromOneRm = (oneRmKg: number): number => roundTo(oneRmKg * TM_SHARE, 0.5);

export function roundTo(x: number, step: number): number {
  return Math.round(x / step) * step;
}

/* ---------------- Main lift ---------------- */

export type MainKind = 'warmup' | 'main' | 'amrap' | 'top' | 'backoff';

export interface MainSetSpec {
  kind: MainKind;
  /** Share of the TM (0–1). */
  pct: number;
  reps: number;
  /** Reps left in the tank (minimum). */
  rir: number;
  restSec: number;
  /** Story 25 (PB-4.13): the last work set of Blocks B and D; his logged RIR on it decides the TM step. */
  rated?: true;
}

const set = (kind: MainKind, pct: number, reps: number, rir: number, restSec: number): MainSetSpec => ({
  kind,
  pct,
  reps,
  rir,
  restSec,
});

/** The RDL never goes to singles or below 2 reps in the tank (§4.1 safety caps). */
const isRdl = (lift: LiftId) => lift === 'rdl';

/** Warm-ups before the work sets (weeks 1–3; the deload has none). */
export function warmupSets(block: Block, week: Week): MainSetSpec[] {
  if (week === DELOAD_WEEK) return [];
  const steps: [number, number][] =
    block === 'C' ? [[0.4, 5], [0.55, 3], [0.7, 2]] : [[0.4, 5], [0.5, 5], [0.6, 3]];
  return steps.map(([pct, reps]) => set('warmup', pct, reps, 5, 60));
}

/**
 * Story 25 (PB-4.11, D-048): which main-lift table a cycle uses. `legacy` = the Story 5 loads, kept only to
 * finish cycles started before Story 25; `phaseIn` = half way from the legacy load to the corrected one, for
 * the first cycle of each block on the corrected tables; `full` = the corrected tables.
 */
export type EffortMode = 'legacy' | 'phaseIn' | 'full';

type Row = readonly [pct: number, reps: number];
type Rows = readonly [Row, Row, Row];

/** Story 5 loads (share of TM, reps) per build week. Their stated RIR did not match the load (audit 2026-12-10, C1). */
const LEGACY: Readonly<Record<'B' | 'Ctop' | 'CtopRdl' | 'Cback' | 'D', Rows>> = {
  B: [[0.65, 8], [0.7, 7], [0.75, 6]],
  Ctop: [[0.8, 5], [0.875, 3], [0.925, 2]],
  CtopRdl: [[0.8, 5], [0.85, 4], [0.875, 3]],
  Cback: [[0.7, 5], [0.75, 4], [0.8, 3]],
  D: [[0.6, 5], [0.65, 4], [0.7, 3]],
};

/**
 * PB-4.11 corrected loads, each = `shareForRir(reps, first-set RIR)` rounded down to 0.01 TM (lighter = safer),
 * with the first-set RIR = the last set's target + 1 per later set (`PB_EFFORT.fatiguePerSet`):
 * - B (volume, 4 straight sets): last set RIR 2, 2, 1 (RDL 2, 2, 2).
 * - C top set: RIR 2 (RDL 3). Back-offs (3 sets after the top): last RIR 2, the top set counted as earlier work.
 * - D (pause/tempo control variants at 90 % of the normal 1RM): last set RIR 3, a lighter technique block.
 * `story25.test.ts` re-derives every number from these targets, so a hand edit that breaks them fails.
 */
export const EFFORT_TARGETS = {
  B: { lastRir: [2, 2, 1], lastRirRdl: [2, 2, 2], sets: 4 },
  Ctop: { rir: 2, rirRdl: 3 },
  Cback: { lastRir: 2, sets: 3 },
  D: { lastRir: 3, sets: 4 },
} as const;

const FULL: Readonly<Record<'B' | 'Brdl' | 'Ctop' | 'CtopRdl' | 'Cback' | 'D', Rows>> = {
  B: [[0.77, 8], [0.79, 7], [0.83, 6]],
  Brdl: [[0.77, 8], [0.79, 7], [0.81, 6]],
  Ctop: [[0.9, 5], [0.95, 3], [0.98, 2]],
  CtopRdl: [[0.87, 5], [0.9, 4], [0.92, 3]],
  Cback: [[0.83, 5], [0.85, 4], [0.87, 3]],
  D: [[0.73, 5], [0.75, 4], [0.76, 3]],
};

/** The share of TM for a block row under a mode (phase-in rounded to 0.005). */
function shareFor(mode: EffortMode, legacy: Row, full: Row): number {
  if (mode === 'legacy') return legacy[0];
  if (mode === 'full') return full[0];
  return Math.round((legacy[0] + PB_EFFORT.phaseIn * (full[0] - legacy[0])) * 200) / 200;
}

/**
 * PB-4.11: the RIR Philip orders for a non-+ main set, from the load itself (never a fixed label):
 * the estimate after `setsBefore` earlier work sets, whole reps, 0–5 (5 = "5 or more").
 */
export const derivedRir = (pct: number, reps: number, setsBefore: number, variantShare = 1): number => orderRir(estRir(pct, reps, setsBefore, variantShare));

/** Work sets for the day's main lift. Story 25 (PB-4.11): every non-+ set's RIR comes from its load. */
export function workSets(block: Block, week: Week, lift: LiftId, mode: EffortMode = 'full'): MainSetSpec[] {
  const honest = (sets: MainSetSpec[], variantShare = 1): MainSetSpec[] =>
    sets.map((s, i) => (s.kind === 'amrap' ? s : { ...s, rir: derivedRir(s.pct, s.reps, i, variantShare) }));
  if (week === DELOAD_WEEK) return honest([0.4, 0.5, 0.6].map((p) => set('main', p, 5, 5, 90)));
  const rdl = isRdl(lift);
  const plusRir = rdl ? 2 : 1;
  const w = week - 1;
  const pick = (legacy: Rows, full: Rows): [number, number] => [shareFor(mode, legacy[w]!, full[w]!), full[w]![1]];
  switch (block) {
    case 'A': {
      const waves: [number, number][][] = [
        [[0.65, 5], [0.75, 5], [0.85, 5]],
        [[0.7, 3], [0.8, 3], [0.9, 3]],
        rdl ? [[0.75, 5], [0.825, 3], [0.875, 3]] : [[0.75, 5], [0.85, 3], [0.95, 1]],
      ];
      const wave = waves[w] ?? [];
      return honest(
        wave.map(([pct, reps], i) => (i === wave.length - 1 ? set('amrap', pct, reps, plusRir, 180) : set('main', pct, reps, 3, 180))),
      );
    }
    case 'B': {
      const [pct, reps] = pick(LEGACY.B, rdl ? FULL.Brdl : FULL.B);
      return rate(honest(Array.from({ length: EFFORT_TARGETS.B.sets }, () => set('main', pct, reps, 2, 150))));
    }
    case 'C': {
      const [tp, tr] = pick(rdl ? LEGACY.CtopRdl : LEGACY.Ctop, rdl ? FULL.CtopRdl : FULL.Ctop);
      const [bp, br] = pick(LEGACY.Cback, FULL.Cback);
      return honest([set('top', tp, tr, 2, 180), ...Array.from({ length: EFFORT_TARGETS.Cback.sets }, () => set('backoff', bp, br, 2, 150))]);
    }
    case 'D': {
      const [pct, reps] = pick(LEGACY.D, FULL.D);
      return rate(honest(Array.from({ length: EFFORT_TARGETS.D.sets }, () => set('main', pct, reps, 2, 150)), PB_EFFORT.controlShare));
    }
  }
}

/** Story 25 (PB-4.11): the table a stored cycle runs on (a cycle from before Story 25 has no `effort`). */
export const effortOf = (cycle: { effort?: 'phaseIn' | 'full' } | null | undefined): EffortMode => cycle?.effort ?? 'legacy';

/**
 * Story 25 (PB-4.11): the table for a cycle about to start. The first cycle of a block on the corrected
 * tables phases in (half way from the old load); every later cycle of that block uses the full table.
 */
export function effortForNewCycle(cycles: readonly { index: number; block: Block; effort?: 'phaseIn' | 'full' }[], block: Block, index: number): 'phaseIn' | 'full' {
  return cycles.some((c) => c.index !== index && c.block === block && c.effort !== undefined) ? 'full' : 'phaseIn';
}

/** PB-4.13: the last work set of Blocks B and D is the rated set (his logged RIR decides the TM step). */
const rate = (sets: MainSetSpec[]): MainSetSpec[] => sets.map((s, i) => (i === sets.length - 1 ? { ...s, rated: true } : s));

/** The set whose reps decide progression: the last `+` set, or the top set (Story 25: B and D use the rated set, `isRatedSet`). */
export const isKeySet = (kind: MainKind | 'accessory'): boolean => kind === 'amrap' || kind === 'top';

/* ---------------- TM progression (§4.4, §4.5) ---------------- */

export const TM_INCREMENT_KG: Readonly<Record<Phase, { upper: number; lower: number }>> = {
  lose: { upper: 0, lower: 2.5 },
  maintain: { upper: 2.5, lower: 5 },
  gain: { upper: 2.5, lower: 5 },
};

export const tmIncrement = (lift: LiftId, phase: Phase): number =>
  UPPER.has(lift) ? TM_INCREMENT_KG[phase].upper : TM_INCREMENT_KG[phase].lower;

/** Story 29 (D-052, item 1): 'unrated' = held because too few rated sets carried a logged RIR. */
export type TmReason = 'setup' | 'cycle' | 'miss' | 'pain' | 'retest' | 'adjust' | 'undo' | 'unrated';
/**
 * Story 25 (PB-4.13): `unrated` = the block's progression rests on rated sets (B, D) and fewer than
 * `PB_PROGRESS.minRated` of them carry his logged RIR. The TM holds, and the briefing says why.
 */
export type CycleOutcome = 'hit' | 'miss' | 'pain' | 'none' | 'unrated';

export interface LoggedMainSet {
  kind: MainKind;
  targetReps: number;
  actualReps: number | null;
  done: boolean;
  pain: boolean;
  /** Story 25 (PB-4.13): the rated last set of a B or D session. */
  rated?: boolean;
  /** Story 25 (PB-4.12): his logged RIR on this set (absent = not logged). */
  rir?: number | null;
  /** The RIR Philip ordered for this set. */
  orderedRir?: number;
}

/**
 * PB-4.13 (Story 25): progression evidence rules. A key or rated set logged `tolerance`+ reps harder than
 * ordered (e.g. RIR 0 on an RIR 2 top set) counts as a miss: the load was heavier than the plan assumed.
 * B and D need `minRated` rated sets with a logged RIR before the TM can step. An order of RIR 3 or more
 * is compared as `capRir` (3): Epley overstates reps at light loads, so "5+" only misses at a logged 1 or 0. `practice`
 */
export const PB_PROGRESS = {
  tolerance: 2,
  minRated: 2,
  capRir: 3,
  /**
   * PB-4.15 (Story 37, owner approved 2026-12-25). The flat increments above are a percentage of a lift's own size,
   * and a flat kilo is a very different ask on a light overhead press than on a heavy squat: four typical lifts
   * stepped at very different shares of their size, and the lifts with the largest share are the first to stop
   * making their reps. Compounded, that is many times the 1.1 % a year the record line
   * models at a long training age -- the same app running two models far apart.
   * A cycle he hits now earns `stepMaxPct` of its training max, halved by `hardShare` when a deciding set
   * was ground out, and the training max rises by `minStepKg` once the earnings reach it. Earnings below
   * that are kept, not lost: a step smaller than the smallest pair of plates in his gyms (1.25 kg in kg,
   * 2.5 lb in lb) would not change a single ordered load, so the pace is set by stepping less often rather
   * than by steps nothing can load. `research`-anchored in the sense that it ties the escalator to the
   * growth model; the figures themselves are coaching defaults.
   */
  stepMaxPct: 2.5,
  hardShare: 0.5,
  minStepKg: 2.5,
} as const;

/** Story 37: how much of a cycle's step its deciding sets earned. */
export type StepShare = 'full' | 'half';

/**
 * Story 37: a cycle where he made every rep but had nothing left (logged 0 or 1) earns half a step. The set
 * is not a miss any more (PB-4.13 correction) and should not be, but it is no argument for the full jump.
 */
export function stepShare(sets: readonly LoggedMainSet[]): StepShare {
  const deciding = sets.filter((s) => decidesProgress(s) && s.done && s.actualReps !== null);
  const ground = deciding.some((s) => s.rir !== undefined && s.rir !== null && s.rir <= PB_PROGRESS.tolerance - 1);
  return ground ? 'half' : 'full';
}

export interface BankedStep {
  tmKg: number;
  reason: TmReason;
  /** Earnings carried to the next cycle, in kg of training max. */
  bankKg: number;
  /** What this cycle earned, before the carry. */
  earnedKg: number;
}

/**
 * Story 37: the training max after a cycle, with the earnings bank. A hit earns a share of `stepMaxPct`,
 * never more than the old flat increment for the lift, and steps by `minStepKg` once the bank reaches it.
 * Every other outcome behaves exactly as `nextTm` does, and leaves the bank untouched.
 */
export function nextTmBanked(
  tmKg: number,
  lift: LiftId,
  phase: Phase,
  outcome: CycleOutcome,
  missedLastCycle: boolean,
  share: StepShare,
  bankKg: number,
): BankedStep {
  if (outcome !== 'hit') return { ...nextTm(tmKg, lift, phase, outcome, missedLastCycle), bankKg, earnedKg: 0 };
  // On a 0.1 kg grid, in whole tenths so the arithmetic stays exact (roundTo(x, 0.1) reintroduces float error).
  const tenths = (v: number) => Math.round(v * 10);
  const capped = Math.min(tmKg * (PB_PROGRESS.stepMaxPct / 100), tmIncrement(lift, phase));
  const earnedT = tenths(capped * (share === 'half' ? PB_PROGRESS.hardShare : 1));
  const stepT = tenths(PB_PROGRESS.minStepKg);
  // Story 38: pay out every whole step the bank covers, not only the first. Paying one step and holding
  // the rest left a bank above `minStepKg`, so a step that was already earned waited a further cycle.
  const bankT = tenths(bankKg) + earnedT;
  const steps = Math.floor(bankT / stepT);
  const left = (bankT - steps * stepT) / 10;
  const earnedKg = earnedT / 10;
  if (steps === 0) return { tmKg, reason: 'cycle', bankKg: left, earnedKg };
  return { tmKg: roundTo(tmKg + steps * PB_PROGRESS.minStepKg, 0.5), reason: 'cycle', bankKg: left, earnedKg };
}

/** Story 25: a set that can decide progression (key set, or the rated set of B and D). */
export const decidesProgress = (s: Pick<LoggedMainSet, 'kind' | 'rated'>): boolean => isKeySet(s.kind) || !!s.rated;

/** Blocks whose progression rests on the rated last work set rather than a + or top set (PB-4.13). */
const RATED_BLOCKS: readonly Block[] = ['B', 'D'];

interface OrderLike {
  order: number;
  kind: MainKind | 'accessory';
  timed?: boolean;
}

/**
 * Story 37 (PB-4.16, owner approved 2026-12-25): which orders of a frozen main-lift prescription
 * count as rated. Sessions built before Story 25 deployed carry no `rated` flag at all, so a Block B or D
 * cycle that spans the deploy could never reach `minRated` and held as 'unrated' however well he lifted —
 * a cycle could carry one rated set in three sessions for exactly this reason. Where the
 * flag is absent everywhere in a prescription, the block's last work set is the deciding set, which is what
 * `workSets` would have flagged. A prescription that carries the flag is trusted as it stands.
 */
export function ratedOrders(prescription: readonly OrderLike[], block: Block, week?: Week): ReadonlySet<number> {
  const flagged = prescription.filter((p) => (p as { rated?: boolean }).rated).map((p) => p.order);
  if (flagged.length) return new Set(flagged);
  // The deload is light on purpose and `workSets` never rates it, so it must not gain a deciding set here.
  if (week === DELOAD_WEEK) return new Set();
  if (!RATED_BLOCKS.includes(block)) return new Set();
  const work = prescription.filter((p) => p.kind !== 'warmup' && p.kind !== 'accessory' && !p.timed);
  const last = work[work.length - 1];
  return new Set(last ? [last.order] : []);
}

/**
 * One lift's result for a cycle, from all its logged main sets (Story 25, PB-4.13):
 * pain anywhere → pain; a key or rated set under its reps, or ground out `tolerance`+ RIR harder than
 * ordered (never for a + set, which is meant to go near failure) → miss; a + or top set logged → hit;
 * rated sets only → hit with `minRated` logged RIRs, else unrated; nothing logged → none.
 */
/** Story 25 (PB-4.13): a non-+ deciding set ground out `tolerance`+ RIR harder than ordered. Story 37: shared with the trace. */
export const tooHardForOrder = (s: LoggedMainSet): boolean =>
  s.kind !== 'amrap' && s.rir !== undefined && s.rir !== null && s.orderedRir !== undefined && s.rir <= Math.min(s.orderedRir, PB_PROGRESS.capRir) - PB_PROGRESS.tolerance;

export function cycleOutcome(sets: readonly LoggedMainSet[]): CycleOutcome {
  if (sets.some((s) => s.pain)) return 'pain';
  const keys = sets.filter((s) => decidesProgress(s) && s.done && s.actualReps !== null);
  if (keys.some((s) => (s.actualReps ?? 0) < s.targetReps)) return 'miss';
  /*
   * Story 37 (PB-4.13 correction, owner approved 2026-12-25): a deciding set that met its ordered reps is
   * never a miss, whatever his reps-left answer was. Story 25 read "ordered RIR 5, logged RIR 0" as proof
   * the load was heavier than the plan assumed; on the legacy loads (light sets ordered at "leave 5+"),
   * doing every rep and honestly reporting nothing left scored a miss. Logging RIR was punished: a
   * cycle with no answers hit, a cycle logged honestly could miss. A full-rep
   * set at RIR 0 means he worked harder than asked, which is a load-calibration signal (PB-8.4, the load
   * check and `exerciseEfforts`), not a progression verdict. `tooHardForOrder` is kept for the trace and
   * the effort read; it no longer decides a cycle. A set that fell short is already a miss above.
   */
  if (keys.length === 0) return 'none';
  if (keys.some((s) => isKeySet(s.kind))) return 'hit';
  const rated = keys.filter((s) => s.rir !== undefined && s.rir !== null).length;
  // Story 31.2 (owner, 2026-12-20): without enough logged answers, his reps decide: every deciding set was done at
  // its full target reps (a short one is a miss above), so `minRated` of them done count as a hit.
  return rated >= PB_PROGRESS.minRated || keys.length >= PB_PROGRESS.minRated ? 'hit' : 'unrated';
}

/**
 * Next cycle's TM: hit → + phase increment (one step, never more); miss → hold, or 90% if the previous
 * cycle also missed; pain, no key set logged, or too few rated sets (Story 25) → hold. A hold for too few
 * rated sets says so (`unrated`, Story 29), so history and Philip's brief can tell it from a normal cycle.
 */
export function nextTm(
  tmKg: number,
  lift: LiftId,
  phase: Phase,
  outcome: CycleOutcome,
  missedLastCycle: boolean,
): { tmKg: number; reason: TmReason } {
  switch (outcome) {
    case 'hit':
      return { tmKg: tmKg + tmIncrement(lift, phase), reason: 'cycle' };
    case 'miss':
      return missedLastCycle ? { tmKg: roundTo(tmKg * 0.9, 0.5), reason: 'miss' } : { tmKg, reason: 'miss' };
    case 'pain':
      return { tmKg, reason: 'pain' };
    case 'unrated':
      return { tmKg, reason: 'unrated' };
    case 'none':
      return { tmKg, reason: 'cycle' };
  }
}

/* ---------------- Accessories (§4.3, §4.5) ---------------- */

export interface AccessoryRules {
  sets: number;
  rir: number;
  restSec: number;
}

/** Sets, reps in reserve and rest per block (deload: 2 easy sets). Phase changes are applied in the session builder. */
export function accessoryRules(block: Block, week: Week): AccessoryRules {
  if (week === DELOAD_WEEK) return { sets: 2, rir: 3, restSec: 60 };
  const rest: Record<Block, number> = { A: 90, B: 75, C: 90, D: 75 };
  return { sets: 3, rir: block === 'C' ? 2 : 1, restSec: rest[block] };
}

export interface LoggedAccessorySet {
  kg: number | null;
  reps: number | null;
  done: boolean;
}

/** Falling this many reps (or more) below the bottom of the range lowers the weight; less only chases reps. */
export const DROP_AT_REPS_SHORT = 2;

/**
 * Double progression (PB-4.5): when every prescribed set reached the top of the range, add the smallest
 * increment; otherwise keep the weight and chase reps. No history → null (Philip asks for a weight
 * that leaves 2 reps at the top of the range).
 *
 * OBS-2C086C, Story 16 (PB-8.4): when `repMin` is given and a set fell 2+ reps below it (or the lifter
 * couldn't finish the sets), holding the weight only repeats the failure. The weight is re-derived from
 * what he actually lifted (e1RM from the weakest set taken near failure → the load for the bottom of the
 * range at `rir`), at least one increment lower. No flat percent.
 */
export function nextAccessoryKg(
  last: readonly LoggedAccessorySet[] | null,
  prescribedSets: number,
  repMax: number,
  incrementKg: number,
  repMin?: number,
  rir = 1,
): { kg: number | null; change: 'first' | 'add' | 'hold' | 'drop' } {
  const logged = (last ?? []).filter((s) => s.done && s.kg !== null && s.reps !== null);
  if (logged.length === 0) return { kg: null, change: 'first' };
  const kg = Math.max(...logged.map((s) => s.kg ?? 0));
  const allTop = logged.length >= prescribedSets && logged.every((s) => (s.reps ?? 0) >= repMax);
  if (allTop) return { kg: kg + incrementKg, change: 'add' };
  const lower = missedLoad(logged, prescribedSets, repMin, rir);
  if (lower !== null && kg > 0) {
    const next = Math.max(0, Math.min(kg - incrementKg, lower));
    return { kg: Math.round(next * 100) / 100, change: 'drop' };
  }
  return { kg, change: 'hold' };
}

/**
 * After a big miss (2+ reps under the range, or sets unfinished): the load for the bottom of the range
 * at `rir`, from the weakest logged set (PB-8.4 step 4, `shortSetLoad`). Null = keep the weight. Pure,
 * shared with the report's checks.
 */
export function missedLoad(logged: readonly LoggedAccessorySet[], prescribedSets: number, repMin: number | undefined, rir = 1): number | null {
  if (repMin === undefined) return null;
  const done = logged.filter((s) => s.done && s.reps !== null && s.kg !== null && s.kg > 0);
  if (done.length === 0) return null;
  const weakest = done.reduce((a, b) => ((b.reps ?? 0) < (a.reps ?? 0) ? b : a));
  const short = repMin - (weakest.reps ?? 0);
  const unfinished = done.length < prescribedSets;
  if (short < DROP_AT_REPS_SHORT && !(unfinished && short > 0)) return null;
  return shortSetLoad(weakest.kg ?? 0, weakest.reps ?? 0, repMin, rir);
}

/**
 * Target reps (or seconds) for the next accessory session (Story 6 §6). No log → the middle of the
 * range. After a weight increase → the bottom of the range. Otherwise one more than the weakest
 * logged set, capped at the top of the range.
 */
export function nextTargetReps(
  last: readonly LoggedAccessorySet[] | null,
  repMin: number,
  repMax: number,
  change: 'first' | 'add' | 'hold' | 'drop',
): number {
  if (change === 'add' || change === 'drop') return repMin;
  const reps = (last ?? []).filter((s) => s.done && s.reps !== null).map((s) => s.reps ?? 0);
  if (reps.length === 0) return Math.floor((repMin + repMax) / 2);
  return Math.min(repMax, Math.max(repMin, Math.min(...reps) + 1));
}

/* ---------------- Story 17 (OBS-0E95EF, PB-4.8): bodyweight moves ---------------- */

export interface BodyweightNext {
  /** Load added on top of body weight (kg); 0 = body weight only. */
  addedKg: number;
  sets: number;
  targetReps: number;
  /**
   * 'first' no log · 'reps' chase reps · 'set' one more set · 'offerLoad' top of the range on every set at the
   * most sets: Philip offers added load (yes/no, never automatic) · 'assisted' far under the range.
   */
  change: 'first' | 'reps' | 'set' | 'offerLoad' | 'assisted' | 'top';
}

const LB_KG = 0.45359237;

/**
 * PB-4.8 / Story 22 (OBS-70CF9A): was this logged "added load" really his body weight? Within the read
 * band of body weight, also when the number was typed in the other unit (his body weight in kg typed
 * into the lb field, "75" lb = 34 kg, or in lb typed into the kg field). Pure.
 */
export function isBodyWeightTyped(kg: number | null, bodyWeightKg: number | null, band: number): boolean {
  if (kg === null || kg <= 0 || bodyWeightKg === null || bodyWeightKg <= 0) return false;
  const near = (x: number) => Math.abs(x - bodyWeightKg) <= bodyWeightKg * band;
  return near(kg) || near(kg / LB_KG) || near(kg * LB_KG);
}

/**
 * PB-4.8 (practice): pull-ups, chin-ups and other bodyweight moves progress by reps, then sets, and only
 * then (his yes) by added load. A logged weight close to his body weight is read as "body weight" (he
 * typed his weight into the kg field), not as added load, so it never ratchets up by itself.
 */
export function nextBodyweight(
  last: readonly LoggedAccessorySet[] | null,
  baseSets: number,
  repMin: number,
  repMax: number,
  bodyWeightKg: number | null,
  rules: { maxSets: number; bwReadBand: number; assistedShortBy: number },
): BodyweightNext {
  const logged = (last ?? []).filter((s) => s.done && s.reps !== null && (s.reps ?? 0) > 0);
  const addedOf = (kg: number | null): number => (isBodyWeightTyped(kg, bodyWeightKg, rules.bwReadBand) || kg === null || kg <= 0 ? 0 : kg);
  const maxSets = Math.max(baseSets, rules.maxSets);
  if (logged.length === 0) return { addedKg: 0, sets: baseSets, targetReps: Math.floor((repMin + repMax) / 2), change: 'first' };
  const addedKg = Math.max(...logged.map((s) => addedOf(s.kg)));
  const sets = Math.min(maxSets, Math.max(baseSets, logged.length));
  const weakest = Math.min(...logged.map((s) => s.reps ?? 0));
  if (addedKg === 0 && weakest <= repMin - rules.assistedShortBy) return { addedKg, sets, targetReps: repMin, change: 'assisted' };
  const allTop = logged.length >= sets && logged.every((s) => (s.reps ?? 0) >= repMax);
  if (!allTop) return { addedKg, sets, targetReps: Math.min(repMax, Math.max(repMin, weakest + 1)), change: 'reps' };
  if (sets < maxSets) return { addedKg, sets: sets + 1, targetReps: repMax, change: 'set' };
  return { addedKg, sets, targetReps: repMax, change: 'offerLoad' };
}

/** New TM after a review cut, rounded to 0.5 kg (the end-of-day review, D-027). */
export const adjustedTm = (tmKg: number, factor: number): number => roundTo(tmKg * factor, 0.5);

/** Extra rest for the rest of a cycle is capped so sessions still fit (the time-budget trims still run). */
export const MAX_REST_BONUS_SEC = 90;
