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
import type { LoggedPr, SessionExercise, TmRecord, TrainingProgram, WorkoutSession, YMD } from '../../db/types';
import { enteredPrPoints, type PrPoint } from './progress';
import { LIFTS, TM_SHARE } from './program';
import { toYmd } from '../date';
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
  | { kind: 'away'; days: number }
  /** Story 31.2: his training max stepped up after a cycle he hit (PB-4.13): the record follows it. */
  | { kind: 'tm'; tmKg: number };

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
  /** Story 31.2: earned training-max steps, as the 1RM they imply (TM ÷ TM share). Only ever raise the line. */
  tmSteps?: readonly { date: YMD; oneRmKg: number; tmKg: number }[];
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
  const steps = [...(input.tmSteps ?? [])].filter((t) => t.date >= start.date).sort((a, b) => a.date.localeCompare(b.date));
  let ti = 0;
  /** Story 31.2: a TM step he earned is evidence: the line rises to the 1RM it implies (never lowers it). */
  const takeSteps = (until: YMD | null) => {
    while (ti < steps.length && (until === null || steps[ti]!.date <= until)) {
      const st = steps[ti++]!;
      // A step closes a cycle he trained, so it also counts as training for the time-away rule.
      if (st.date > lastTrained) lastTrained = st.date;
      if (st.oneRmKg <= value) continue;
      value = st.oneRmKg;
      pending = null;
      low = [];
      pts.push({ date: st.date, kg: r1(value), source: 'model', why: { kind: 'tm', tmKg: st.tmKg } });
    }
  };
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
    // TM steps dated up to this week's last session come first (a cycle can start mid-week).
    takeSteps(last.date);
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
      /**
       * Story 39 (G-B7): PRs land in date order, session by session. They used to be applied only up
       * to the week's FIRST session, so when the lift came twice in one week a PR logged in between
       * arrived a week late -- after the second session's evidence had already pulled the line down,
       * which is how the record could fall right after he set one.
       */
      takePrs(d.date);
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
  takeSteps(null);
  return pts.sort((a, b) => a.date.localeCompare(b.date));
}

/** Story 31.2: when a lift's record reaches its cycle target at the planned pace (PB-8.2 line, anchored at the record). */
export type RecordDate = { kind: 'reached' } | { kind: 'date'; date: YMD } | { kind: 'off' } | { kind: 'none' };

export function recordDate(last: RecordPoint | null, line: { target: number; perWeek: number } | null): RecordDate {
  if (!last || !line) return { kind: 'none' };
  if (last.kg >= line.target) return { kind: 'reached' };
  if (line.perWeek <= 0) return { kind: 'off' };
  return { kind: 'date', date: addDays(last.date, Math.ceil(((line.target - last.kg) / line.perWeek) * 7)) };
}

/** Story 31.2: all Big 4 together: the latest lift's date (reached when all are). */
export function combinedRecordDate(dates: readonly RecordDate[]): RecordDate {
  if (!dates.length || dates.some((d) => d.kind === 'none')) return { kind: 'none' };
  if (dates.some((d) => d.kind === 'off')) return { kind: 'off' };
  const ds = dates.filter((d): d is { kind: 'date'; date: YMD } => d.kind === 'date').map((d) => d.date).sort();
  return ds.length ? { kind: 'date', date: ds[ds.length - 1]! } : { kind: 'reached' };
}

/**
 * Story 31 (PB-8.7): the first entered PR starts the line; later re-tests and logged PRs are green points. A re-test
 * made from a logged PR ("Use it for my training max?") is the same record, so it isn't drawn twice.
 */
export function recordInputs(lift: LiftId, prs: readonly PrPoint[], program: Pick<TrainingProgram, 'loggedPrs'>): { start: PrInput | null; prs: PrInput[] } {
  const entered = prs.filter((p) => p.lift === lift);
  const logged: LoggedPr[] = (program.loggedPrs ?? []).filter((p) => p.lift === lift);
  const [first, ...later] = entered;
  const retests = later.filter((r) => !logged.some((l) => l.date === r.date && Math.abs(l.oneRmKg - r.oneRmKg) <= 1));
  return {
    start: first ? { date: first.date, oneRmKg: first.oneRmKg } : null,
    prs: [...retests.map((r) => ({ date: r.date, oneRmKg: r.oneRmKg })), ...logged.map((l) => ({ date: l.date, oneRmKg: l.oneRmKg, kg: l.kg, reps: l.reps }))],
  };
}

/** Story 31.2: earned TM steps (PB-4.13 "cycle" rows that went up), as the 1RM they imply. */
export function tmStepsFor(lift: LiftId, records: readonly TmRecord[]): { date: YMD; oneRmKg: number; tmKg: number }[] {
  const rows = records.filter((r) => r.lift === lift).sort((a, b) => a.createdAt - b.createdAt);
  const out: { date: YMD; oneRmKg: number; tmKg: number }[] = [];
  let prev: number | null = null;
  for (const r of rows) {
    if (r.reason === 'cycle' && prev !== null && r.tmKg > prev) out.push({ date: toYmd(new Date(r.createdAt)), oneRmKg: Math.round((r.tmKg / TM_SHARE) * 10) / 10, tmKg: r.tmKg });
    prev = r.tmKg;
  }
  return out;
}

/** Story 31.2: every Big-4 record line from the stored data (Strength charts, strength date, Home tile). */
export function recordLines(d: {
  sessions: readonly WorkoutSession[];
  tmHistory: readonly TmRecord[];
  program: Pick<TrainingProgram, 'loggedPrs'>;
  profile: { trainingStart?: string | null; trainingYears?: number | null } | null;
  liftOf: (exerciseId: string) => LiftId | null;
}): Record<LiftId, RecordPoint[]> {
  const prs = enteredPrPoints(d.tmHistory);
  return Object.fromEntries(
    LIFTS.map((lift) => [lift, recordLine({ lift, sessions: d.sessions, liftOf: d.liftOf, ...recordInputs(lift, prs, d.program), profile: d.profile, tmSteps: tmStepsFor(lift, d.tmHistory) })]),
  ) as Record<LiftId, RecordPoint[]>;
}
