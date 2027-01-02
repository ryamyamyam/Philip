/**
 * Philip's Playbook as code (Story 16, D-039). The numbers the app decides with, one place, by PB ID.
 * Human-readable version: docs/philip/PLAYBOOK.md (not bundled). Pure constants and tiny helpers only.
 *
 * Every constant here is cited by its playbook ID. Other modules (lib/targets.ts, lib/goal/*,
 * lib/training/*) read from this file; `rules.test.ts` guards that the changed values don't reappear as
 * stray literals elsewhere.
 */
import type { Sex } from '../../db/types';
import { todayYmd } from '../date';

export type PbPhase = 'lose' | 'maintain' | 'gain';

/** PB-1: phase lines (body fat %). */
export const PB_PHASE = {
  /** PB-1.1: a cut is recommended at or above this BF %. */
  cutAtBf: { male: 18, female: 24 } as Readonly<Record<Sex, number>>,
  /** PB-1.2: Philip's own default below the cut line: bulk at or below this; maintain/recomp in between. */
  bulkAtOrBelowBf: { male: 12, female: 21 } as Readonly<Record<Sex, number>>,
  /** PB-1.3: training age under this (years) → recomp/maintain is a good default. */
  beginnerYears: 1,
  /** PB-1.4: the mini-cut suggested before a bulk at or above the cut line (weeks). */
  miniCutWeeks: [2, 6] as const,
} as const;

export const cutLine = (sex: Sex | null): number => PB_PHASE.cutAtBf[sex ?? 'male'];
export const bulkLine = (sex: Sex | null): number => PB_PHASE.bulkAtOrBelowBf[sex ?? 'male'];

/**
 * PB-2.2: maintenance multiplier (× resting energy) by daily movement and lifting days a week (practice).
 * Workout calories are inside it; never add them on top. 3 days counts as 3–4. Story 17 (D-040).
 */
export const PB_TDEE = {
  sedentary: { '3-4': 1.45, '5-6': 1.55 },
  active: { '3-4': 1.65, '5-6': 1.75 },
  /** 5 or more lifting days a week use the '5-6' column. */
  highDaysFrom: 5,
  /** Below 3 lifting days the playbook has no row: the general (non-lifter) factors apply. */
  minDays: 3,
} as const;

/** The two movement answers (Story 17): mostly sitting, or on the feet / 10,000+ steps. */
export type PbMovement = 'sedentary' | 'active';

/** Story 17: an older five-level activity answer → the playbook's two (sedentary, light → sitting). */
export function movementOf(level: string | null | undefined): PbMovement {
  return level === 'moderate' || level === 'active' || level === 'veryActive' ? 'active' : 'sedentary';
}

/**
 * General activity factors for people lifting under 3 days a week (no playbook row; the common
 * 1.2–1.9 table, practice). Kept only for that case.
 */
export const GENERAL_ACTIVITY = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, veryActive: 1.9 } as const;

/** PB-2.2: the multiplier for an activity answer and lifting days a week. */
export function tdeeFactor(level: keyof typeof GENERAL_ACTIVITY, trainingDays: number): number {
  if (!(trainingDays >= PB_TDEE.minDays)) return GENERAL_ACTIVITY[level];
  const col = trainingDays >= PB_TDEE.highDaysFrom ? '5-6' : '3-4';
  return PB_TDEE[movementOf(level)][col];
}

/** PB-2.3: kcal per kg of body-weight change (rough average). daily kcal = rate % / 100 × kg × 7,700 ÷ 7. */
export const KCAL_PER_KG = 7700;

/** PB-2.3: daily kcal change for a weekly rate (% of body weight, signed). */
export const kcalForRatePct = (ratePct: number, weightKg: number): number => ((ratePct / 100) * weightKg * KCAL_PER_KG) / 7;

/**
 * PB-2.4 (Story 26, D-049): calibration. Method research (energy balance from intake and the weight
 * trend); every threshold below is practice, owner-approved 2026-12-10.
 * - Measured maintenance: last `windowDays`, ≥ `minLoggedDays` logged and ≥ `minCoverage` of the days,
 *   ≥ `minWeighIns` weigh-ins over ≥ `minWeighSpanDays` days. Under `forgottenDayKcal` = not logged.
 * - Weekly check (Monday, on the last two finished Mon–Sun weeks): a week counts when it has
 *   ≥ `weekLoggedDays` logged days, ≥ `weekWeighIns` weigh-ins, no time away, and one plan in force all
 *   week (in force since ≥ 2 weeks before the check). Its rate is the trend slope (last
 *   `rateWindowDays` up to its Sunday). Off target = more than `tolerancePct` (% body weight/week) from
 *   the planned rate. Two weeks off on the same side → offer ± `stepKcal` (`bigStepKcal` when the gap
 *   is worth ≥ `bigGapKcal` a day), protein unchanged, carbs and fat in their current ratio.
 * - "Not now" waits `snoozeDays` before asking again.
 */
export const PB_CALIBRATE = {
  windowDays: 28,
  minLoggedDays: 10,
  minCoverage: 0.5,
  minWeighIns: 4,
  minWeighSpanDays: 10,
  forgottenDayKcal: 300,
  weekLoggedDays: 5,
  weekWeighIns: 2,
  rateWindowDays: 21,
  tolerancePct: 0.15,
  stepKcal: 150,
  bigStepKcal: 200,
  bigGapKcal: 200,
  snoozeDays: 14,
} as const;

export interface PbRateRange {
  /** % of body weight per week (signed). */
  min: number;
  max: number;
  def: number;
}

export type TrainingAgeBand = 'lt1' | '1to3' | 'gt3';

/** PB-2.3: training age (years of consistent lifting) → band. Unknown → the middle band. */
export function trainingAgeBand(years: number | null | undefined): TrainingAgeBand {
  if (years === null || years === undefined || !Number.isFinite(years)) return '1to3';
  if (years < 1) return 'lt1';
  return years <= 3 ? '1to3' : 'gt3';
}

/** PB-2.3: weekly rate bands (% of body weight). */
export const PB_RATE = {
  cut: { min: -0.75, max: -0.5, def: -0.5 },
  /** Above `highBf` % body fat a cut may go up to −1 %/week. */
  cutHighBf: { min: -1.0, max: -0.5, def: -0.75 },
  /** Lean (below `lean[sex]` % BF): slower. */
  cutLean: { min: -0.5, max: -0.25, def: -0.35 },
  bulk: {
    lt1: { min: 0.25, max: 0.5, def: 0.35 },
    '1to3': { min: 0.2, max: 0.35, def: 0.3 },
    gt3: { min: 0.1, max: 0.2, def: 0.15 },
  } as Readonly<Record<TrainingAgeBand, PbRateRange>>,
  maintain: { min: -0.1, max: 0.1, def: 0 },
  highBf: 25,
  lean: { male: 12, female: 21 } as Readonly<Record<Sex, number>>,
} as const;

export interface RateContext {
  trainingYears?: number | null;
  bfPct?: number | null;
  sex?: Sex | null;
}

/** PB-2.3: the weekly-rate band for a phase, from training age (bulk) and body fat (cut). */
export function ratePctFor(phase: PbPhase, ctx: RateContext = {}): PbRateRange {
  if (phase === 'maintain') return PB_RATE.maintain;
  if (phase === 'gain') return PB_RATE.bulk[trainingAgeBand(ctx.trainingYears)];
  const bf = ctx.bfPct ?? null;
  if (bf !== null && bf > PB_RATE.highBf) return PB_RATE.cutHighBf;
  if (bf !== null && bf < PB_RATE.lean[ctx.sex ?? 'male']) return PB_RATE.cutLean;
  return PB_RATE.cut;
}

/** PB-3.1: protein g/kg body weight (cut above `lbmAboveBf`: g/kg of lean mass). */
export const PB_PROTEIN = {
  gain: { min: 1.6, max: 2.0, def: 2.0 }, // Story 31.2: owner chose 2.0 (top of the research range)
  maintain: { min: 1.6, max: 2.0, def: 1.6 },
  lose: { min: 2.0, max: 2.4, def: 2.2 },
  /** Cut above this BF %: protein per kg of lean mass instead. */
  lbmAboveBf: 25,
  loseLbm: { min: 2.3, max: 2.7, def: 2.5 },
} as const;

/** PB-3.2 / PB-3.4: fat. */
export const PB_FAT = {
  /** Floor: never below the higher of this g/kg and `floorPct` of calories. */
  floorGPerKg: 0.6,
  floorPct: 0.2,
  /** Standard band (g/kg); the flat plan sits at `defaultPct` of calories inside it. */
  standardGPerKg: [0.7, 1.0] as const,
  defaultPct: 0.25,
  /** PB-3.4 rest days: fat g/kg. */
  restDayGPerKg: { min: 0.9, max: 1.1, def: 1.0 },
} as const;

/** PB-3.2: the fat floor (g) for these calories and this weight. */
export const fatFloorG = (kcal: number, weightKg: number): number => Math.max(PB_FAT.floorGPerKg * weightKg, (PB_FAT.floorPct * kcal) / 9);

/** PB-3.4: carb cycling starting band (shares of the flat plan's carbs). */
export const PB_CARB_CYCLE = {
  /** Rest days: carbs down this share. */
  restCarbDown: { min: 0.25, max: 0.35, def: 0.3 },
  /** Gym days: carbs up (the solver's result is checked against this band only for display). */
  gymCarbUp: { min: 0.2, max: 0.3 },
  /** Share of the gym day's carbs around training. */
  aroundTraining: [0.3, 0.4] as const,
  /** On by default for a cut, or for 1+ years of lifting on this many days a week or more. */
  onFromDays: 4,
} as const;

/** PB-3.4: is carb cycling Philip's default here? (The owner's switch still wins.) */
export function carbCyclingDefault(phase: PbPhase, trainingYears: number | null | undefined, days: number): boolean {
  if (phase === 'lose') return true;
  return trainingAgeBand(trainingYears) !== 'lt1' && days >= PB_CARB_CYCLE.onFromDays;
}

/** PB-7: guardrails. */
export const PB_GUARD = {
  /** PB-7.1 */
  calorieFloor: { male: 1500, female: 1200 } as Readonly<Record<Sex, number>>,
  /** PB-7.2: (intake − exercise kcal) ÷ lean mass, kcal/kg. */
  energyAvailabilityMin: 30,
  /** PB-7.2: exercise energy per lifting session used for the check (rough estimate, practice). */
  sessionKcal: 300,
  /** PB-7.3: max loss % of body weight a week (and above BMI 35). */
  maxLossPct: 1.0,
  maxLossPctHighBmi: 1.25,
  highBmi: 35,
  /** Max gain a week: the top of the fastest bulk band (PB-2.3). */
  maxGainPct: 0.5,
  /** PB-7.4 */
  lowBmi: 18.5,
  minTargetBf: { male: 5, female: 12 } as Readonly<Record<Sex, number>>,
} as const;

/** PB-4.4 / PB-4.5: progression increments (kg). */
export const PB_INCREMENTS = {
  upperIsolation: [1.25, 2.5] as const,
  upperCompound: 2.5,
  lowerCompound: [2.5, 5] as const,
} as const;

/**
 * PB-4.8 (practice, Story 17): bodyweight moves (pull-up, chin-up) progress by reps, then sets, then (his
 * yes) added load. `bwReadBand`: a logged weight within this share of body weight is read as body weight.
 */
export const PB_BODYWEIGHT = {
  maxSets: 4,
  /** The step offered once he owns the top of the range at `maxSets` (kg). */
  addKg: 2.5,
  bwReadBand: 0.15,
  /** This many reps or more under the bottom of the range: offer the assisted version. */
  assistedShortBy: 2,
} as const;

/**
 * PB-6.4 (practice, Story 17): today's line on Home. Status bands around the expected-today value.
 * Weight ±0.5 kg (inside the normal day-to-day swing of a 7-day average); body fat ±1.5 points (home
 * readings carry a few points of error); a BF reading older than 28 days asks for a new one; fewer than
 * 3 weigh-ins in the window and the chart shows only the plan. The Big 4 use PB_LOADS.onTrackBand.
 */
export const PB_TODAY_LINE = { weightKg: 0.5, bfPts: 1.5, bfStaleDays: 28, minWeighIns: 3 } as const;

/** PB-4.4: the Big 4 run a 4-week %TM wave; week 4 deloads. */
export const PB_WAVE = { weeks: 4, deloadWeek: 4, tmShare: 0.9 } as const;

/**
 * Story 36 (OBS-8C73DF): the goal-body countdown. Strength tracks lean mass, and across people it
 * scales with lean mass to a power well under 1 (allometric scaling: a heavier lifter lifts more in
 * total and less per kilogram he carries). 2/3 is the value that falls out of geometric scaling and
 * the one used for allometric strength comparisons. It is a model of his own trend, never a promise,
 * and the panel says so.
 */
export const PB_GOAL_BODY = { leanExponent: 2 / 3, maxDays: 730 } as const;

/**
 * PB-4.11 (Story 25, D-048): effort consistency. Every main-lift order's reps, load and RIR must agree.
 * The check is Epley's reps to failure at the set's share of 1RM (TM × 0.9), less the reps ordered, less
 * `fatiguePerSet` reps for each earlier straight set at that load. It is a programming consistency check,
 * not a prediction of a real set: real effort comes from his logged RIR (PB-4.12).
 * - `fatiguePerSet` 1 rep (practice, deliberately conservative: a higher fatigue estimate picks lighter loads).
 * - `controlShare`: pause and tempo variants (Block D) taken as 90 % of the normal lift's 1RM (practice).
 * - `maxRir` 5: an order or a log of 5 means "5 or more".
 * - `hardMaxRir` 4: a set counts as a hard set at RIR 4 or closer (practice definition; hypertrophy rises
 *   as sets end nearer failure, Robinson et al. 2024, Sports Med, research).
 * - `tolerance` 2: an order whose RIR differs from the estimate by more than this fails the unit test.
 * - `phaseIn` 0.5: the first cycle of each block on the corrected tables goes half the way from the old load.
 * - `rdlMinRir` 2: RDL work never ordered closer than 2 RIR (existing safety cap).
 */
export const PB_EFFORT = { fatiguePerSet: 1, controlShare: 0.9, maxRir: 5, hardMaxRir: 4, tolerance: 2, phaseIn: 0.5, rdlMinRir: 2 } as const;

/**
 * PB-4.14 (Story 33, OBS-31490F): calibrating his reps-in-reserve gauge. Lifters mis-read how close to
 * failure they are, and under-predict reps left by about one rep, more so the further from failure
 * (Halperin et al. 2022, Sports Med 52:377-390). A tip can't fix that; only taking a set to the real end
 * and seeing the gap can. Every `testEveryWeeks` weeks one main lift's last work set is a test set, and
 * what he gets is compared with the failure point his order implied (target reps + ordered RIR).
 */
export const PB_RIR = {
  testEveryWeeks: 4,
  /** Under this many reps of difference his gauge is good enough to leave alone. */
  biasMinReps: 1,
  /** Beyond this the set wasn't the test that was asked for (wrong weight, miscount), so say nothing. */
  biasMaxReps: 12,
} as const;

/** PB-4.11: Epley reps to failure at a share of the lift's 1RM (0–1). */
export const repsToFailure = (shareOf1Rm: number): number => (shareOf1Rm > 0 ? 30 * (1 / shareOf1Rm - 1) : Infinity);

/**
 * PB-4.11: estimated RIR of a set at `shareOfTm` for `reps`, after `setsBefore` straight sets at that load.
 * `variantShare` = the variant's 1RM as a share of the normal lift's (Block D control variants). Not capped.
 */
export function estRir(shareOfTm: number, reps: number, setsBefore = 0, variantShare = 1): number {
  const share = (shareOfTm * PB_WAVE.tmShare) / variantShare;
  return repsToFailure(share) - reps - PB_EFFORT.fatiguePerSet * setsBefore;
}

/** PB-4.11: the share of TM that leaves `rir` after `reps` on a fresh set (inverse of `estRir`). */
export const shareForRir = (reps: number, rir: number, variantShare = 1): number => variantShare / (PB_WAVE.tmShare * (1 + (reps + rir) / 30));

/** PB-4.11: an RIR as ordered or logged: whole reps, 0 to `maxRir` ("5" = 5 or more). */
export const orderRir = (rir: number): number => Math.max(0, Math.min(PB_EFFORT.maxRir, Math.round(rir)));

/** PB-4.11: hard set = RIR at or under `hardMaxRir`. */
export const isHardRir = (rir: number): boolean => rir <= PB_EFFORT.hardMaxRir;

/**
 * PB-9.1 (Story 19, D-042): coming back from time away. Codifies PB §9 ("1–2 weeks missed: week back at
 * 85–90 % of loads and ~70 % of volume; 3+ weeks: 2-week re-entry at 75–80 % loads") with the owner's
 * Story 19 choices: up to a week off is the deload itself (no change), over four weeks also resets the
 * training max to 90 %. Light activity or training elsewhere counts one tier softer. `practice`
 */
export const PB_BREAK = {
  /**
   * Ask "Were you away?" once the gap since the last workout is at least this many days (and a planned
   * training day was missed). Story 27 (owner 2026-12-14, OBS-999EE1): 2, was 5.
   */
  askAfterDays: 2,
  /**
   * Story 39 (W-C1, owner's choice): a gap he said "No" to is asked about once more when it reaches
   * this many days, because from here the return plan starts changing the weights and a wrong answer
   * stops being free.
   */
  askAgainDays: 8,
  /** Tiers by days away (From–To inclusive), first match wins. */
  tiers: [
    { id: 'deload', maxDays: 7, loadPct: 1, volume: 1, weeks: 0, tmPct: null },
    { id: 'week90', maxDays: 14, loadPct: 0.9, volume: 0.7, weeks: 1, tmPct: null },
    { id: 'week85', maxDays: 20, loadPct: 0.85, volume: 0.7, weeks: 1, tmPct: null },
    { id: 'reentry2', maxDays: 28, loadPct: 0.775, volume: 0.7, weeks: 2, tmPct: null },
    { id: 'reset', maxDays: Infinity, loadPct: 0.85, volume: 0.7, weeks: 2, tmPct: 0.9 },
  ],
  /**
   * PB-9.2 (Story 20, owner-approved 2026-12-01): a break of `minDays`+ days counts as the deload when
   * the next scheduled deload comes within `withinWeeks` training weeks of coming back. Philip asks first
   * (his pick: skip). On skip only the lifts whose + sets since coming back hit get the TM step.
   */
  deloadSkip: { minDays: 5, withinWeeks: 3 },
} as const;

/**
 * PB-4.9 (Story 20, owner-approved 2026-12-01): muscle priorities. Direct hard sets a week per muscle;
 * main-lift work sets count toward their muscle (squat quads, bench chest, RDL hamstrings/glutes, OHP
 * shoulders); incline work counts for upper chest and chest. Grow = today's menu unchanged. Grow more:
 * 14–18 sets, at least twice a week, freed slots first, then extra sets (≤ 5 a slot, ≤ 10 a muscle a
 * session). Maintain: 4–6 sets with heavy loads; slots above the floor are freed (a kept slot never goes
 * under 2 sets). Every set stays at 1–2 RIR. Within the session budget. `practice` (volume ranges `research`)
 * Story 21 (owner-approved 2026-12-01): weekly = per calendar week at his days a week; no fixed number of
 * exercises: days fill up to his lifting minutes only toward the aims, with another exercise (extra slots)
 * once a slot has `maxSlotSets`; `maxPerSession` hard sets a muscle a session; Maintain raised to its floor.
 */
export const PB_FOCUS = {
  /**
   * D-066 (PB-4.9 update): the overhead press counts half a set toward shoulders. "Shoulders" here is the side
   * delt (every exercise in its pool is a lateral raise); pressing trains mostly the front delt, so counting the
   * press in full let four OHP sets stand in for side-delt work the plan never added. Fractional counting of
   * indirect work is `research` (Pelland et al. 2024, the half-set count); squat, bench and RDL stay whole.
   */
  pressShare: 0.5,
  growMore: { min: 14, max: 18, minDays: 2 },
  grow: { min: 10, max: 12 },
  maintain: { min: 4, max: 6 },
  slotSets: 4,
  maxSlotSets: 5,
  minSlotSets: 2,
  maxPerSession: 10,
  rir: { min: 1, max: 2 },
} as const;

/**
 * Story 24 (D-047). PB-5.6 rest by exercise type (s): compound accessories (presses, rows, pulldowns,
 * lunges, hinges), isolation, and calves/core. Main lifts keep the wave's rest. `research` for >60 s
 * (Singer et al. 2024), the split `practice`.
 * PB-4.10 hard sets: a work set counts as hard only within `dropReps` of the exercise's first work set.
 * After a drop-off Philip adds `restAddSec` next time; after `setCutAfter` drop-offs in a row, one set
 * fewer (never under `PB_FOCUS.minSlotSets`). `practice`
 */
export const PB_REST = { compound: 120, isolation: 90, short: 60 } as const;
export const PB_HARD = { dropReps: 3, restAddSec: 30, setCutAfter: 2 } as const;
/**
 * PB-5.7 supersets: neighbouring accessories with no shared prime movers or grip run as pairs, one rest per
 * round (the longer of the two). Never the main lifts, never knee- or hip-dominant work. A pair is split for
 * the rest of the cycle when the first exercise loses more than `splitReps` reps from round 1 to round 2.
 * `research` (Iversen et al. 2021, Sports Med, "No time to lift?"); the split rule `practice`.
 */
export const PB_SUPERSET = { splitReps: 2 } as const;

/**
 * PB-5.8 time fit (Story 32, D-055). "How long do you have?" trims today's session to the minutes he picks,
 * measured at his own pace: `pace` = median of (last done set − start) ÷ Philip's estimate over his last
 * `paceWindow` done sessions (at least `paceMinSessions`), clamped to [`paceMin`, `paceMax`]. Trim order: the
 * main lift is never cut; accessories for Maintain muscles go first, then Grow, then Grow more, each cut to
 * `minAccSets` sets before the exercise is dropped. "Low battery" = `lowBatteryMin` minutes with the main lift
 * and `lowBatteryAcc` accessory (his top Focus muscle).
 * `research` for the minimum dose: a third of the usual volume holds strength and muscle for weeks, and
 * showing up beats a perfect plan (Bickel et al. 2011, MSSE; Spiering et al. 2021, JSCR; Iversen et al. 2021,
 * Sports Med). The pace median and the trim order are `practice`.
 */
export const PB_FIT = {
  choices: [30, 45, 60, 90],
  minAccSets: 2,
  lowBatteryMin: 35,
  lowBatteryAcc: 1,
  paceWindow: 10,
  paceMinSessions: 3,
  paceMin: 0.8,
  paceMax: 2,
} as const;

/**
 * PB-7.4 in the workout (Story 32): pain logged on the same exercise in `painHits` of its last `painWindow`
 * sessions → a plain line before the next one: swap it (accessories) or keep the load easy, and see a
 * physiotherapist if it keeps coming. `practice` (the counts); the referral is PB-7.4.
 */
export const PB_PAIN = { painWindow: 3, painHits: 2 } as const;

/**
 * PB-4.17 (D-066, pending owner approval in review): the training max catches up with measured strength.
 * The cycle step (PB-4.15) moves a TM at most about 2.5 % a cycle, and nothing else in the app raised one:
 * the day review only proposed cuts, so a TM set low (or held by a break) stayed low for months.
 * After a session, Philip proposes a higher TM when measured sets say he is stronger than it assumes.
 * - Evidence: main-lift work sets of the lift's normal exercise done at their full reps, in the last
 *   `windowDays` days (after the latest break), read with his logged RIR (`e1rmLogged`, a "5+" as the
 *   floor it is) or, for a + set he beat without an answer, as taken to failure. Sets without his answer
 *   are left out: an estimate from the order only returns the TM it was built from. Deloads, a main lift
 *   done after other work, pain and a "too heavy" or "out of breath" flag never count.
 * - Conservative on purpose: it needs `minSessions` sessions and reads the weaker of the two best, so one
 *   good day cannot move it; the new TM is `PB_WAVE.tmShare` of that, rounded down; one proposal moves a
 *   TM at most `maxRaisePct` %, and never by less than `minGapKg` (one PB-4.15 step). Imported history and
 *   entered PRs are not evidence: a best from months ago says nothing about today.
 * - Regaining (PB-4.18): strength he had and lost comes back faster than new strength is built. While the
 *   TM sits under `PB_WAVE.tmShare` of a tested 1RM from the last `peakDays` days (imported or entered), one
 *   proposal may move it `regainRaisePct` % instead. The peak only lifts the cap: the measured sets still
 *   decide how far it goes, so an old PR alone never sets a TM.
 * - Only ever proposed, on the day review, and applied on his OK (an `adjust` row that keeps the bank).
 * `practice` (coaching defaults; the e1RM method is PB-8.1's)
 */
export const PB_TM_EVIDENCE = { windowDays: 42, minSessions: 2, maxRaisePct: 5, minGapKg: 2.5, regainRaisePct: 7.5, peakDays: 365 } as const;

/** PB-8: loads, e1RM and plausibility. */
export const PB_LOADS = {
  /** PB-8.6 (Story 23): another machine starts at this share of the usual load; its ratio stays inside `machineRatio`. */
  machineStart: 0.8,
  machineRatio: [0.25, 4],
  /** PB-8.1: sets count for e1RM only when reps + RIR is at most this. */
  e1rmMaxRepsPlusRir: 12,
  /** Story 21 (PB-8.1): besides + and top sets, work sets ordered at this RIR or closer to failure count on the charts. */
  chartMaxRir: 3,
  /**
   * Story 30 (PB-8.1 update, D-053): a logged RIR on a set after earlier straight sets at the same load is read
   * as a fresh set would be: + `PB_EFFORT.fatiguePerSet` per earlier set, at most this many reps (practice).
   */
  e1rmFatigueCap: 3,
  /**
   * Story 31 (D-054): earlier straight sets count as "the same load" within this share. Not a training number:
   * a gym in lb shows one bar as 72.2 or 72.7 kg after rounding, and an exact match missed the fatigue.
   */
  sameLoadShare: 0.025,
  /** PB-8.4 step 4: "too heavy" = the load for +2 RIR; "too easy" = −2 RIR. */
  pushbackRir: 2,
  /** RIR a set is assumed to have had when the lifter fell short of the order. */
  shortSetRir: 0,
  /**
   * PB-8.4: the ratio table below is the share of the anchor lift's TM an accessory starts at, aimed at
   * 2–3 RIR around 10 reps. As an e1RM: start × (1 + startEffort ÷ 30).
   */
  startEffort: 12.5,
  /** Outer sanity band around the ratio-table e1RM. An own e1RM above `high` is ignored (likely a logging error). */
  ratioBand: { low: 0.5, high: 1.75 },
  /** Inside the band: a shown load within this share of the anchored load passes. */
  tolerance: 0.15,
  /** PB-8.4 step 3: per-hand cap as a share of body weight, by kind of dumbbell lift. */
  bwCapPerHand: { lowerUnilateral: 0.4, upperCompound: 0.5, isolation: 0.3 },
  /** PB-8.2: the combined strength date needs this many sessions per Big-4 lift. */
  minSessionsForDate: 3,
  /** PB-8.2: the trend uses up to this many recent sessions. */
  trendSessions: 6,
  /** PB-8.5: a change smaller than this (days) "barely moves it". */
  barelyDays: 3,
  /** Exercise card status: within this share of the plan = on track. */
  onTrackBand: 0.03,
} as const;

/**
 * PB-8.7 (Story 31, D-054): the Strength chart's record line. Every number is cited (owner asked for research,
 * not common practice, 2026-12-20). The line starts at his entered PR and is stepped weekly by a modelled gain;
 * hard sets can lift it, and it only drops for a named reason.
 */
export const PB_STRENGTH = {
  /**
   * % 1RM gained over the first year of training. Latella et al. 2024, Sports Med 54:753-774 (longitudinal
   * powerlifting data): about 7.5-12.5 % in the first year; midpoint. `research`.
   */
  yearOneGainPct: 10,
  /**
   * % a year after the first year. Same source: about 20 % after 10 years, so (20 - 10) / 9 years. The even
   * spread across years 2-10 is a simplification of their curve. `research` + simplification.
   */
  laterGainPctPerYear: 1.1,
  /**
   * Story 37: the yearly ratio that decays `yearOneGainPct` so the cumulative gain still reaches about 20 %
   * by year ten (the same Latella 2024 figures the two rates above come from). Replaces the cliff at twelve
   * months. `research`-anchored fit, not a published constant.
   */
  decayPerYear: 0.5,
  /**
   * Energy balance does not change the rate: Murphy & Koehler 2022, Scand J Med Sci Sports 32:20-36 (a deficit
   * impaired lean-mass but not strength gains, ES -0.31, n.s.); surplus size did not change 1RM gains in
   * resistance-trained lifters (Sports Med Open 2023, doi 10.1186/s40798-023-00651-y). `research`.
   */
  energyMultiplier: 1,
  /**
   * Day-to-day noise of a strength estimate, %: test-retest CV of RIR-based loads 2.7-6.2 % in deadlift and
   * bench (J Strength Cond Res 2022, 36:2696-2700). A one-session jump above this waits for a second session;
   * two sessions this far below the line lower it. `research`.
   */
  noisePct: 5,
  /** A jump above `noisePct` is confirmed by another session within this many days. */
  confirmDays: 21,
  /**
   * Only hard sets are evidence: logged RIR at or below this, or a + set. Lifters under-predict reps to failure
   * by about 1 rep, more so far from failure (Halperin et al. 2022, Sports Med 52:377-390). `research`.
   */
  evidenceMaxRir: 2,
  /**
   * Detraining: strength held for up to 3 weeks, then fell (mean -14.5 % over a mean 7.2 weeks).
   * McMaster et al. 2013, Sports Med 43:367-384. `research`.
   */
  detrainAfterDays: 21,
  detrainPctPerWeek: 2,
  /**
   * A logged RIR this many reps harder than ordered reads as a possible slip: it saves, Philip asks, and it is no
   * evidence until another session agrees. Halperin et al. 2022 (between-lifter SD about 1.45 reps), so 4 reps is
   * well outside normal error. `research`-based threshold.
   */
  slipRirGap: 4,
} as const;

/** Story 31 (PB-8.7): the YMD's day number (UTC, so no time-zone drift). */
const dayNo = (ymd: string): number => {
  const [y = 1970, m = 1, d = 1] = ymd.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
};

/**
 * Story 31 (D-054): years of lifting on `date`. From `trainingStart` when he gave one; else the old band answer
 * (`trainingYears`) plus the time since `since` (the setup PR date) when known. Null when never answered.
 */
export function trainingYearsOn(
  p: { trainingStart?: string | null; trainingYears?: number | null } | null | undefined,
  date: string,
  since?: string | null,
): number | null {
  if (!p) return null;
  if (p.trainingStart) return Math.max(0, (dayNo(date) - dayNo(p.trainingStart)) / 365.25);
  if (p.trainingYears === null || p.trainingYears === undefined || !Number.isFinite(p.trainingYears)) return null;
  const extra = since ? Math.max(0, (dayNo(date) - dayNo(since)) / 365.25) : 0;
  return p.trainingYears + extra;
}

/** Story 31 (D-054): his years of lifting today, for every PB-2.3 reader (start date first, else the old answer). */
export const profileYears = (p: { trainingStart?: string | null; trainingYears?: number | null } | null | undefined, today: string = todayYmd()): number | null =>
  trainingYearsOn(p, today);

/**
 * Story 31 (PB-8.7), corrected in Story 37 (owner approved 2026-12-25): % 1RM gained in one fully trained
 * week at this training age. Latella 2024 reports a curve; the first version flattened it into a cliff at
 * twelve months plus an even spread across years 2-10, so a lifter at thirteen months dropped from the
 * year-one rate to the year-ten rate overnight. This decays smoothly instead, anchored on the same two
 * published figures: about 10 % over year one, about 20 % cumulative by year ten. `decayPerYear` 0.5 is
 * the ratio that makes those two agree (10 x (1 - 0.5^10) / (1 - 0.5) = 20.0).
 * Null years (never answered) keep the later-year rate, as before.
 */
export function weeklyGainPct(years: number | null): number {
  if (years === null) return (PB_STRENGTH.laterGainPctPerYear / 52) * PB_STRENGTH.energyMultiplier;
  const decayed = PB_STRENGTH.yearOneGainPct * Math.pow(PB_STRENGTH.decayPerYear, Math.max(0, years));
  // Floored at the long-run rate: the decay removes the cliff without modelling anyone slower than the
  // shipped rate did. Past about year 3.2 the floor is what applies.
  return (Math.max(decayed, PB_STRENGTH.laterGainPctPerYear) / 52) * PB_STRENGTH.energyMultiplier;
}

/** PB-8.1: Epley with RIR. Null when the set doesn't qualify (reps + RIR above the cutoff, or no reps). */
export function e1rmEpley(kg: number, reps: number, rir = 0): number | null {
  if (!(kg > 0) || !(reps >= 1)) return null;
  const effort = reps + Math.max(0, rir);
  if (effort > PB_LOADS.e1rmMaxRepsPlusRir) return null;
  return kg * (1 + effort / 30);
}

/**
 * Story 30 (PB-8.1 update, D-053): e1RM of a set with his logged RIR, after `setsBefore` earlier straight sets at
 * that load. The cutoff is checked on the raw reps + RIR (what he did); the fatigue the earlier sets left is then
 * added back (`PB_EFFORT.fatiguePerSet` each, at most `PB_LOADS.e1rmFatigueCap`). Null when the set doesn't qualify.
 */
export function e1rmLogged(kg: number, reps: number, rir: number, setsBefore: number): number | null {
  if (e1rmEpley(kg, reps, rir) === null) return null;
  const fatigue = Math.min(PB_LOADS.e1rmFatigueCap, PB_EFFORT.fatiguePerSet * Math.max(0, setsBefore));
  return kg * (1 + (reps + Math.max(0, rir) + fatigue) / 30);
}

/** Story 30 (PB-8.1 update): a logged "5" means five or more, so its e1RM is a lower bound. */
export const isLowerBoundRir = (rir: number): boolean => rir >= PB_EFFORT.maxRir;

/** PB-8.4 step 2: the load for these reps + RIR from an e1RM (inverse Epley). */
export const loadForEffort = (e1rm: number, reps: number, rir: number): number => e1rm / (1 + (reps + Math.max(0, rir)) / 30);

/**
 * PB-8.4: starting ratios (share of the anchor lift's TM, per hand for dumbbells, per stack for cables
 * and machines). Philip's coaching defaults (practice), deliberately conservative. `bw` = body weight.
 */
export const ACCESSORY_RATIOS = {
  // Day 1: quads, hamstrings, core
  'bulgarian-split-squat': ['squat', 0.12],
  'hack-squat': ['squat', 0.5],
  'single-leg-leg-press': ['squat', 0.5],
  'leg-press': ['squat', 1.2],
  'pendulum-squat': ['squat', 0.5],
  'ffe-reverse-lunge': ['squat', 0.12],
  'walking-lunge': ['squat', 0.12],
  'goblet-squat': ['squat', 0.18],
  'heel-raised-db-squat': ['squat', 0.12],
  'belt-squat': ['squat', 0.6],
  'lying-leg-curl': ['rdl', 0.25],
  'seated-leg-curl': ['rdl', 0.25],
  'single-leg-seated-curl': ['rdl', 0.125],
  'single-leg-leg-curl': ['rdl', 0.125],
  'cable-crunch': ['bw', 0.4],
  'machine-crunch': ['bw', 0.4],
  'pallof-press': ['bw', 0.12],
  // Day 2: rows, chest, rear delts, triceps
  'cs-db-row': ['bench', 0.25],
  'seal-row': ['bench', 0.5],
  'cs-tbar-row': ['bench', 0.5],
  'seated-cable-row': ['bench', 0.6],
  'machine-row': ['bench', 0.6],
  'wide-cable-row': ['bench', 0.5],
  'barbell-row': ['bench', 0.6],
  'pendlay-row': ['bench', 0.6],
  'tbar-row': ['bench', 0.5],
  'single-arm-db-row': ['bench', 0.3],
  'single-arm-cable-row': ['bench', 0.3],
  'meadows-row': ['bench', 0.3],
  'incline-db-press': ['bench', 0.28],
  'incline-bb-press': ['bench', 0.65],
  'incline-machine-press': ['bench', 0.6],
  'machine-chest-press': ['bench', 0.6],
  'db-bench-press': ['bench', 0.3],
  'close-grip-bench': ['bench', 0.65],
  'db-fly': ['bench', 0.12],
  'cable-fly': ['bench', 0.1],
  'low-to-high-cable-fly': ['bench', 0.08],
  'pec-deck': ['bench', 0.4],
  'face-pull': ['bench', 0.25],
  'cable-rear-delt-fly': ['bench', 0.08],
  'rear-delt-fly': ['bench', 0.07],
  'reverse-pec-deck': ['bench', 0.3],
  'prone-y-raise': ['bench', 0.03],
  'triceps-pushdown': ['bench', 0.3],
  'overhead-cable-extension': ['bench', 0.25],
  'db-kickback': ['bench', 0.08],
  // Day 3: glutes, low back, single leg, calves, core
  'hip-thrust': ['rdl', 0.8],
  'bb-glute-bridge': ['rdl', 0.8],
  'machine-glute-bridge': ['rdl', 0.8],
  'db-hip-thrust': ['rdl', 0.3],
  'back-extension': ['rdl', 0.1],
  'reverse-hyper': ['rdl', 0.25],
  'good-morning': ['rdl', 0.4],
  'ssb-good-morning': ['rdl', 0.4],
  'cable-pull-through': ['rdl', 0.25],
  'kb-swing': ['rdl', 0.2],
  'reverse-lunge': ['squat', 0.12],
  'split-squat': ['squat', 0.12],
  'step-up': ['squat', 0.12],
  'single-leg-rdl': ['rdl', 0.15],
  'b-stance-rdl': ['rdl', 0.2],
  'cable-sl-rdl': ['rdl', 0.15],
  'db-reverse-lunge': ['squat', 0.12],
  'deficit-reverse-lunge': ['squat', 0.1],
  'lateral-lunge': ['squat', 0.1],
  'standing-calf-raise': ['squat', 0.6],
  'leg-press-calf-raise': ['squat', 0.8],
  'smith-calf-raise': ['squat', 0.6],
  'seated-calf-raise': ['squat', 0.35],
  'single-leg-db-calf-raise': ['squat', 0.12],
  'weighted-plank': ['bw', 0.15],
  'tempo-calf-raise': ['squat', 0.5],
  'single-leg-calf-raise': ['squat', 0.12],
  'donkey-calf-raise': ['squat', 0.6],
  // Day 4: vertical pull, side delts, biceps
  'assisted-pull-up': ['bw', 0.3],
  'lat-pulldown': ['bw', 0.6],
  'single-arm-pulldown': ['bw', 0.3],
  'machine-pulldown': ['bw', 0.6],
  'close-grip-pulldown': ['bw', 0.65],
  'neutral-pulldown': ['bw', 0.6],
  'single-arm-cable-pulldown': ['bw', 0.3],
  'machine-high-row': ['bw', 0.6],
  'db-lateral-raise': ['ohp', 0.18],
  'cable-lateral-raise': ['ohp', 0.1],
  'machine-lateral-raise': ['ohp', 0.4],
  'cable-y-raise': ['ohp', 0.08],
  'lean-away-lateral-raise': ['ohp', 0.1],
  'btb-cable-lateral-raise': ['ohp', 0.08],
  'seated-db-lateral-raise': ['ohp', 0.16],
  'db-curl': ['ohp', 0.25],
  'cable-curl': ['ohp', 0.5],
  'ez-curl': ['ohp', 0.6],
  'preacher-curl': ['ohp', 0.5],
  'hammer-curl': ['ohp', 0.28],
  'rope-hammer-curl': ['ohp', 0.5],
  'cross-body-hammer-curl': ['ohp', 0.28],
  'incline-db-curl': ['ohp', 0.2],
  'bayesian-curl': ['ohp', 0.2],
  'spider-curl': ['ohp', 0.2],
} as const satisfies Record<string, readonly ['squat' | 'bench' | 'rdl' | 'ohp' | 'bw', number]>;

