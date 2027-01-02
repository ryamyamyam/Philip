/**
 * PB-4.17 (D-066): does measured strength say the training max is too low? Pure.
 *
 * The cycle step (PB-4.15) is the only way a TM rose on its own, at about 2.5 % a cycle, and the day review
 * only ever proposed cuts. So a TM that started low, or was held by a break, stayed low while he lifted more.
 * This reads his measured sets (his logged RIR, or a + set beaten without an answer) and proposes the TM
 * they support, never from one session, never from an estimate built on the TM itself, and never more than
 * `PB_TM_EVIDENCE.maxRaisePct` % at once. The day review shows it; nothing changes until he taps OK.
 */
import type { SessionExercise, WorkoutSession, YMD } from '../../db/types';
import { addDays } from '../date';
import { e1rmEpley, e1rmLogged, PB_TM_EVIDENCE, PB_WAVE } from '../playbook/rules';
import { setsBefore } from './e1rmPoints';
import { MAIN_EXERCISE } from './exercises';
import { mainAfterWork } from './mainOrder';
import { DELOAD_WEEK, DAY_LIFT, type LiftId } from './program';

/** Rounded down to `step`, on whole steps so float error can't push it over (e.g. 92.49999 → 92). */
const floorTo = (x: number, step: number): number => Math.floor(x / step + 1e-9) * step;

/**
 * The best measured e1RM of one main-lift exercise in a session, or null. Counts only work sets done at their
 * full reps with no pain or struggle flag, read with his logged RIR; a + set with no answer counts only when
 * he beat its reps, and then as if taken to failure (a floor under the real max).
 */
export function measuredE1rm(ex: Pick<SessionExercise, 'actual' | 'prescription'>): number | null {
  let best = 0;
  for (const a of ex.actual) {
    const p = ex.prescription.find((x) => x.order === a.order);
    if (!p || p.kind === 'warmup' || p.kind === 'accessory' || p.timed) continue;
    if (!a.done || a.pain || a.kg === null || a.kg <= 0 || a.reps === null || a.reps < p.repMin) continue;
    if (a.flag === 'heavy' || a.flag === 'breath' || a.flag === 'pain' || a.flag === 'stop') continue;
    let v: number | null = null;
    if (a.rir !== undefined && a.rir !== null) v = e1rmLogged(a.kg, a.reps, a.rir, setsBefore(ex, a.order, a.kg));
    else if (p.kind === 'amrap' && a.reps > p.repMin) v = e1rmEpley(a.kg, a.reps, 0);
    if (v !== null && v > best) best = v;
  }
  return best > 0 ? Math.round(best * 10) / 10 : null;
}

/** One session's measured e1RM for a lift (its normal main exercise only), or null. */
export function sessionEvidence(s: WorkoutSession, lift: LiftId): number | null {
  if (s.status !== 'done' || s.week === DELOAD_WEEK || DAY_LIFT[s.day] !== lift || mainAfterWork(s)) return null;
  const ex = s.exercises.find((e) => e.slot === 'main' && e.exerciseId === MAIN_EXERCISE[lift].normal && !e.skipped && !e.otherMachine);
  return ex ? measuredE1rm(ex) : null;
}

export interface TmRaise {
  lift: LiftId;
  fromKg: number;
  toKg: number;
  /** The e1RM the raise rests on: the weaker of his two best measured sessions in the window. */
  evidenceKg: number;
  /** How many sessions in the window had a measured set. */
  sessions: number;
  /** PB-4.18: the bigger regain step applied (a recent tested 1RM sits above this TM's 1RM). */
  regaining: boolean;
}

export interface TmRaiseInput {
  lift: LiftId;
  tmKg: number | null;
  /** Every session (the one just finished included). */
  sessions: readonly WorkoutSession[];
  /** The session the day review is about: it must carry evidence itself, so the proposal follows a lift. */
  session: WorkoutSession;
  /** Only sessions after this day count (the last day of the latest break), if given. */
  since?: YMD | null;
  /** PB-4.18: his best tested 1RM from the last `PB_TM_EVIDENCE.peakDays` days (`recentPeak`), if any. */
  peakKg?: number | null;
}

/** PB-4.18: the best tested 1RM for a lift dated within `peakDays` before `today`, or null. */
export function recentPeak(points: readonly { lift: LiftId; kg: number; date: YMD }[], lift: LiftId, today: YMD): number | null {
  const from = addDays(today, -PB_TM_EVIDENCE.peakDays);
  let best: number | null = null;
  for (const p of points) if (p.lift === lift && p.date >= from && p.date <= today && p.kg > 0 && (best === null || p.kg > best)) best = p.kg;
  return best;
}

/** PB-4.17: the higher TM his measured sets support, or null when they don't support a full step more. */
export function tmRaise(i: TmRaiseInput): TmRaise | null {
  const { lift, tmKg, session } = i;
  if (tmKg === null || !(tmKg > 0)) return null;
  if (sessionEvidence(session, lift) === null) return null;
  const from = addDays(session.date, -PB_TM_EVIDENCE.windowDays);
  const byId = new Map(i.sessions.map((s) => [s.id, s]));
  byId.set(session.id, session);
  const values = [...byId.values()]
    .filter((s) => s.date >= from && s.date <= session.date && (!i.since || s.date > i.since))
    .map((s) => sessionEvidence(s, lift))
    .filter((v): v is number => v !== null)
    .sort((a, b) => b - a);
  if (values.length < PB_TM_EVIDENCE.minSessions) return null;
  const evidenceKg = values[PB_TM_EVIDENCE.minSessions - 1] as number;
  const supported = floorTo(evidenceKg * PB_WAVE.tmShare, 0.5);
  // PB-4.18: regaining strength he had recently is allowed a bigger step; the sets above still bound it.
  const regaining = i.peakKg != null && tmKg < i.peakKg * PB_WAVE.tmShare;
  const pct = regaining ? PB_TM_EVIDENCE.regainRaisePct : PB_TM_EVIDENCE.maxRaisePct;
  const cap = floorTo(tmKg * (1 + pct / 100), 0.5);
  const toKg = Math.min(supported, cap);
  if (toKg - tmKg < PB_TM_EVIDENCE.minGapKg - 1e-9) return null;
  return { lift, fromKg: tmKg, toKg, evidenceKg, sessions: values.length, regaining };
}

/** The last day of the latest break that ended by `today`, or null: only sessions after it are evidence. */
export function evidenceSince(breaks: readonly { end: YMD }[] | undefined, today: YMD): YMD | null {
  const ended = (breaks ?? []).filter((b) => b.end <= today).map((b) => b.end);
  return ended.length ? ended.sort().at(-1) ?? null : null;
}
