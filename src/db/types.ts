/** Persistent data types. All nutrition values are metric (grams, kcal); training loads in kg. */
import type { CustomExercise } from '../lib/training/custom';
import type { CycleBreak } from '../lib/training/breaks';
import type { DeloadCall } from '../lib/training/deload';
import type { FocusSetting } from '../lib/training/focusSlots';
import type { Prescribed, SessionSlot } from '../lib/training/session';
import type { Block, Day, LiftId, Phase, TmReason, Week } from '../lib/training/program';
import type { CheckinFlag } from '../lib/training/checkin';
import type { PlateUnit } from '../lib/training/plates';
import type { LeverRanges } from '../lib/goal/proposal';

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export const MEALS: readonly Meal[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export type Sex = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'veryActive';
export type Goal = 'lose' | 'maintain' | 'gain';

/** Local calendar date, YYYY-MM-DD. Never derived from UTC. */
export type YMD = string;

export interface Macros {
  calories: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
}

export interface UnitPrefs {
  weight: 'kg' | 'lb';
  height: 'cm' | 'in';
}

export interface Profile {
  id: 'me';
  sex: Sex | null;
  birthDate: YMD | null;
  heightCm: number | null;
  weightKg: number | null;
  /** Optional body-fat percentage (3–60). When set, resting energy uses Katch–McArdle. Added in DB v2. */
  bodyFatPct: number | null;
  activityLevel: ActivityLevel | null;
  trainingDaysPerWeek: number | null;
  goal: Goal | null;
  targetWeightKg: number | null;
  /** Signed: negative = loss per week, positive = gain per week. */
  weeklyRateKg: number | null;
  /** Long-term body-fat % target (Story 5, DB v4). Checked against BODY_FAT_TARGET in lib/targets.ts. */
  targetBodyFatPct: number | null;
  unitPrefs: UnitPrefs;
  locale: string;
  /** Stored only on this device. Never exported unless the user opts in. */
  geminiKey: string | null;
  geminiModel: string | null;
  adherenceEnabled: boolean;
  /** Story 11: the day body fat was last entered (BF has no history; a goal check needs its age). Optional. */
  bodyFatDate?: YMD | null;
  /** Story 16 (PB-2.3): years of consistent lifting, asked once (sets the bulk pace). Absent/null = not asked. */
  trainingYears?: number | null;
  /** Story 31 (D-054): when he started lifting ("When did you start lifting?"). Optional; old answers keep trainingYears. */
  trainingStart?: YMD | null;
}

export type TargetMethod = 'calculated' | 'manual';
/** 0 = Sunday … 6 = Saturday (matches Date#getDay). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;
/** ISO weekday: 1 = Monday … 7 = Sunday. */
export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface TargetPlan extends Macros {
  id?: number;
  effectiveFrom: YMD;
  method: TargetMethod;
  /** Inputs used by the calculator (null for manual plans). */
  inputsSnapshot: Record<string, unknown> | null;
  /** Optional weekly planning: per-weekday targets that replace the base values. */
  weekdayOverrides?: Partial<Record<Weekday, Macros>> | null;
  createdAt: number;
}

export type FoodSource = 'manual' | 'photo' | 'saved';

export interface EstimateItem extends Macros {
  name: string;
  description: string;
  grams: number | null;
  confidence: 'low' | 'medium' | 'high';
}

export interface FoodEstimate {
  provider: 'gemini' | 'claude-handoff';
  model: string;
  items: EstimateItem[];
  /** Values as returned by the AI for this entry, before user edits. */
  originalValues: Macros & { name: string; grams: number | null };
  analyzedAt: number;
}

export interface FoodEntry extends Macros {
  id: string;
  date: YMD;
  meal: Meal;
  name: string;
  grams: number | null;
  source: FoodSource;
  savedFoodId: string | null;
  estimate: FoodEstimate | null;
  createdAt: number;
  updatedAt: number;
}

export interface SavedFood extends Macros {
  id: string;
  name: string;
  grams: number | null;
  useCount: number;
  lastUsedAt: number | null;
  favorite: boolean;
  createdAt: number;
}

/** One body-weight reading per local date (DB v2). Logging again for a date overwrites it. */
/**
 * Story 39 (S-B1): the body-import receipt, kept in `meta` under `bodyImport` and now carried in the
 * backup. Which days an import wrote, the weigh-ins it wrote over (so Remove can put them back), and
 * the bulk and cut blocks his headers marked -- a stored weigh-in carries no phase, so the blocks exist
 * only here and a restore without them lost them.
 */
export interface BodyImportReceipt {
  at: number;
  dates: YMD[];
  replaced?: WeightEntry[];
  blocks: BodyImportBlock[];
  /**
   * Story 39 (S-A5): the `updatedAt` each day was written with, so a day he weighed in on again
   * afterwards can be told from one the import still owns. Receipts written before Story 39 have none;
   * there the import's own `at` is the best line available.
   */
  wrote?: { date: YMD; updatedAt: number }[];
}

/** One bulk or cut span a paste's headers marked. */
export interface BodyImportBlock {
  phase: 'gain' | 'lose' | null;
  from: YMD;
  to: YMD;
  weeks: number;
  kg: number;
  kgPerWeek: number;
  bodyFat: number | null;
  muscle: number | null;
  rows: number;
}

export interface WeightEntry {
  date: YMD;
  weightKg: number;
  createdAt: number;
  updatedAt: number;
  /** Story 24 (optional): waist at the navel and shoulder circumference, cm. */
  waistCm?: number;
  shoulderCm?: number;
  /** Story 35 (optional): body fat % for this weigh-in, and how it was read. */
  bodyFatPct?: number;
  bodyFatSource?: BodyFatSource;
  /** Story 35 (optional): the rest of the tape, cm. */
  chestCm?: number;
  upperArmCm?: number;
  thighCm?: number;
  /**
   * Story 36 (optional): what a body-composition scale reads beside weight and body fat. Stored and
   * shown, never fed to a plan: `targets.ts` keeps Katch-McArdle, so the scale's own BMR and body age
   * are reference, not inputs.
   */
  musclePct?: number;
  bmrKcal?: number;
  bodyAge?: number;
  visceralLevel?: number;
}

/**
 * Story 35: where a body-fat reading came from. Readings are only averaged against others from the
 * same source, because a scale and a DEXA scan do not measure the same thing.
 */
export type BodyFatSource = 'scale' | 'calipers' | 'dexa' | 'guess';
export const BODY_FAT_SOURCES: readonly BodyFatSource[] = ['scale', 'calipers', 'dexa', 'guess'];

/** Story 24: accepted tape measurements (cm). Waist, shoulders and chest share this range. */
export const MEASURE_CM = { min: 30, max: 250 } as const;
/** Story 35: the narrower tape sites (cm). */
export const ARM_CM = { min: 15, max: 80 } as const;
export const THIGH_CM = { min: 30, max: 120 } as const;

/** Story 35: every tape field on a weigh-in, with the range each one accepts. */
export const TAPE_FIELDS = [
  { key: 'shoulderCm', range: MEASURE_CM },
  { key: 'chestCm', range: MEASURE_CM },
  { key: 'waistCm', range: MEASURE_CM },
  { key: 'upperArmCm', range: ARM_CM },
  { key: 'thighCm', range: THIGH_CM },
] as const;
export type TapeKey = (typeof TAPE_FIELDS)[number]['key'];

/** Story 36: the ranges the scale's own readings accept. */
export const MUSCLE_PCT = { min: 10, max: 60 } as const;
export const BMR_KCAL = { min: 800, max: 4000 } as const;
export const BODY_AGE = { min: 10, max: 99 } as const;
export const VISCERAL_LEVEL = { min: 1, max: 30 } as const;

/**
 * Story 36: every scale reading on a weigh-in, with the range each one accepts. The one list the
 * form, the Body panel, the backup validator and the import iterate - as TAPE_FIELDS is for the tape.
 */
export const SCALE_FIELDS = [
  { key: 'musclePct', range: MUSCLE_PCT },
  { key: 'bmrKcal', range: BMR_KCAL },
  { key: 'bodyAge', range: BODY_AGE },
  { key: 'visceralLevel', range: VISCERAL_LEVEL },
] as const;
export type ScaleKey = (typeof SCALE_FIELDS)[number]['key'];

/** One food inside a saved meal. Values are for `grams` (when known). */
export interface SavedMealItem extends Macros {
  name: string;
  grams: number | null;
}

/** A named, reusable combination of foods ("Usual breakfast"). DB v3 (Story 3). */
export interface SavedMeal {
  id: string;
  name: string;
  items: SavedMealItem[];
  useCount: number;
  lastUsedAt: number | null;
  createdAt: number;
  updatedAt: number;
  /**
   * OBS-A0308B: the meal this saved meal is "every day" for (e.g. breakfast). The meal log then offers
   * it on any day that meal is still empty; logging still goes through the review sheet for small
   * adjustments. Optional, non-indexed: no Dexie version bump; at most one per meal.
   */
  everyday?: Meal | null;
}

export interface MetaRow {
  key: string;
  value: unknown;
}

/* ---------------- Training (Story 5, DB v4) ---------------- */

/** The single training program row. Loads are in kg; units only change display and rounding. */
/**
 * Story 12: the owner's time. Strength minutes exclude cardio and stretching; cardio minutes are the most
 * he'll walk after a session. Days a week = the number of training weekdays (`trainingDays`, 3–5).
 */
export interface TrainingAvailability {
  strengthMin: number;
  cardioMin: number;
}

export interface TrainingProgram {
  id: 'me';
  startedAt: number;
  /** Empty bar (kg), plate unit and the plate sizes available, in that unit. */
  bar: { barKg: number; plateUnit: PlateUnit; plates: number[] };
  /** Unit for dumbbells and machine stacks (rounding and increments). */
  weightUnit: PlateUnit;
  unavailableEquipment: string[];
  /** 1-based cycle in progress; 0 = set up but the first cycle hasn't started (briefing pending). */
  currentCycle: number;
  /** Training weekdays for the projected calendar (Story 6 §3.1), 1 = Mon … 7 = Sun. Absent = Philip's pick. */
  trainingDays?: IsoWeekday[];
  /** Story 12: what the owner can give each session (minutes). Absent = 60 min of lifting, the phase's cardio. */
  availability?: TrainingAvailability;
  /** Story 12 update: more carbs on training days, fewer on rest days, same week (absent = on). */
  carbDays?: boolean;
  /** Story 7 (OBS-F52773): the owner's exercise order per program day ('1'–'4'); main lift always first. */
  dayOrder?: Partial<Record<string, SessionSlot[]>>;
  /** Story 7 (OBS-3DB146): one-off accessory orders Philip's report set for the next time an exercise comes up. */
  nextOverrides?: AccessoryOverride[];
  /** Story 10 (OBS-E19B38): the owner's treadmill and what its speed number means. Absent = the owner's unit. */
  treadmill?: Treadmill;
  /** Story 17 (OBS-F17324): training weekdays for one calendar week only (a moved workout). Ignored outside that week. */
  weekDays?: WeekDays;
  /** Story 17 (OBS-4DC2DF): the order the four program days run in each week ("from now on"). Absent = 1, 2, 3, 4. */
  dayRotation?: (1 | 2 | 3 | 4)[];
  /** Story 17 (OBS-4DC2DF): a day order for one program week of one cycle ("this week only"). */
  weekSwap?: { cycle: number; week: 1 | 2 | 3 | 4; order: (1 | 2 | 3 | 4)[] };
  /** Story 19 (OBS-51786D): the owner's own exercises, offered in their menu row. */
  customExercises?: CustomExercise[];
  /** Story 20 (PB-4.9): muscle priorities and the menu changes they made (optional; backups stay schemaVersion 1). */
  focus?: FocusSetting;
  /** Story 23: the gyms he trains at (local only, in backups). Absent = one unnamed gym. */
  gyms?: Gym[];
  /** Story 23: the gym of his last workout (the gym chip's default). */
  gymId?: string;
  /** Story 23: machines he picked with "Different machine" (photos live in `meta`, `machinePhoto:<id>`). */
  machines?: Machine[];
  /** Story 23: the machine he last used for an exercise at a gym, keyed `<gymId>|<exerciseId>`. */
  machineLast?: Record<string, string>;
  /** Story 28 (D-051): 'own' = he builds each workout himself ("My own menu"). Absent = Philip's plan. */
  mode?: 'own';
  /** Story 29 (D-052, item 12): false = let the screen lock during workouts. Absent = keep it on. */
  keepScreenOn?: boolean;
  /** Story 31 (D-054, PB-8.7): PRs he did and logged (Progress › Strength › Log a PR). Records only; never the TM. */
  loggedPrs?: LoggedPr[];
  createdAt: number;
  updatedAt: number;
}

/** Story 31 (PB-8.7): one PR he did himself. `oneRmKg` = kg for 1 rep, else Epley from kg × reps (as setup does). */
export interface LoggedPr {
  id: string;
  date: YMD;
  lift: LiftId;
  kg: number;
  reps: number;
  oneRmKg: number;
  createdAt: number;
}

/** Story 23: a gym. `plateUnit` overrides the program's plate unit there (absent = the program's). */
export interface Gym {
  id: string;
  name: string;
  plateUnit?: PlateUnit;
}

/**
 * Story 23: a machine (or any piece of kit) other than his usual one. `ratios[exerciseId]` = this machine's
 * load ÷ his usual load for the same effort, set by the calibration set (PB-8.6). A machine can stand in
 * several gyms (same model): `gymIds`.
 */
export interface Machine {
  id: string;
  name: string;
  gymIds: string[];
  exerciseIds: string[];
  ratios: Record<string, number>;
  /** A photo is stored for it. */
  photo?: boolean;
  createdAt: number;
}

/** Story 17: this calendar week's training weekdays (Monday-start `weekStart`). */
export interface WeekDays {
  weekStart: YMD;
  days: IsoWeekday[];
}

/** The owner's treadmill (Story 10). `level` dials map linearly from minMph (level 1) to maxMph (maxLevel). */
export interface Treadmill {
  /** Brand and model as the owner typed it ('' = not named). */
  name: string;
  scale: 'mph' | 'kmh' | 'level';
  maxLevel?: number;
  minMph?: number;
  maxMph?: number;
  /** Philip estimated it (Gemini), or the owner set it. */
  source: 'philip' | 'me';
  /** Story 17 (OBS-A4F4B9): what the incline number means: already % (most machines), or a level 1–N up to `maxPct`. */
  incline?: { scale: 'pct' | 'level'; maxLevel?: number; maxPct?: number };
  /**
   * Story 33 (OBS-AEAF05): measured on the machine itself, so its speed stops being a guess. The ratio
   * multiplies whatever the dial model projects. From one walk: the distance its own display showed over
   * the minutes walked.
   */
  calibration?: { speedRatio: number; measuredMph: number; fromMph: number; at: YMD };
}

/** Append-only TM history. The TM for a cycle is the latest row with effectiveCycle ≤ that cycle. */
export interface TmRecord {
  id?: number;
  lift: LiftId;
  tmKg: number;
  effectiveCycle: number;
  reason: TmReason;
  createdAt: number;
  /**
   * Story 37: earnings carried to the next cycle, in kg of training max (PB_PROGRESS). A cycle can earn a
   * part of a step and write a row at the same weight to keep it; the newest row for a lift holds the bank.
   * Absent on every row written before Story 37, which reads as an empty bank.
   */
  bankKg?: number;
}

export interface CycleGoalSnapshot {
  startWeightKg: number;
  startBfPct: number | null;
  endWeightKg: number;
  weeklyRatePct: number;
  bfLinePct: number | null;
  source: 'philip' | 'user';
  /** The target plan written when the cycle started, if any. */
  targetPlanId: number | null;
  /** Story 12: planned length in weeks and the goal date (deadline). Absent = the 4-week cycle (older goals). */
  weeks?: number;
  deadline?: YMD;
}

/** A started cycle, with the phase, TMs and goal snapshotted at its start. */
export interface CycleRecord {
  index: number;
  block: Block;
  startedAt: number;
  phase: Phase;
  tms: Record<LiftId, number>;
  goal: CycleGoalSnapshot;
  /** Extra rest (s) for the rest of this cycle, accepted in a review. */
  restBonusSec?: number;
  /** Story 11: the cardio finisher's planned minutes Philip set for this cycle (absent = the phase default). */
  cardioMin?: number;
  /** Story 11: the day (local YYYY-MM-DD) the goal was reached. */
  reachedAt?: YMD;
  /** Story 11: the cycle closed before its 16 sessions because the goal was reached (or a restart). */
  endedEarly?: { at: number; reason: 'goal-reached' | 'restart' };
  /** Story 19 (PB-9.1): time away logged or planned in this cycle, oldest first. */
  breaks?: CycleBreak[];
  /** Story 19: "No" was answered to "Were you away?" for the gap starting this day. */
  breakAskDismissed?: YMD;
  /** Story 20 (D-043): every gap start he answered "No" to (asked once per gap). */
  breakAskDismissedAll?: YMD[];
  /**
   * Story 39 (W-C1): gaps he has now said "No" to a second time, once they reached
   * `PB_BREAK.askAgainDays`. Kept apart from the first "No" so the second ask happens exactly once.
   */
  breakAskAgain?: YMD[];
  /** Story 20 (PB-9.2): his answer to "Skip the deload?" after a break. */
  deloadCall?: DeloadCall;
  /**
   * Story 25 (PB-4.11): the main-lift table this cycle uses. Absent = started before Story 25 (legacy loads,
   * honest RIR labels); 'phaseIn' = the block's first cycle on the corrected tables; 'full' after that.
   */
  effort?: 'phaseIn' | 'full';
}

/** What the owner actually did on one set. Never derived from the order unless he taps "As ordered". */
export interface ActualSet {
  order: number;
  kg: number | null;
  reps: number | null;
  done: boolean;
  pain: boolean;
  copiedFromOrder: boolean;
  /** Owner's check-in on this set (Nov 5 feedback). */
  flag?: CheckinFlag;
  /** What the owner told Philip about this set. */
  note?: string;
  /** Story 23: when he ticked it done (ms). Drives "When did you leave?". */
  doneAt?: number;
  /**
   * Story 25 (PB-4.12): reps he had left in the tank, as he logged it (0–5, 5 = five or more). Asked on the
   * last work set of each exercise. Absent = not logged (older logs too): never filled in from the order.
   */
  rir?: number;
  /**
   * Story 37 (PB-5.9): seconds still on the rest clock when he started this set anyway. Written when the
   * timer is stopped early, so "I skipped 40 s" is a fact rather than something inferred from tick times.
   * Absent on every set logged before Story 37, and on a rest he let run out.
   */
  restCutSec?: number;
}

export interface SessionExercise {
  slot: SessionSlot;
  exerciseId: string;
  swappedFrom: string | null;
  note: string;
  /** Philip's orders, frozen when the session was generated. Never edited. */
  prescription: Prescribed[];
  /** The owner's log. */
  actual: ActualSet[];
  /** The owner skipped this exercise today (its sets stay unlogged). */
  skipped?: boolean;
  /** Philip's original orders, kept when the owner OKs a mid-workout change. */
  originalPrescription?: Prescribed[];
  /** Story 16: when the note was last saved (ms; blur or Enter). Absent = never saved since Story 16. */
  noteSavedAt?: number;
  /**
   * Story 19 (OBS-87398C): done on a different machine today. Logged and shown, but it never feeds his
   * next orders, the load check, e1RM tracking or the projection (machine numbers aren't comparable).
   */
  otherMachine?: boolean;
  /** Story 19 (OBS-87398C): he confirmed a load heavier than ordered is real; the load check trusts it. */
  heavyOk?: boolean;
  /**
   * Story 33 (PB-4.14, OBS-31490F): this exercise's last work set was the calibration set, taken to the
   * real end. Set when the session is finished; it dates the next test and marks the set the gap is read
   * from. Its reps are a true-failure number, so they are his gauge being measured, not a miss.
   */
  rirTest?: boolean;
  /** Story 22 (OBS-C76DE3): he ended this exercise early ("Done for this one"); `originalPrescription` has the sets left. */
  endedEarly?: boolean;
  /**
   * Story 22 (OBS-E46BD9): this entry carries the rest of a slot's sets after a swap mid-exercise. The sets
   * done before the swap stay on the entry before it (same slot), under the exercise they were done on.
   */
  continues?: boolean;
  /**
   * Story 39 (W-B9): which part of a split slot this is. Swapping back and forth within one slot
   * (A to B to A to B) leaves parts that match on slot, exercise and `continues` alike, so an edit to
   * one landed in both. Written when a swap splits an exercise; absent on parts logged before Story 39
   * and on exercises that were never split, which still match the old way.
   */
  partId?: string;
  /** Story 23: the machine he picked with "Different machine" (`otherMachine` is set with it). */
  machineId?: string;
  /**
   * Story 23 (PB-8.6): this machine's load ÷ his usual load, once calibrated. Orders and logs on this entry
   * are in the machine's numbers; progress reads them back in usual numbers (÷ ratio).
   */
  machineRatio?: number;
  /** Story 24 (PB-5.7): runs as a superset with this slot's exercise (the one listed first goes first). */
  pairWith?: SessionSlot;
  /** Story 24: he split this pair for today; it stays single. */
  single?: boolean;
  /** Story 27 (OBS-5A88D2): times he tapped "I need more time" when rest ran out (each added 30 s). */
  restMore?: number;
  /** Story 32 (D-055): he tapped "Didn't feel it here" (the target muscle didn't do the work). */
  feltOff?: true;
}

export type SessionStatus = 'in_progress' | 'done' | 'skipped';

export interface WorkoutSession {
  id: string;
  date: YMD;
  cycle: number;
  block: Block;
  week: Week;
  day: Day;
  status: SessionStatus;
  estMinutes: number;
  startedAt: number;
  finishedAt: number | null;
  exercises: SessionExercise[];
  /** The end-of-day review was answered (applied or declined). */
  reviewed?: boolean;
  /** What "OK, apply" in this session's review changed (Story 6 §4), so deleting the log can undo it. */
  reviewApplied?: ReviewApplied;
  /** Story 7 (OBS-93A8C0): the cardio finisher (outside the 45-minute budget). Older sessions: absent. */
  cardio?: CardioLog;
  /** Story 7 (OBS-3DB146): Philip's observation report, his proposals and the chat under it. */
  coach?: CoachThread;
  /**
   * Story 10 (OBS-7BAD75): a finished log reopened to fix it. While set, the session screen has no
   * timer, and saving keeps the original `finishedAt`. Absent on every other session.
   */
  editing?: boolean;
  /**
   * Story 39 (S-B10): when a finished log was last corrected. `finishedAt` keeps the value of the first
   * finish, so a merge that compared only that dropped a correction made on another phone without a
   * word. Stamped by `updateWorkoutSession` on any change to an already finished session.
   */
  editedAt?: number;
  /** Story 16 §3.4: the owner's note for the whole session (optional) and when it was saved. */
  note?: string;
  noteSavedAt?: number;
  /** Story 20 (PB-9.2): closed because he skipped the deload after a break (not a missed day). */
  skipReason?: 'deload';
  /** Story 23: the gym (absent = his usual one). */
  gymId?: string;
  /** Story 23: he answered "Still here" to "When did you leave?" at this time (ms). */
  stayAck?: number;
  /**
   * Story 28 (D-051): logged in "My own menu" mode. Not part of Philip's program: `cycle` is 0 (so it never
   * moves the program's week/day or the training max), block/week/day are placeholders, every
   * prescription is Philip's suggestion from last time. Its sets still count for e1RM and history.
   */
  own?: true;
  /**
   * Story 32 (PB-5.8, D-055): trimmed with "How long do you have?" to `minutes` at his pace, or a "Low battery"
   * minimum day (`low`). Absent = Philip's full plan. A fitted session is a normal done session.
   */
  fit?: { minutes: number; low?: true };
}

/** Cardio after the lifts (Story 7). Planned minutes come from the phase; the rest is the owner's log. */
export interface CardioLog {
  kind: 'incline-walk';
  planMin: number;
  minutes: number | null;
  inclinePct: number | null;
  /** The number set on the machine (Story 10: in the machine's own scale). */
  speed: number | null;
  /** What `speed` means: mph, km/h, or a level on the owner's treadmill (Story 10, OBS-E19B38). */
  speedUnit: 'mph' | 'kmh' | 'level';
  /** Story 10: Philip's projected mph for `speed` when it was logged (an estimate for levels). Absent before Story 10. */
  speedMph?: number;
  /** Story 17 (OBS-A4F4B9): the incline number as the machine shows it, when it isn't already a %. */
  inclineSetting?: number;
  done: boolean;
  skipped: boolean;
}

/** One next-time order for an accessory, set by an applied report proposal. Inert once the exercise is logged again. */
export interface AccessoryOverride {
  exerciseId: string;
  /** The session whose report set it. It applies while that is the latest log of the exercise. */
  afterSessionId: string;
  kg: number | null;
  reps: number | null;
  sets: number | null;
}

/** A plan change Philip proposes in his report or in chat. Nothing applies until the owner taps Apply. */
export type CoachChange =
  | { kind: 'tm'; lift: LiftId; toKg: number }
  | { kind: 'rest'; extraSec: number }
  | { kind: 'swap'; day: Day; slot: 'A1' | 'A2' | 'B'; exerciseId: string }
  | { kind: 'next'; exerciseId: string; kg: number | null; reps: number | null; sets: number | null }
  | { kind: 'days'; days: IsoWeekday[] }
  /** OBS-369BCA: a day's accessory order (the main lift always stays first). */
  | { kind: 'order'; day: Day; order: ('A1' | 'A2' | 'B')[] };

export interface CoachProposal {
  id: string;
  change: CoachChange;
  why: string;
  status: 'open' | 'applied' | 'declined';
}

export interface CoachMessage {
  from: 'me' | 'philip';
  text: string;
  at: number;
  /** Story 29 (PB-0.3): Philip's own take, not from the playbook (a tag under the bubble). Absent = no. */
  outside?: boolean;
}

export interface CoachThread {
  report: string;
  /** Story 29 (PB-0.3): the report is Philip's own take, not from the playbook. */
  reportOutside?: boolean;
  proposals: CoachProposal[];
  messages: CoachMessage[];
  createdAt: number;
  updatedAt: number;
}

/** One TM change and the rest bonus a review applied. Undo is additive: TM += fromKg − toKg. */
export interface ReviewApplied {
  tm: { lift: LiftId; fromKg: number; toKg: number }[];
  restBonusAddedSec: number;
  /** Story 7: sticky swaps a report applied, with the choice they replaced (null = Philip's pick). */
  swaps?: { slotKey: string; from: string | null; to: string }[];
  /** Story 7: training days a report applied, with the days they replaced (null = Philip's pick). */
  days?: { from: IsoWeekday[] | null; to: IsoWeekday[] };
  /** OBS-369BCA: day orders a report applied, with the order they replaced (null = default). */
  orders?: { day: number; from: SessionSlot[] | null; to: SessionSlot[] }[];
}

/** The owner's sticky pick for a menu slot (one of Philip's approved swaps). */
export interface SlotChoice {
  slotKey: string;
  exerciseId: string;
  chosenAt: number;
}


/* ---------------- Philip's memory (Story 9, DB v5) ---------------- */

/**
 * A durable fact Philip keeps across workouts and chats ("Left knee complains on lunges").
 * Written when Gemini returns `remember` in a reply; the owner sees and deletes them in Settings.
 */
export interface CoachNote {
  id?: number;
  text: string;
  /** Where it came from: a workout report/chat, or Ask Philip. */
  source: 'report' | 'ask';
  sessionId: string | null;
  createdAt: number;
}

/** One line of the Ask Philip chat (outside a workout). Workout chats stay on their session. */
export interface CoachChatMessage {
  id?: number;
  from: 'me' | 'philip';
  text: string;
  at: number;
  /** Story 29 (PB-0.3): Philip's own take, not from the playbook. Optional, not indexed. */
  outside?: boolean;
}

/* ---------------- Goal reached → next goal (Story 11, DB v6) ---------------- */

/** One accepted lever in a goal plan, with what it replaced (for Undo). */
export interface GoalPlanItems {
  kcal: number | null;
  proteinG: number | null;
  cardioMin: number | null;
  days: IsoWeekday[] | null;
  swaps: { day: Day; slot: 'A1' | 'A2' | 'B'; exerciseId: string }[];
  /** Story 12 (0.12.3): main-lift training maxes (their working weights follow) and accessory next weights. */
  tms?: { lift: LiftId; fromKg: number; toKg: number }[];
  /** Story 15: an accessory's next order may also change its reps and sets (null/absent = as the plan says). */
  loads?: { exerciseId: string; fromKg: number; toKg: number; reps?: number | null; sets?: number | null; fromReps?: number | null; fromSets?: number | null }[];
  /** Story 15 (Update goals): fat in grams (carbs fill the rest). Absent = the calculator's fat floor. */
  fatG?: number | null;
  /** Story 15: extra carbs on gym days on (true) or even days (false). Absent/null = unchanged. */
  carbDays?: boolean | null;
}

/** What Philip proposed for a goal (validated and clamped by lib/goal/proposal.ts). */
/**
 * Story 14 (OBS-92D8DB): how strong the evidence behind a rule or a pick is. research = a meta-analysis,
 * systematic review or position stand supports its direction; practice = common, consistent with the
 * evidence, exact number untested; default = a number the app chose.
 */
export type Basis = 'research' | 'practice' | 'default';

export interface GoalProposalRecord extends GoalPlanItems {
  message: string;
  /** Story 29 (PB-0.3): Philip's own take, not from the playbook. */
  outside?: boolean;
  why: Partial<Record<'kcal' | 'proteinG' | 'cardioMin' | 'days' | 'swaps' | 'fatG' | 'carbDays', string>> & { tms?: Record<string, string>; loads?: Record<string, string> };
  /** Story 14: Philip's evidence label per lever. Optional; older plans have none. */
  basis?: Partial<Record<'kcal' | 'proteinG' | 'cardioMin' | 'days', Basis>>;
  /** Values Philip asked for outside the safe range, and what was used instead. */
  clamps: { lever: 'kcal' | 'proteinG' | 'cardioMin' | 'fatG'; asked: number; used: number }[];
  remember: string[];
  /** Story 15: 'engine' = the app's formula draft (no Philip connection). */
  source: { kind: 'gemini-cloud' | 'gemini-device' | 'claude-paste' | 'engine'; model: string | null };
  at: number;
}

/** The goal the owner picked in step 2 (the next cycle's goal, or the revised one when off track). */
export interface GoalChoice {
  phase: Phase;
  startWeightKg: number;
  startBfPct: number | null;
  endWeightKg: number;
  weeklyRatePct: number;
  bfLinePct: number | null;
  source: 'philip' | 'user' | 'repeat';
  /** Story 12: planned length in weeks and the goal date (deadline). Absent = 4 weeks. */
  weeks?: number;
  deadline?: YMD;
}

/** Undo data for an applied goal plan. Every field holds the value before Apply. */
export interface GoalPlanUndo {
  restart: { oldCycle: number; newCycle: number; tmIds: number[] } | null;
  /** Off track without a restart: the current cycle's goal and cardio before. */
  cycleBefore: { index: number; goal: CycleGoalSnapshot; cardioMin: number | null } | null;
  profile: Pick<Profile, 'goal' | 'targetWeightKg' | 'weeklyRateKg' | 'targetBodyFatPct'>;
  /** Plan in force before; Undo appends a copy of it (target plans are append-only). Null = none. */
  targetPlanBefore: Omit<TargetPlan, 'id' | 'createdAt'> | null;
  trainingDays: IsoWeekday[] | null;
  swaps: { slotKey: string; from: string | null }[];
  noteIds: number[];
  /** 0.12.3: TMs before (Undo appends them back; TM history is append-only) and the accessory orders before. */
  tmsBefore?: { lift: LiftId; kg: number }[];
  nextOverridesBefore?: AccessoryOverride[] | null;
  /** Story 15 (Update goals, cycle kept): the cycle's phase and the carb-days switch before Apply. */
  phaseBefore?: Phase;
  carbDaysBefore?: boolean | null;
}

/**
 * A goal event and Philip's plan for it (Story 11). `waiting` = sent to Philip (cloud queue or
 * offline); `ready` = his proposal is in, waiting for the owner; `applied` / `undone` / `dismissed`.
 */
export interface PlanChange {
  id?: number;
  at: number;
  cycle: number;
  /** Story 12: 'manual' = the owner asked Philip for a fresh plan (never a Home reminder). */
  event: 'reached' | 'offtrack' | 'manual';
  reason: 'weight' | 'bf' | 'stalled' | 'tooFast' | 'bfCeiling' | 'manual';
  restart: boolean;
  choice: GoalChoice;
  status: 'waiting' | 'ready' | 'applied' | 'undone' | 'dismissed';
  /** The prompt sent (kept so a queued or offline request can be re-sent and pasted into Claude). */
  prompt: string;
  /** Cloud queue job id, when the Worker queued it. */
  jobId: string | null;
  /** The engine's ranges the reply is validated against (kept for a late or pasted reply). */
  ranges: LeverRanges | null;
  /** The last try failed (cloud gave up, bad reply): the sheet offers Try again and Claude. */
  failed?: boolean;
  proposal: GoalProposalRecord | null;
  /** Levers the owner kept on in the review. */
  accepted: GoalPlanItems | null;
  undo: GoalPlanUndo | null;
  appliedAt: number | null;
}

/**
 * Story 32 (D-055): training he logged before Philip, imported once from a CSV (Settings › Backup › Import past
 * training). History only, kept in `meta` (`historyImport`): it never feeds cycles, the training max,
 * adherence, the calendar or his next orders. Sets are `[kg, reps]`; `perHand` = dumbbell weight per hand;
 * `assist` = machine assistance (kg taken off). `lift` tags the Big 4 barbell lifts.
 */
export interface ImportedHistory {
  importedAt: number;
  source: string;
  sessions: ImportedSession[];
  prs: ImportedPr[];
}

export interface ImportedSession {
  date: YMD;
  exercises: ImportedExercise[];
}

export interface ImportedExercise {
  name: string;
  exerciseId: string | null;
  lift: LiftId | null;
  sets: [number, number][];
  perHand?: true;
  assist?: true;
}

/** A 1RM he tested before Philip (1 rep). `note` e.g. "injured". */
export interface ImportedPr {
  lift: LiftId;
  date: YMD;
  kg: number;
  note?: string;
}
