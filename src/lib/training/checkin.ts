/**
 * Mid-workout check-ins and the end-of-day review (owner feedback, Nov 5). Pure.
 *
 * On any set the owner can flag how it went (out of breath, too heavy, too easy, pain) and type a
 * note. Philip proposes a change to the rest of today's orders (fixed coaching rules, or Gemini
 * reading the note when a key is set); nothing changes until the owner taps OK. After Finish,
 * Philip reviews the day and proposes changes for the rest of the cycle, again only on OK.
 */
import type { SessionExercise, WorkoutSession } from '../../db/types';
import { exerciseInfo, type ExerciseId } from './exercises';
import { fromUnit, incrementKg, loadFor, roundToStep, type BarSetup, type PlateUnit } from './plates';
import { isKeySet, type Day, type LiftId } from './program';
import type { Slot } from './exercises';
import type { Prescribed } from './session';
import { liftOf } from './sessionLog';
import { mainAfterWork } from './order';
import { rirShift, setRir, shortSetLoad } from '../playbook/effort';
import { loadForEffort, PB_LOADS } from '../playbook/rules';

/** Story 22 (OBS-C76DE3): 'stop' = "Done for this one": he has no more sets in him for this exercise. */
export type CheckinFlag = 'breath' | 'heavy' | 'easy' | 'stop' | 'pain';
export const CHECKIN_FLAGS: readonly CheckinFlag[] = ['breath', 'heavy', 'easy', 'stop', 'pain'];

/** A change to the rest of today's orders for one exercise. */
export interface TodayChange {
  /**
   * Multiplies the load of every set not yet done (1 = unchanged). Story 16: Philip's own options never
   * use it (no flat percent, PB-8.4); kept so older stored changes still read.
   */
  loadFactor: number;
  /** Story 16 (PB-8.4): the load for each open set at its RIR + this (positive = lighter). */
  rirDelta?: number;
  /** Story 16 (PB-8.4): re-derive the open sets from this logged set (taken as near failure). */
  fromSet?: { kg: number; reps: number };
  /**
   * Story 27 (OBS-62FA80): `fromSet` is the first set on a first-time estimate. It is read at the RIR it
   * most likely had (the order's, less reps beyond it), not as near failure, and may move the load up too.
   */
  calibrate?: boolean;
  /** Story 27 (OBS-42E6EF): he said the weight he really used (from a note); the sets left use it. */
  setKg?: number;
  /** Seconds added to the rest of every set not yet done. */
  restExtraSec: number;
  /** Sets removed from the end (only sets not yet done, at most all but one). */
  dropSets: number;
  /** OBS-097D6D: new rep target for the sets not yet done (kept inside the range). Absent = unchanged. */
  targetReps?: number;
  /**
   * Story 22 (OBS-C76DE3): end the exercise here. A set with reps typed in counts as done; every other
   * open set is dropped (all of them, unlike `dropSets`).
   */
  endAll?: boolean;
}

/** Which way a change moves the load: −1 lighter, 1 heavier, 0 unchanged. */
export function loadDirection(c: TodayChange): -1 | 0 | 1 {
  if (c.calibrate || c.setKg !== undefined) return 0;
  if (c.fromSet || (c.rirDelta ?? 0) > 0 || c.loadFactor < 1) return -1;
  if ((c.rirDelta ?? 0) < 0 || c.loadFactor > 1) return 1;
  return 0;
}

export const NO_CHANGE: TodayChange = { loadFactor: 1, restExtraSec: 0, dropSets: 0 };

export const isNoChange = (c: TodayChange): boolean =>
  c.loadFactor === 1 && !c.rirDelta && !c.fromSet && !c.calibrate && c.setKg === undefined && c.restExtraSec === 0 && c.dropSets === 0 && c.targetReps === undefined && !c.endAll;

/** Philip's rule for a flag (used without a Gemini key, or when Gemini fails). */
export function ruleChange(flag: CheckinFlag, ex: SessionExercise): TodayChange {
  const remaining = remainingWork(ex).length;
  switch (flag) {
    case 'heavy':
      // PB-8.4: too heavy = the load for +2 RIR.
      return { loadFactor: 1, rirDelta: PB_LOADS.pushbackRir, restExtraSec: 0, dropSets: 0 };
    case 'breath':
      return { loadFactor: 1, restExtraSec: 60, dropSets: remaining >= 2 ? 1 : 0 };
    case 'easy':
      // Main lifts already have the + set for "easy"; accessories: the load for −2 RIR (PB-8.4).
      return ex.slot === 'main' ? NO_CHANGE : { loadFactor: 1, rirDelta: -PB_LOADS.pushbackRir, restExtraSec: 0, dropSets: 0 };
    case 'stop':
      return { ...NO_CHANGE, endAll: true };
    case 'pain':
      return NO_CHANGE;
  }
}

/** Work sets (not warm-ups) not yet logged as done. */
export function remainingWork(ex: SessionExercise): Prescribed[] {
  return ex.prescription.filter((p) => p.kind !== 'warmup' && !ex.actual.find((a) => a.order === p.order)?.done);
}

/**
 * Applies a change to the sets not yet done. Loads are rounded to what can be loaded (barbell) or to
 * the owner's dumbbell step; orders with no weight yet stay without one. Done sets never change.
 */
export function applyTodayChange(ex: SessionExercise, change: TodayChange, bar: BarSetup, unit: PlateUnit): SessionExercise {
  if (change.endAll) return endExercise(ex);
  const open = new Set(remainingWork(ex).map((p) => p.order));
  const barbell = !!exerciseInfo(ex.exerciseId as ExerciseId)?.barbell;
  const drop = Math.min(change.dropSets, Math.max(0, open.size - 1));
  const dropped = new Set([...open].sort((a, b) => b - a).slice(0, drop));
  const prescription = ex.prescription
    .filter((p) => !dropped.has(p.order))
    .map((p) => {
      if (!open.has(p.order)) return p;
      const want = p.kg === null ? null : wantedKg(p, change);
      let kg =
        p.kg === null || want === null || Math.abs(want - p.kg) < 1e-9
          ? p.kg
          : barbell
            ? loadFor(want, bar).totalKg
            : Math.max(0, roundToStep(want, unit));
      // A load change always moves at least one loadable step in its direction (rounding can't swallow it).
      if (p.kg !== null && want !== null && kg === p.kg && Math.abs(want - p.kg) > 1e-9) {
        const dir = want > p.kg ? 1 : -1;
        kg = barbell ? loadFor(p.kg + dir * stepFor(bar), bar).totalKg : Math.max(0, roundToStep(p.kg + dir * incrementKg(unit), unit));
      }
      const restSec = Math.max(MIN_REST_SEC, p.restSec + change.restExtraSec);
      const targetReps =
        change.targetReps === undefined || p.repMin === p.repMax ? p.targetReps : Math.min(p.repMax, Math.max(p.repMin, Math.round(change.targetReps)));
      return { ...p, kg, restSec, ...(targetReps !== undefined ? { targetReps } : {}) };
    });
  return {
    ...ex,
    prescription,
    actual: ex.actual.filter((a) => !dropped.has(a.order)),
    originalPrescription: ex.originalPrescription ?? ex.prescription,
  };
}

/**
 * Story 22 (OBS-C76DE3): "Done for this one". Sets with reps typed in are counted as done (what he lifted
 * stays logged); every other open set leaves today's orders. Philip's original orders are kept, so the day
 * report and next week see the sets he left. Warm-ups not done go too.
 */
export function endExercise(ex: SessionExercise): SessionExercise {
  const typed = (o: number) => {
    const a = ex.actual.find((x) => x.order === o);
    return !!a && (a.done || (a.reps !== null && a.reps > 0));
  };
  const keep = new Set(ex.prescription.filter((p) => typed(p.order)).map((p) => p.order));
  if (keep.size === ex.prescription.length && ex.actual.every((a) => a.done)) return ex;
  return {
    ...ex,
    prescription: ex.prescription.filter((p) => keep.has(p.order)),
    actual: ex.actual.filter((a) => keep.has(a.order)).map((a) => (a.done ? a : { ...a, done: true })),
    originalPrescription: ex.originalPrescription ?? ex.prescription,
    endedEarly: true,
  };
}

/** The smallest jump on a bar: two of the smallest plates. */
const stepFor = (bar: BarSetup): number => 2 * fromUnit(Math.min(...bar.plates.filter((x) => x > 0)), bar.plateUnit);

/** The load a change asks for on one open set (before rounding). */
function wantedKg(p: Prescribed, c: TodayChange): number | null {
  if (p.kg === null) return null;
  const reps = c.targetReps ?? p.targetReps ?? p.repMin;
  let kg = p.kg;
  if (c.setKg !== undefined) return c.setKg;
  if (c.fromSet && c.calibrate) {
    const done = Math.max(1, c.fromSet.reps);
    kg = loadForEffort(c.fromSet.kg * (1 + (done + setRir(p, done)) / 30), reps, p.rir);
  } else if (c.fromSet) kg = shortSetLoad(c.fromSet.kg, c.fromSet.reps, reps, p.rir);
  if (c.rirDelta) kg = rirShift(kg, reps, p.rir, c.rirDelta);
  if (c.loadFactor !== 1) kg *= c.loadFactor;
  return kg;
}

/** Rest never goes below this after a "shorter rest" pick. */
export const MIN_REST_SEC = 30;

/**
 * OBS-097D6D: one choice Philip offers the moment a flag is tapped. `group` keeps picks exclusive
 * (one load change, one rep change, one rest change); `scope: 'session'` also adds the rest to every
 * exercise still to come today.
 */
export interface CheckinOption {
  id: string;
  group: 'load' | 'reps' | 'rest' | 'sets' | 'later' | 'ai';
  scope: 'exercise' | 'session';
  change: TodayChange;
}

const only = (c: Partial<TodayChange>): TodayChange => ({ ...NO_CHANGE, ...c });

/** Reps the lifter fell short of the order on this set (0 when on target or not logged). */
export function repsShort(ex: SessionExercise, order: number): number {
  const p = ex.prescription.find((x) => x.order === order);
  const a = ex.actual.find((x) => x.order === order);
  if (!p || !a || p.timed || a.reps === null || p.kind === 'warmup' || p.kind === 'amrap') return 0;
  return Math.max(0, (p.targetReps ?? p.repMin) - a.reps);
}


/**
 * Philip's options for a flag, best first (Philip's pick is the first one). Pure: the numbers come
 * from the session, the labels from the caller. Pain has no options (the exercise stops).
 */
export function checkinOptions(flag: CheckinFlag, ex: SessionExercise, order: number, laterExercises: number, unitStepKg: number): CheckinOption[] {
  const open = remainingWork(ex);
  const first = open[0];
  const out: CheckinOption[] = [];
  // Story 22 (OBS-70CF9A): a no-load move (hanging knee raise) never gets a load option.
  const noLoad = !!exerciseInfo(ex.exerciseId as ExerciseId)?.noLoad;
  const hasLoad = !!first && first.kg !== null && first.kg > 0 && !first.assist && !noLoad;
  const endHere: CheckinOption = { id: 'endHere', group: 'sets', scope: 'exercise', change: only({ endAll: true }) };
  const ranged = !!first && first.repMin < first.repMax;
  const target = first ? (first.targetReps ?? first.repMin) : 0;
  const short = repsShort(ex, order);
  const later = laterExercises > 0;
  switch (flag) {
    case 'heavy': {
      if (hasLoad) {
        // Story 16 (PB-8.4): a set that fell 2+ short re-derives the load from what he lifted; otherwise
        // the load for +2 RIR, with +1 RIR as the smaller step. No flat percent.
        const did = ex.actual.find((a) => a.order === order);
        if (short >= 2 && did && did.kg !== null && did.reps !== null && did.reps > 0) {
          out.push({ id: 'drop', group: 'load', scope: 'exercise', change: only({ fromSet: { kg: did.kg, reps: did.reps } }) });
          out.push({ id: 'dropSmall', group: 'load', scope: 'exercise', change: only({ rirDelta: PB_LOADS.pushbackRir }) });
        } else {
          out.push({ id: 'drop', group: 'load', scope: 'exercise', change: only({ rirDelta: PB_LOADS.pushbackRir }) });
          out.push({ id: 'dropSmall', group: 'load', scope: 'exercise', change: only({ rirDelta: 1 }) });
        }
      }
      if (ranged && short <= 1 && target > first!.repMin) out.push({ id: 'repsDown', group: 'reps', scope: 'exercise', change: only({ targetReps: Math.max(first!.repMin, target - 1) }) });
      // Story 22: no load to take off (bodyweight only): aim for what he just did, within the range.
      if (!hasLoad && ranged && short >= 2) {
        const did = ex.actual.find((a) => a.order === order)?.reps ?? first!.repMin;
        out.push({ id: 'repsDown', group: 'reps', scope: 'exercise', change: only({ targetReps: Math.max(first!.repMin, Math.min(target - 1, did)) }) });
      }
      if (open.length > 0) out.push({ id: 'rest60', group: 'rest', scope: 'exercise', change: only({ restExtraSec: 60 }) });
      if (later) out.push({ id: 'later30', group: 'later', scope: 'session', change: only({ restExtraSec: 30 }) });
      if (open.length > 0) out.push(endHere);
      break;
    }
    case 'breath': {
      if (open.length > 0) {
        out.push({ id: 'rest60', group: 'rest', scope: 'exercise', change: only({ restExtraSec: 60 }) });
        out.push({ id: 'rest90', group: 'rest', scope: 'exercise', change: only({ restExtraSec: 90 }) });
      }
      if (open.length >= 2) out.push({ id: 'oneLess', group: 'sets', scope: 'exercise', change: only({ dropSets: 1 }) });
      if (later) out.push({ id: 'later30', group: 'later', scope: 'session', change: only({ restExtraSec: 30 }) });
      if (open.length > 0) out.push(endHere);
      break;
    }
    case 'stop': {
      // Story 22 (OBS-C76DE3): he said he's done. Ending is Philip's pick; one set fewer is the softer choice.
      if (open.length > 0) out.push(endHere);
      if (open.length >= 2) out.push({ id: 'oneLess', group: 'sets', scope: 'exercise', change: only({ dropSets: 1 }) });
      if (open.length > 0) out.push({ id: 'rest90', group: 'rest', scope: 'exercise', change: only({ restExtraSec: 90 }) });
      break;
    }
    case 'easy': {
      if (hasLoad && ex.slot !== 'main') {
        // PB-8.4: the load for −2 RIR (at least one step up when rounding would swallow it).
        const f = first!;
        const up = rirShift(f.kg!, f.targetReps ?? f.repMin, f.rir, -PB_LOADS.pushbackRir);
        if (up > f.kg! || unitStepKg > 0) out.push({ id: 'up', group: 'load', scope: 'exercise', change: only({ rirDelta: -PB_LOADS.pushbackRir }) });
      }
      if (ranged && target < first!.repMax) out.push({ id: 'repsUp', group: 'reps', scope: 'exercise', change: only({ targetReps: Math.min(first!.repMax, target + 2) }) });
      if (first && first.restSec - 30 >= MIN_REST_SEC) out.push({ id: 'restLess', group: 'rest', scope: 'exercise', change: only({ restExtraSec: -30 }) });
      break;
    }
    case 'pain':
      break;
  }
  return out;
}

const round3 = (x: number) => Math.round(x * 1000) / 1000;

/** Merges the picked options for one exercise (one per group; session options are applied separately). */
export function mergeOptions(picked: readonly CheckinOption[]): { exercise: TodayChange; laterRestSec: number } {
  let exercise: TodayChange = { ...NO_CHANGE };
  let laterRestSec = 0;
  for (const o of picked) {
    if (o.scope === 'session') {
      laterRestSec += o.change.restExtraSec;
      exercise = { ...exercise, restExtraSec: exercise.restExtraSec + o.change.restExtraSec };
      continue;
    }
    const rir = (exercise.rirDelta ?? 0) + (o.change.rirDelta ?? 0);
    const fromSet = o.change.fromSet ?? exercise.fromSet;
    exercise = {
      loadFactor: round3(exercise.loadFactor * o.change.loadFactor),
      ...(rir ? { rirDelta: rir } : {}),
      ...(fromSet ? { fromSet } : {}),
      ...(o.change.setKg !== undefined ? { setKg: o.change.setKg } : exercise.setKg !== undefined ? { setKg: exercise.setKg } : {}),
      restExtraSec: exercise.restExtraSec + o.change.restExtraSec,
      dropSets: exercise.dropSets + o.change.dropSets,
      ...(o.change.endAll || exercise.endAll ? { endAll: true } : {}),
      ...(o.change.targetReps !== undefined ? { targetReps: o.change.targetReps } : exercise.targetReps !== undefined ? { targetReps: exercise.targetReps } : {}),
    };
  }
  return { exercise, laterRestSec };
}

/** Adds rest to every set not yet done on the exercises after `index` in today's order. */
export function addLaterRest(exercises: readonly SessionExercise[], index: number, sec: number, bar: BarSetup, unit: PlateUnit): SessionExercise[] {
  if (sec === 0) return [...exercises];
  return exercises.map((e, i) => (i > index && !e.skipped && remainingWork(e).length > 0 ? applyTodayChange(e, only({ restExtraSec: sec }), bar, unit) : e));
}

/* ---------------- Gemini reads the note ---------------- */

export interface CoachContext {
  exercise: string;
  slot: string;
  setNumber: number;
  ordered: string;
  logged: string;
  flag: CheckinFlag | null;
  note: string;
  remaining: string;
  phase: string;
  /** Story 9: this exercise's earlier logs and Philip's notes (optional; older callers omit it). */
  history?: string;
}

/** Prompt for Gemini: answer only with bounded JSON; never medical advice. */
export function checkinPrompt(c: CoachContext): string {
  return [
    'You are Philip, a confident, charming strength coach who persuades rather than scolds. The lifter is mid-workout and just told you how a set went. Your message makes the fix sound like the smart move. No sexual content.',
    'Decide a small, safe change to the REST OF TODAY for this exercise only. Prefer the smallest change that solves it.',
    'Think in reps in reserve (RIR), never a flat percent (PB-8.4). If a set fell 2 or more reps short of the order, make the sets left lighter (rirChange 2 to 4) instead of only accepting fewer reps. The app turns RIR into the exact weight and checks it.',
    'Never diagnose. If they mention pain, sharp pain, dizziness or chest pain, set stop to true.',
    'If they say they are done, fatigued or want to skip the sets left, respect it: set endExercise to true and do not ask them to lift more or lighter.',
    'If the exercise is bodyweight only, never change the load (rirChange 0).',
    'Reply ONLY with JSON: {"rirChange": number (-2 to 4: how many more reps in reserve the sets left should have; positive = lighter, negative = heavier, 0 = same weight), "restExtraSec": number (0 to 120), "dropSets": number (0 to 2), "endExercise": boolean, "stop": boolean, "message": string (max 160 chars, plain words, no emoji)}.',
    `Exercise: ${c.exercise} (${c.slot}). Set ${c.setNumber}. Ordered: ${c.ordered}. Logged: ${c.logged}.`,
    `Flag: ${c.flag ?? 'none'}. Their words: "${c.note.slice(0, 400)}".`,
    `Sets still to do: ${c.remaining}. Phase: ${c.phase}.`,
    ...(c.history ? [c.history] : []),
  ].join('\n');
}

export interface CoachReply {
  change: TodayChange;
  stop: boolean;
  message: string;
}

/**
 * Story 22: what a typed note asks for, read without Gemini so it works offline. 'stop' = no more sets
 * (OBS-C76DE3: "Skip remaining sets. Feeling fatigue."); 'machine' = he is on (or wants) a different
 * machine or exercise (OBS-E46BD9: "I'm using the fly machine"). Pain words are left to the Pain flag.
 */
export function noteIntent(note: string): 'stop' | 'machine' | null {
  const n = note.toLowerCase().replace(/[’']/g, '');
  if (/\b(skip|stop|quit|end|finish|done)\b.*\b(sets?|rest|it|here|this|exercise|for today)\b|\bno more\b|\bcant (do|go|finish|lift)\b|\bcannot (do|go|finish)\b|\b(fatigued?|exhausted|gassed|wiped|spent|cooked|toast)\b|\bnothing left\b|\bim done\b/.test(n)) return 'stop';
  if (/\bmachine\b|\b(switch|swap|change)\b|\binstead\b|\busing (the|a|an)\b|\b(taken|occupied|busy|broken)\b/.test(n)) return 'machine';
  return null;
}

const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu;

/** Validates and clamps Gemini's reply; null when it isn't usable. */
export function parseCoachReply(raw: unknown): CoachReply | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const o = raw as Record<string, unknown>;
  const num = (v: unknown, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : null);
  const rir = num(o.rirChange, -PB_LOADS.pushbackRir, 4);
  const rest = num(o.restExtraSec, 0, 120);
  const drop = num(o.dropSets, 0, 2);
  if (rir === null || rest === null || drop === null) return null;
  const message = typeof o.message === 'string' ? o.message.replace(EMOJI, '').trim().slice(0, 200) : '';
  if (o.endExercise === true) return { change: { ...NO_CHANGE, endAll: true }, stop: o.stop === true, message };
  return {
    change: { loadFactor: 1, ...(Math.round(rir) !== 0 ? { rirDelta: Math.round(rir) } : {}), restExtraSec: Math.round(rest / 15) * 15, dropSets: Math.round(drop) },
    stop: o.stop === true,
    message,
  };
}

/* ---------------- End-of-day review ---------------- */

export type ReviewItem =
  | { kind: 'tm'; lift: LiftId; factor: number; why: 'flag' | 'miss' }
  | { kind: 'rest'; extraSec: number }
  | { kind: 'note'; note: 'strong' | 'accessoryHold' | 'pain' }
  /** Story 16 §3.4: a note asked for a lighter/heavier next order (pushback flow, PB-8.4). */
  | { kind: 'next'; exerciseId: string; fromKg: number; kg: number; why: 'pain' | 'heavy' | 'light'; corrected: boolean }
  /** Story 16 §3.4: a swap from the approved menu (machine taken or missing, or pain). */
  | { kind: 'swap'; exerciseId: string; day: Day; slot: Slot; to: string; why: 'machine' | 'pain' }
  /** Story 16 §3.4: a note Philip read and acknowledges (no rule fired). */
  | { kind: 'noteAck'; exerciseId: string; text: string }
  /** Story 16 §3.4 / PB-7.4: a pain note: stop that exercise, see a professional if sharp, radiating or a joint. */
  | { kind: 'safety'; exerciseId: string; text: string };

/** Story 16: what the day review needs to turn notes into proposals (pure callbacks from the caller). */
export interface ReviewContext {
  /** The pushback flow for an exercise's next order (PB-8.4); null = no load to move. */
  pushback?: (exerciseId: string, direction: 'heavy' | 'light') => { fromKg: number; kg: number; corrected: boolean } | null;
  /** The first approved swap for an exercise's slot today, or null. */
  swapFor?: (exerciseId: string) => { day: Day; slot: Slot; to: string } | null;
}

/**
 * What Philip proposes for the rest of the cycle after today. Changes apply only on OK. Story 16: the
 * notes' items come from `lib/playbook/notes.ts#reviewDay` (kept out of this eager module).
 */
export function reviewSession(session: WorkoutSession): ReviewItem[] {
  const items: ReviewItem[] = [];
  const main = session.exercises.find((e) => e.slot === 'main');
  const lift = main ? liftOf(main.exerciseId) : null;
  const flags = (e: SessionExercise | undefined) => (e ? e.actual.map((a) => a.flag).filter(Boolean) : []);
  // Story 22 (PB-5.4): a main lift done after other work is expected to come up short; no TM cut from it.
  if (main && lift && !mainAfterWork(session)) {
    const f = flags(main);
    const missed = main.actual.some((a) => {
      const p = main.prescription.find((x) => x.order === a.order);
      return p && isKeySet(p.kind) && a.done && a.reps !== null && a.reps < p.repMin;
    });
    if (f.includes('heavy') || f.includes('breath')) items.push({ kind: 'tm', lift, factor: 0.95, why: 'flag' });
    else if (missed) items.push({ kind: 'tm', lift, factor: 0.95, why: 'miss' });
    else if (f.includes('easy')) items.push({ kind: 'note', note: 'strong' });
  }
  // Story 27 (OBS-5A88D2): "I need more time" when rest ran out tells Philip the rest is too short.
  if (session.exercises.some((e) => flags(e).includes('breath') || (e.restMore ?? 0) > 0)) items.push({ kind: 'rest', extraSec: 30 });
  if (session.exercises.some((e) => e.slot !== 'main' && flags(e).includes('heavy'))) items.push({ kind: 'note', note: 'accessoryHold' });
  if (session.exercises.some((e) => e.actual.some((a) => a.pain))) items.push({ kind: 'note', note: 'pain' });
  return items;
}

// Story 16: these live in program.ts so the data layer (repo.ts) doesn't pull the whole check-in engine
// into the first screen's bundle.
export { adjustedTm, MAX_REST_BONUS_SEC } from './program';

/* ---------------- Story 27 ---------------- */

/** Work sets (not warm-ups) logged as done, in order. */
const doneWork = (ex: SessionExercise) =>
  ex.prescription.filter((p) => p.kind !== 'warmup' && ex.actual.find((a) => a.order === p.order)?.done);

/**
 * Story 27 (OBS-62FA80): the set just ticked is the first work set on a first-time estimate (or the feeler
 * set on a new machine, PB-8.6). Philip sets the rest from it instead of calling it a miss.
 */
export function isFirstEstimateSet(ex: SessionExercise, order: number): boolean {
  const done = doneWork(ex);
  if (done.length !== 1 || done[0]!.order !== order) return false;
  const uncalibratedMachine = !!ex.machineId && ex.machineRatio === undefined;
  return uncalibratedMachine || ex.prescription.some((p) => p.kind !== 'warmup' && p.estimate);
}

/**
 * Story 27 (OBS-62FA80): the change that re-sets the open sets of a first-time estimate from the first
 * set he logged (either way, heavier or lighter). Null when the set matched the order (nothing to fix),
 * nothing was lifted, or a new machine is calibrating itself (PB-8.6 already does that).
 */
export function estimateCalibration(ex: SessionExercise, order: number): TodayChange | null {
  if (!isFirstEstimateSet(ex, order) || (ex.machineId && ex.machineRatio === undefined)) return null;
  if (remainingWork(ex).length === 0) return null;
  const p = ex.prescription.find((x) => x.order === order);
  const a = ex.actual.find((x) => x.order === order);
  if (!p || !a || p.kg === null || a.kg === null || !(a.kg > 0) || a.reps === null || a.reps < 1) return null;
  const target = p.targetReps ?? p.repMin;
  if (Math.abs(a.kg - p.kg) < 1e-6 && a.reps >= p.repMin && a.reps <= p.repMax && Math.abs(a.reps - target) <= 1) return null;
  return { ...NO_CHANGE, fromSet: { kg: a.kg, reps: a.reps }, calibrate: true };
}

/**
 * Story 27 (OBS-6CDF91, OBS-03B5D8): only real choices. A load option must land on a different weight
 * than today's in the unit he reads (`fmt`), in its own direction, and on a weight no earlier option
 * already offers. "Drop to 100 lb" from 100 lb (45.0 vs 45.4 kg, both shown as 100 lb) is gone.
 */
export function usefulLoadOptions<T extends CheckinOption & { previewKg?: number }>(opts: readonly T[], nowKg: number | null, fmt: (kg: number) => string): T[] {
  const now = nowKg === null ? null : fmt(nowKg);
  const seen = new Set<string>();
  return opts.filter((o) => {
    if (o.previewKg === undefined || o.id === 'ai') return true;
    if (nowKg !== null && nowKg > 0 && !(o.previewKg > 0)) return false;
    const shown = fmt(o.previewKg);
    const dir = loadDirection(o.change);
    if (shown === now || seen.has(shown)) return false;
    if (nowKg !== null && dir !== 0 && Math.sign(o.previewKg - nowKg) !== dir) return false;
    seen.add(shown);
    return true;
  });
}

/**
 * Story 27 (OBS-03B5D8): "Too heavy" when no lighter weight is left to offer (the lightest dumbbell).
 * Philip keeps the weight and lowers the rep target to the bottom of the range, and offers an easier
 * exercise from the approved swaps. Added in front of the options only when no load option survived.
 */
export function lightestOptions(ex: SessionExercise, opts: readonly CheckinOption[]): CheckinOption[] {
  if (opts.some((o) => o.group === 'load')) return [];
  const first = remainingWork(ex)[0];
  if (!first || first.kg === null || !(first.kg > 0) || first.assist) return [];
  if (exerciseInfo(ex.exerciseId as ExerciseId)?.noLoad) return [];
  const out: CheckinOption[] = [];
  const target = first.targetReps ?? first.repMin;
  if (first.repMin < first.repMax && target > first.repMin && !opts.some((o) => o.group === 'reps'))
    out.push({ id: 'holdLight', group: 'reps', scope: 'exercise', change: only({ targetReps: first.repMin }) });
  if (ex.slot !== 'main') out.push({ id: 'swapEasier', group: 'sets', scope: 'exercise', change: NO_CHANGE });
  return out;
}

/**
 * Story 27 (OBS-42E6EF): the weight a note says he used, in kg per hand/side as orders are stored.
 * "I did each side 5lbs", "2*5lb", "2 x 12.5 kg", "used 20 lb". A bare number without a unit is read in
 * his plate unit only in the "2 x N" form. Null when the note names no weight (or more than one).
 */
export function noteLoad(note: string, unit: PlateUnit): { kg: number; perHand: boolean } | null {
  const n = note.toLowerCase().replace(/(\d),(\d)/g, '$1.$2');
  const kgOf = (v: number, u: string | undefined): number => {
    const isKg = u ? /^k/.test(u) : unit === 'kg';
    return isKg ? v : fromUnit(v, 'lb');
  };
  const pair = /\b2\s*[x*×]\s*(\d+(?:\.\d+)?)\s*(lbs?|pounds?|kgs?|kilos?)?/.exec(n);
  if (pair) {
    const v = Number(pair[1]);
    return v > 0 && v <= 250 ? { kg: kgOf(v, pair[2]), perHand: true } : null;
  }
  const all = [...n.matchAll(/(\d+(?:\.\d+)?)\s*(lbs?|pounds?|kgs?|kilos?)\b/g)];
  if (all.length !== 1) return null;
  const v = Number(all[0]![1]);
  if (!(v > 0) || v > 500) return null;
  const perHand = /\b(each|per)\s+(side|hand|arm|leg|dumbbell|db)\b|\beach\b/.test(n);
  return { kg: kgOf(v, all[0]![2]), perHand };
}

/** Story 27 (OBS-5A88D2): "I need more time": 30 s more rest on this exercise's sets left, remembered for the review. */
export const MORE_TIME_SEC = 30;
export function needMoreTime(ex: SessionExercise, bar: BarSetup, unit: PlateUnit): SessionExercise {
  const next = remainingWork(ex).length ? applyTodayChange(ex, only({ restExtraSec: MORE_TIME_SEC }), bar, unit) : ex;
  return { ...next, restMore: (ex.restMore ?? 0) + 1 };
}
