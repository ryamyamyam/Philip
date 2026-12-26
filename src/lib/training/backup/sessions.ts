/** Story 30 (D-053): validators for TM records, cycles, sessions and Philip's notes (moved out of trainingBackup.ts). */
import { PB_BREAK } from '../../playbook/rules';
import type { CycleBreak } from '../breaks';
import { EXTRA_SLOTS } from '../exercises';
import type { CoachChatMessage, CoachNote, ActualSet, CycleRecord, PlanChange, SessionExercise, SlotChoice, TmRecord, TrainingAvailability, WorkoutSession } from '../../../db/types';
import { isValidYmd } from '../../date';
import type { Prescribed } from '../session';
import { PB_LOADS } from '../../playbook/rules';
import { isObj, LIFTS, BLOCKS, PHASES, fail, obj, list, num, numOrNull, str, oneOf, int, bool, tms } from './check';
import { deloadCall, cardio, coach, reviewApplied } from './program';

export function tmRecord(x: unknown, i: number): TmRecord {
  const p = `tmHistory[${i}]`;
  const o = obj(x, p);
  return {
    lift: oneOf(o, 'lift', LIFTS, p),
    tmKg: num(o, 'tmKg', p, 0, 1000),
    effectiveCycle: num(o, 'effectiveCycle', p, 0, 10000),
    reason: oneOf(o, 'reason', ['setup', 'cycle', 'miss', 'pain', 'retest', 'adjust', 'undo', 'unrated'], p),
    createdAt: num(o, 'createdAt', p),
    // Story 39 (S-A3): PB-4.15's banked share of a step. Added in Story 37 and dropped by every restore
    // since, so a restored phone re-earned progress it had already banked.
    ...(o.bankKg != null ? { bankKg: num(o, 'bankKg', p, 0, 1000) } : {}),
  };
}

/** Story 12: optional planned length and goal date. Older backups have neither. */
export function goalLength(g: Record<string, unknown>, path: string): { weeks?: number; deadline?: string } {
  return {
    ...(g.weeks != null ? { weeks: num(g, 'weeks', path, 0.5, 60) } : {}),
    ...(g.deadline != null ? { deadline: isValidYmd(g.deadline) ? g.deadline : fail(path, 'deadline') } : {}),
  };
}

export function availability(x: unknown, path: string): TrainingAvailability {
  const o = obj(x, path);
  return { strengthMin: num(o, 'strengthMin', path, 10, 240), cardioMin: num(o, 'cardioMin', path, 0, 240) };
}

export function cycle(x: unknown, i: number): CycleRecord {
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
    // Story 39 (W-C1, optional; schemaVersion stays 1).
    ...(o.breakAskAgain != null ? { breakAskAgain: list(o.breakAskAgain, `${p}.breakAskAgain`).map((v) => (isValidYmd(v) ? v : fail(p, 'breakAskAgain'))) } : {}),
    ...(o.deloadCall != null ? { deloadCall: deloadCall(o.deloadCall, `${p}.deloadCall`) } : {}),
    // Story 25 (optional; absent = a cycle from before Story 25).
    ...(o.effort != null ? { effort: oneOf(o, 'effort', ['phaseIn', 'full'] as const, p) } : {}),
  };
}

/** Story 19 (PB-9.1): one break on a cycle (optional field; schemaVersion stays 1). */
export function cycleBreak(x: unknown, path: string): CycleBreak {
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
    // Story 39 (W-A5, optional; schemaVersion stays 1).
    ...(o.pendingTmPct != null ? { pendingTmPct: num(o, 'pendingTmPct', path, 0, 2) } : {}),
    undo: {
      deadline: isValidYmd(u.deadline) ? u.deadline : null,
      skippedIds: list(u.skippedIds ?? [], `${path}.undo.skippedIds`).filter((v): v is string => typeof v === 'string'),
      // Story 39 (W-A6, optional): what this break itself changed.
      ...(u.shiftDays != null ? { shiftDays: num(u, 'shiftDays', `${path}.undo`, -3650, 3650) } : {}),
      ...(u.tmPct != null ? { tmPct: num(u, 'tmPct', `${path}.undo`, 0, 2) } : {}),
      tmBefore: list(u.tmBefore ?? [], `${path}.undo.tmBefore`).map((v, i) => {
        const t = obj(v, `${path}.undo.tmBefore[${i}]`);
        return { lift: oneOf(t, 'lift', LIFTS, path), tmKg: num(t, 'tmKg', path, 0, 1000) };
      }),
    },
  };
}

export function prescribed(x: unknown, path: string): Prescribed {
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

export const BW_CHANGES: readonly NonNullable<Prescribed['bw']>[] = ['first', 'reps', 'set', 'offerLoad', 'assisted'];

export function corrected(x: unknown, path: string): NonNullable<Prescribed['corrected']> {
  const o = obj(x, path);
  return { fromKg: num(o, 'fromKg', path, 0, 1000), reason: oneOf(o, 'reason', ['aboveBand', 'belowBand', 'overBodyWeight'] as const, path) };
}

export function actual(x: unknown, path: string): ActualSet {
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
    // Story 39 (S-A3): PB-5.9's rest he cut short. Added in 0.37.5 and dropped by every restore since.
    ...(o.restCutSec != null ? { restCutSec: num(o, 'restCutSec', path, 0, 3600) } : {}),
  };
}

export function exercise(x: unknown, path: string): SessionExercise {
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
    // Story 39 (W-B9, optional; schemaVersion stays 1).
    ...(typeof o.partId === 'string' ? { partId: str(o, 'partId', path, 120) } : {}),
    ...(o.heavyOk === true ? { heavyOk: true } : {}),
    // Story 33 (optional; schemaVersion stays 1).
    ...(o.rirTest === true ? { rirTest: true } : {}),
    ...(typeof o.machineId === 'string' ? { machineId: str(o, 'machineId', path, 100) } : {}),
    ...(o.machineRatio != null ? { machineRatio: num(o, 'machineRatio', path, PB_LOADS.machineRatio[0], PB_LOADS.machineRatio[1]) } : {}),
    // Story 24 (PB-5.7): supersets.
    ...(o.pairWith != null ? { pairWith: oneOf(o, 'pairWith', ['A1', 'A2', 'B', ...EXTRA_SLOTS] as const, path) } : {}),
    ...(o.single === true ? { single: true } : {}),
    // Story 32 (optional; schemaVersion stays 1).
    ...(o.feltOff === true ? { feltOff: true as const } : {}),
    // Story 27's "I need more time" count was dropped by restore before Story 32.
    ...(o.restMore != null ? { restMore: Math.round(num(o, 'restMore', path, 0, 100)) } : {}),
    ...(o.originalPrescription != null
      ? { originalPrescription: list(o.originalPrescription, `${path}.originalPrescription`).map((s, i) => prescribed(s, `${path}.originalPrescription[${i}]`)) }
      : {}),
  };
}

export function session(x: unknown, i: number): WorkoutSession {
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
    // Story 39 (S-B10, optional; schemaVersion stays 1).
    ...(o.editedAt != null ? { editedAt: num(o, 'editedAt', p, 0) } : {}),
    // Story 16 §3.4 (optional).
    ...(o.note != null ? { note: str(o, 'note', p, 1000) } : {}),
    ...(o.noteSavedAt != null ? { noteSavedAt: num(o, 'noteSavedAt', p, 0) } : {}),
    ...(o.skipReason === 'deload' ? { skipReason: 'deload' as const } : {}),
    ...(typeof o.gymId === 'string' ? { gymId: str(o, 'gymId', p, 100) } : {}),
    ...(o.stayAck != null ? { stayAck: num(o, 'stayAck', p, 0) } : {}),
    ...(o.own === true ? { own: true as const } : {}),
    // Story 32 (optional; schemaVersion stays 1).
    ...(o.fit != null ? { fit: fitOf(o.fit, `${p}.fit`) } : {}),
  };
}

export function choice(x: unknown, i: number): SlotChoice {
  const p = `slotChoices[${i}]`;
  const o = obj(x, p);
  return { slotKey: str(o, 'slotKey', p, 30), exerciseId: str(o, 'exerciseId', p, 60), chosenAt: num(o, 'chosenAt', p) };
}

/** Story 23: one machine photo. Only JPEG/PNG data URLs, at most ~2 MB each. */
export function machinePhotoRow(x: unknown, i: number): { id: string; dataUrl: string } {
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
export function planChange(x: unknown, i: number): PlanChange {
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

export function coachNote(x: unknown, i: number): CoachNote {
  const p = `coachNotes[${i}]`;
  const o = obj(x, p);
  const source = o.source === 'ask' ? 'ask' : o.source === 'report' ? 'report' : fail(p, 'source');
  return { text: str(o, 'text', p, 400), source, sessionId: o.sessionId == null ? null : str(o, 'sessionId', p), createdAt: num(o, 'createdAt', p, 0) };
}

export function coachMessage(x: unknown, i: number): CoachChatMessage {
  const p = `coachMessages[${i}]`;
  const o = obj(x, p);
  const from = o.from === 'me' ? 'me' : o.from === 'philip' ? 'philip' : fail(p, 'from');
  // Story 29 (optional; schemaVersion stays 1).
  return { from, text: str(o, 'text', p, 2000), at: num(o, 'at', p, 0), ...(o.outside === true ? { outside: true } : {}) };
}

/** Story 32 (PB-5.8): a time-fitted session's minutes, or a "Low battery" day. */
function fitOf(x: unknown, path: string): { minutes: number; low?: true } {
  const o = obj(x, path);
  return { minutes: num(o, 'minutes', path, 10, 240), ...(o.low === true ? { low: true as const } : {}) };
}
