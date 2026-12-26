/**
 * Story 19 (D-042, PB-9.1): time away. Pure helpers behind the "Were you away?" prompt, the Time away
 * sheet, the calendar's BREAK days and the re-entry week. Breaks live on the cycle record (optional
 * `breaks`); nothing here writes.
 *
 * The schedule is sequence-based (`planDates`): missed days never skip sessions, they push the rest
 * forward. So "Shift everything" only has to move the goal deadline by the days away; "Keep my dates"
 * closes the sessions that would have fallen in the break (status 'skipped') so the cycle still ends
 * on its old goal day.
 */
import type { IsoWeekday, WeekDays, WorkoutSession, YMD } from '../../db/types';
import { addDays, daysBetween } from '../date';
import { estRir, orderRir, PB_BREAK } from '../playbook/rules';
import { variantShareOf } from './sessionLog';
import type { PlateUnit } from './plates';
import { isTrainingDate } from './schedule';
import type { PlannedSession, Prescribed } from './session';
import { KG_PER_LB } from './plates';

export type BreakActivity = 'none' | 'light' | 'trained';
export type BreakChoice = 'shift' | 'keep';
export type TierId = (typeof PB_BREAK.tiers)[number]['id'];

export interface BreakRange {
  start: YMD;
  end: YMD;
}

export interface CycleBreak extends BreakRange {
  activity: BreakActivity;
  choice: BreakChoice;
  tier: TierId;
  /** Re-entry: this many sessions after the break run at `loadPct` loads and `volume` of the work sets. */
  reentry: { sessions: number; loadPct: number; volume: number } | null;
  createdAt: number;
  /**
   * Story 20 (D-043): told after he was already back (workouts logged after `end`). No re-entry and no TM
   * change: the workouts he did since count as the PB-9.1 re-entry. `back` = workouts done since.
   */
  confessed?: { back: number };
  /**
   * Story 39 (W-A5): a break still to come carries its training-max cut here instead of having it
   * applied the day it was logged. Logging a trip four weeks ahead used to drop the training maxes at
   * once, so every workout between now and the trip was lighter than it should have been. Cleared when
   * the cut is applied, after the break ends.
   */
  pendingTmPct?: number;
  /**
   * What confirming changed, so Undo (24 h) can put it back.
   *
   * Story 39 (W-A6): `shiftDays` and `tmPct` are what THIS break changed, rather than the state it
   * found. Undo used to restore the stored deadline and the stored training maxes outright, so undoing
   * an older break also wiped a newer one's shift. Absent on breaks logged before Story 39, which fall
   * back to the old behaviour.
   */
  undo: {
    deadline: YMD | null;
    skippedIds: string[];
    tmBefore: { lift: string; tmKg: number }[];
    shiftDays?: number;
    tmPct?: number;
  };
}

export const UNDO_MS = 24 * 60 * 60 * 1000;

/** Days away, From and To included. */
export const breakDays = (r: BreakRange): number => daysBetween(r.start, r.end) + 1;

export const inBreak = (date: YMD, breaks: readonly BreakRange[] | undefined): boolean => !!breaks?.some((b) => date >= b.start && date <= b.end);

export interface Pb9 {
  tier: TierId;
  loadPct: number;
  volume: number;
  weeks: number;
  tmPct: number | null;
}

/** PB-9.1: the return plan for a break. Light activity or training elsewhere counts one tier softer. */
export function pb9For(days: number, activity: BreakActivity): Pb9 {
  const tiers = PB_BREAK.tiers;
  let i = tiers.findIndex((t) => days <= t.maxDays);
  if (i < 0) i = tiers.length - 1;
  if (activity !== 'none') i = Math.max(0, i - 1);
  const t = tiers[i]!;
  return { tier: t.id, loadPct: t.loadPct, volume: t.volume, weeks: t.weeks, tmPct: t.tmPct };
}

/** Training dates in a range (the owner's weekdays and one-week move), From and To included. */
export function trainingDatesIn(r: BreakRange, trainingDays: readonly IsoWeekday[] | null | undefined, weekDays?: WeekDays | null): YMD[] {
  const out: YMD[] = [];
  for (let d = r.start; d <= r.end; d = addDays(d, 1)) if (isTrainingDate(d, trainingDays, weekDays)) out.push(d);
  return out;
}

export interface GapInput {
  today: YMD;
  sessions: readonly WorkoutSession[];
  /** The running cycle's start day; null when no cycle runs (then nothing is asked). */
  cycleStart: YMD | null;
  trainingDays: readonly IsoWeekday[] | null | undefined;
  weekDays?: WeekDays | null;
  breaks: readonly BreakRange[] | undefined;
  /** "No" was answered for a gap starting on this day (the newest one only; see `dismissedAll`). */
  dismissedFrom?: YMD | null;
  /**
   * Story 37 (addition 2): every gap start he has answered "No" to. `breakAskDismissed` keeps only the
   * newest, so a gap answered earlier could be asked about again if it became the current one; `pastGaps`
   * already reads the full list and `gapToAsk` now does too.
   */
  dismissedAll?: readonly YMD[];
}

/**
 * The gap to ask about, or null: from the day after the last workout (or the cycle start) to yesterday,
 * at least PB_BREAK.askAfterDays long, with a missed training day and no break already covering it.
 */
export function gapToAsk(i: GapInput & { askAgain?: readonly YMD[] | null }): BreakRange | null {
  if (!i.cycleStart) return null;
  const last = i.sessions.filter((s) => s.date < i.today).reduce<YMD | null>((m, s) => (m === null || s.date > m ? s.date : m), null);
  let from = last && last >= i.cycleStart ? addDays(last, 1) : i.cycleStart;
  /**
   * Story 39 (W-B5): a gap never starts inside a break he has already logged. It could, and the form
   * then refused the very dates the prompt had offered -- "Were you away?" suggesting a range, and
   * "Time away" rejecting it as overlapping. The loop handles breaks that run into each other.
   */
  for (const b of [...(i.breaks ?? [])].sort((a, b2) => (a.start < b2.start ? -1 : 1))) {
    if (b.start <= from && b.end >= from) from = addDays(b.end, 1);
  }
  const to = addDays(i.today, -1);
  if (to < from || breakDays({ start: from, end: to }) < PB_BREAK.askAfterDays) return null;
  /**
   * Story 39 (W-C1): a gap he dismissed is asked about once more when it reaches `askAgainDays`. A
   * two-day gap costs nothing to get wrong; from eight days the return plan starts changing the
   * weights, so it is worth one more ask -- and exactly one.
   */
  const dismissed = i.dismissedFrom === from || (i.dismissedAll ?? []).includes(from);
  const long = breakDays({ start: from, end: to }) >= PB_BREAK.askAgainDays;
  // `askAgain` holds the gaps he waved away while they were still short, which are the only ones worth
  // raising a second time. A "No" given once a gap was already long is his final answer on it.
  if (dismissed && !(long && (i.askAgain ?? []).includes(from))) return null;
  const missed = trainingDatesIn({ start: from, end: to }, i.trainingDays, i.weekDays).filter((d) => !inBreak(d, i.breaks));
  if (missed.length === 0) return null;
  if (i.breaks?.some((b) => b.start <= from && b.end >= to)) return null;
  return { start: from, end: to };
}

/**
 * Story 20 (D-043): earlier gaps in the running cycle he never explained. A gap is the days between two
 * workouts (or the cycle start and the first one), at least PB_BREAK.askAfterDays long, with a missed
 * training day; gaps a break touches, gaps he answered "No" to, and the gap right before today
 * (`gapToAsk`'s job) are left out. Newest first.
 */
export function pastGaps(i: GapInput & { dismissed?: readonly YMD[] | null }): BreakRange[] {
  if (!i.cycleStart) return [];
  const dates = [...new Set(i.sessions.filter((s) => s.status === 'done' && s.date < i.today && s.date >= i.cycleStart!).map((s) => s.date))].sort();
  const out: BreakRange[] = [];
  let prevEnd: YMD = addDays(i.cycleStart, -1);
  for (const d of dates) {
    const r = { start: addDays(prevEnd, 1), end: addDays(d, -1) };
    prevEnd = d;
    if (r.end < r.start || breakDays(r) < PB_BREAK.askAfterDays) continue;
    if (i.dismissedFrom === r.start || i.dismissed?.includes(r.start)) continue;
    if (i.breaks?.some((b) => b.start <= r.end && b.end >= r.start)) continue;
    if (trainingDatesIn(r, i.trainingDays, i.weekDays).length === 0) continue;
    out.push(r);
  }
  return out.reverse();
}

/** Story 20: workouts done after a gap, up to today (he was "already back" when there is at least one). */
export const doneSince = (end: YMD, sessions: readonly WorkoutSession[], today: YMD): number =>
  sessions.filter((s) => s.status === 'done' && s.date > end && s.date <= today).length;

/**
 * The re-entry that applies to the next session, or null: the latest break with a re-entry whose end
 * is before `date`, while fewer than `sessions` workouts were finished after it.
 */
export function activeReentry(breaks: readonly CycleBreak[] | undefined, sessions: readonly WorkoutSession[], date: YMD): { loadPct: number; volume: number; left: number } | null {
  const b = [...(breaks ?? [])].filter((x) => x.reentry && x.end < date).sort((a, c) => (a.end < c.end ? 1 : -1))[0];
  if (!b?.reentry) return null;
  const done = sessions.filter((s) => s.status === 'done' && s.date > b.end && s.date < date).length;
  const left = b.reentry.sessions - done;
  return left > 0 ? { loadPct: b.reentry.loadPct, volume: b.reentry.volume, left } : null;
}

const stepKg = (unit: PlateUnit): number => (unit === 'kg' ? 2.5 : 5 * KG_PER_LB);
const floorStep = (kg: number, unit: PlateUnit): number => {
  const s = stepKg(unit);
  return Math.max(s, Math.round(Math.floor(kg / s + 1e-9) * s * 1000) / 1000);
};

/**
 * PB-9.1 re-entry on a planned session: every load × loadPct (rounded down to the loading step), and
 * work sets × volume (at least one; warm-ups kept). Bodyweight sets keep no load.
 */
export function applyReentry(plan: PlannedSession, r: { loadPct: number; volume: number }, unit: PlateUnit): PlannedSession {
  return {
    ...plan,
    exercises: plan.exercises.map((e) => {
      const warm = e.prescription.filter((p) => p.kind === 'warmup');
      const work = e.prescription.filter((p) => p.kind !== 'warmup');
      const keep = Math.max(1, Math.round(work.length * r.volume));
      // Keep the key set (AMRAP / top) when one exists: drop from the back of the plain sets.
      const key = work.findIndex((p) => p.kind === 'amrap' || p.kind === 'top');
      let kept = work.slice(0, keep);
      if (key >= keep) kept = [...work.slice(0, keep - 1), work[key]!];
      const scale = (kg: number | null, assist?: boolean) => (kg === null || kg <= 0 || assist ? kg : floorStep(kg * r.loadPct, unit));
      // Story 25 (PB-4.11): lighter main sets read as lighter (share and RIR follow the load), and a re-entry
      // set never rates the training max (PB-4.13): an eased week says nothing about the TM.
      const variant = variantShareOf(e.exerciseId);
      const honest = (p: Prescribed, i: number): Prescribed => {
        if (p.kind === 'warmup' || p.kind === 'accessory' || p.pct === null) return p;
        const pct = p.pct * r.loadPct;
        return { ...p, pct, ...(p.kind !== 'amrap' ? { rir: orderRir(estRir(pct, p.repMin, i, variant)) } : {}), rated: undefined };
      };
      return {
        ...e,
        prescription: [...warm, ...kept.map(honest)].map((p, i) => ({ ...p, order: i, kg: scale(p.kg, p.assist), corrected: undefined })),
      };
    }),
  };
}

/** The deadline after "Shift everything": moved by the days away. */
export const shiftedDeadline = (deadline: YMD | null | undefined, r: BreakRange): YMD | null => (deadline ? addDays(deadline, breakDays(r)) : null);
