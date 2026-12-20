/**
 * Story 31 (PB-8.7, D-054): the Strength chart's record line, one per Big-4 lift. The owner's model
 * (2026-12-19/20): a PR is a record and can't go down without a reason, so the line starts at the PR he
 * entered, every logged PR is a green point, and between them Philip models the gain week by week (grey):
 * - each week he trained the lift: + the research rate for his training age (`weeklyGainPct`) × the share of
 *   the planned work sets he did (energy balance doesn't change it, PB-8.7);
 * - a hard set (logged RIR ≤ `evidenceMaxRir`, or a + set) above the line lifts it; a jump over `noisePct`
 *   in one session waits for a second session within `confirmDays`;
 * - it only drops for a reason: two sessions in a row whose firm hard sets (logged RIR, or reps short of the order)
 *   sit more than `noisePct` under it, or
 *   more than `detrainAfterDays` without the lift (`detrainPctPerWeek` per week beyond), or a lower logged test.
 * Light sets ("Leave 5+") are never evidence: they can't see a max. Pure; no Dexie.
 */
import type { SessionExercise, WorkoutSession, YMD } from '../../db/types';
import { addDays, daysBetween, startOfWeek } from '../date';
import { setRir } from '../playbook/effort';
import { e1rmEpley, e1rmLogged, PB_STRENGTH, trainingYearsOn, weeklyGainPct } from '../playbook/rules';
import type { LiftId } from './program';
import { setsBefore } from './e1rmPoints';

export type RecordWhy =
  | { kind: 'start' }
  | { kind: 'logged'; kg: number; reps: number }
  | { kind: 'model'; stepKg: number; done: number; planned: number }
  | { kind: 'hard'; kg: number; reps: number }
  | { kind: 'low'; kg: number }
  | { kind: 'away'; days: number };

export interface RecordPoint {
  date: YMD;
  kg: number;
  /** start = the entered PR (red), logged = a PR he did and logged (green), model = Philip's estimate (grey). */
  source: 'start' | 'logged' | 'model';
  why: RecordWhy;
}

export interface PrInput {
  date: YMD;
  oneRmKg: number;
  /** The set he logged (a re-test or "Log a PR"); absent for the setup PR. */
  kg?: number;
  reps?: number;
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/** The planned and done work sets of one main-lift exercise (skipped = none done). */
function setCounts(ex: SessionExercise): { done: number; planned: number } {
  const work = ex.prescription.filter((p) => p.kind !== 'warmup' && !p.timed);
  if (ex.skipped) return { done: 0, planned: work.length };
  const done = work.filter((p) => ex.actual.some((a) => a.order === p.order && a.done && a.reps !== null && a.reps > 0)).length;
  return { done, planned: work.length };
}

/**
 * The best e1RM from this exercise's hard sets, or null. A logged RIR `slipRirGap` or more harder than ordered
 * (ordered "Leave 5+", logged 0) reads as a possible slip and is no evidence.
 */
export function hardSetE1rm(ex: Pick<SessionExercise, 'actual' | 'prescription'>): HardSet | null {
  let best: HardSet | null = null;
  for (const a of ex.actual) {
    const p = ex.prescription.find((x) => x.order === a.order);
    if (!p || p.kind === 'warmup' || p.timed || !a.done || a.kg === null || a.reps === null || a.kg <= 0) continue;
    let v: number | null = null;
    // Firm = he measured it (logged RIR) or fell short of the order; a + set read at the order's RIR is not.
    const firm = a.rir !== undefined || a.reps < (p.targetReps ?? p.repMin);
    if (a.rir !== undefined) {
      if (a.rir > PB_STRENGTH.evidenceMaxRir) continue;
      if (p.kind !== 'amrap' && p.rir - a.rir >= PB_STRENGTH.slipRirGap) continue;
      v = e1rmLogged(a.kg, a.reps, a.rir, setsBefore(ex, a.order, a.kg));
    } else if (p.kind === 'amrap') {
      v = e1rmEpley(a.kg, a.reps, setRir(p, a.reps));
    }
    if (v !== null && (!best || v > best.e1rm)) best = { e1rm: v, kg: a.kg, reps: a.reps, firm };
  }
  return best;
}

/**
 * A hard set's e1RM. `firm`: logged RIR or reps short of the order. Only firm sets can lower the line: a + set done
 * at exactly its target reps, read at the order's RIR, says little about how many more he had.
 */
export interface HardSet {
  e1rm: number;
  kg: number;
  reps: number;
  firm: boolean;
}

interface LiftDay {
  date: YMD;
  done: number;
  planned: number;
  hard: HardSet | null;
}

/** One lift's done main-lift sessions, oldest first. */
function liftDays(sessions: readonly WorkoutSession[], lift: LiftId, liftOf: (id: string) => LiftId | null): LiftDay[] {
  const out: LiftDay[] = [];
  for (const s of [...sessions].sort((a, b) => a.date.localeCompare(b.date))) {
    if (s.status !== 'done') continue;
    for (const ex of s.exercises) {
      if (ex.slot !== 'main' || ex.otherMachine || liftOf(ex.exerciseId) !== lift) continue;
      const c = setCounts(ex);
      out.push({ date: s.date, ...c, hard: ex.skipped ? null : hardSetE1rm(ex) });
    }
  }
  return out;
}

/**
 * The record line for one lift. `start` is the first entered PR (setup); `prs` are later re-tests and logged
 * PRs. Without a start PR there is no line (nothing to grow from) and the result is empty.
 */
export function recordLine(input: {
  lift: LiftId;
  sessions: readonly WorkoutSession[];
  liftOf: (exerciseId: string) => LiftId | null;
  start: PrInput | null;
  prs: readonly PrInput[];
  profile: { trainingStart?: string | null; trainingYears?: number | null } | null;
}): RecordPoint[] {
  const { start } = input;
  if (!start) return [];
  const pts: RecordPoint[] = [{ date: start.date, kg: r1(start.oneRmKg), source: 'start', why: { kind: 'start' } }];
  let value = start.oneRmKg;
  let lastTrained: YMD = start.date;
  let pending: { date: YMD; e1rm: number } | null = null;
  let low: number[] = [];

  const days = liftDays(input.sessions, input.lift, input.liftOf).filter((d) => d.date >= start.date);
  const prs = [...input.prs].filter((p) => p.date >= start.date).sort((a, b) => a.date.localeCompare(b.date));
  const weeks = new Map<YMD, LiftDay[]>();
  for (const d of days) {
    const w = startOfWeek(d.date);
    weeks.set(w, [...(weeks.get(w) ?? []), d]);
  }
  let pi = 0;
  const takePrs = (until: YMD | null) => {
    while (pi < prs.length && (until === null || prs[pi]!.date <= until)) {
      const p = prs[pi++]!;
      value = p.oneRmKg;
      pending = null;
      low = [];
      lastTrained = p.date > lastTrained ? p.date : lastTrained;
      pts.push({ date: p.date, kg: r1(value), source: 'logged', why: { kind: 'logged', kg: p.kg ?? p.oneRmKg, reps: p.reps ?? 1 } });
    }
  };

  for (const [, list] of [...weeks.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const first = list[0]!;
    const last = list[list.length - 1]!;
    // Logged PRs before this week's first session come first.
    takePrs(addDays(first.date, -1));
    let why: RecordWhy | null = null;
    // Time away: flat for detrainAfterDays, then detrainPctPerWeek for each further week.
    const gap = daysBetween(lastTrained, first.date);
    if (gap > PB_STRENGTH.detrainAfterDays) {
      const weeksOver = (gap - PB_STRENGTH.detrainAfterDays) / 7;
      value *= Math.max(0, 1 - (PB_STRENGTH.detrainPctPerWeek / 100) * weeksOver);
      why = { kind: 'away', days: gap };
      pending = null;
      low = [];
    }
    // The week's modelled step: the research rate × the share of planned work sets done (capped at 1).
    const done = list.reduce((n, d) => n + d.done, 0);
    const planned = list.reduce((n, d) => n + d.planned, 0);
    const share = planned > 0 ? Math.min(1, done / planned) : 0;
    const years = trainingYearsOn(input.profile, last.date, start.date);
    const step = value * (weeklyGainPct(years) / 100) * share;
    value += step;
    if (!why) why = { kind: 'model', stepKg: r1(step), done, planned };
    // Evidence from hard sets, session by session.
    for (const d of list) {
      if (!d.hard) continue;
      const e = d.hard.e1rm;
      const noise = PB_STRENGTH.noisePct / 100;
      if (e > value) {
        low = [];
        if (e <= value * (1 + noise)) {
          value = e;
          pending = null;
          why = { kind: 'hard', kg: d.hard.kg, reps: d.hard.reps };
        } else if (pending && daysBetween(pending.date, d.date) <= PB_STRENGTH.confirmDays && d.date !== pending.date) {
          value = Math.min(pending.e1rm, e);
          pending = null;
          why = { kind: 'hard', kg: d.hard.kg, reps: d.hard.reps };
        } else {
          pending = { date: d.date, e1rm: e };
        }
      } else if (e < value * (1 - noise) && d.hard.firm) {
        low.push(e);
        if (low.length >= 2) {
          value = low.reduce((s, v) => s + v, 0) / low.length;
          low = [];
          pending = null;
          why = { kind: 'low', kg: r1(value) };
        }
      } else {
        low = [];
      }
    }
    lastTrained = last.date;
    pts.push({ date: last.date, kg: r1(value), source: 'model', why });
  }
  takePrs(null);
  return pts;
}
