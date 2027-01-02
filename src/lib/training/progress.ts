/**
 * Where the owner is in the program, from stored records (T-012). Pure.
 * Days are a sequence, not weekdays: "today" is the next day of the current cycle that isn't done
 * or skipped. Missing a calendar day never skips or resets anything.
 */
import type { IsoWeekday, TmRecord, WeekDays, WorkoutSession, YMD } from '../../db/types';
import { daysBetween, startOfWeek, toYmd } from '../date';
import { dayOrderFor, planDates, type DayOrderSource } from './schedule';
import {
  cycleOutcome,
  DAY_LIFT,
  isKeySet,
  ratedOrders,
  LIFTS,
  type CycleOutcome,
  type Day,
  type LiftId,
  type LoggedMainSet,
  type Week,
  TM_SHARE,
} from './program';
import { mainAfterWork } from './mainOrder';

/** TM per lift for a cycle: the latest record (by createdAt) with effectiveCycle ≤ cycle. Missing lift → null. */
export function tmsForCycle(records: readonly TmRecord[], cycle: number): Record<LiftId, number | null> {
  const out: Record<LiftId, number | null> = { squat: null, bench: null, rdl: null, ohp: null };
  const best: Partial<Record<LiftId, TmRecord>> = {};
  for (const r of records) {
    if (r.effectiveCycle > cycle) continue;
    const cur = best[r.lift];
    if (!cur || r.createdAt > cur.createdAt || (r.createdAt === cur.createdAt && (r.id ?? 0) > (cur.id ?? 0))) best[r.lift] = r;
  }
  for (const l of LIFTS) out[l] = best[l]?.tmKg ?? null;
  return out;
}

/** Story 37: the bank the newest row for this lift carries (rows written before Story 37 carry none). */
export function bankFor(tmHistory: readonly TmRecord[], lift: LiftId, cycle: number): number {
  // Story 38: bounded by `effectiveCycle` and tie-broken on `id`, exactly as `tmsForCycle` reads the weight.
  // Read by `createdAt` alone, the bank could come from a later cycle than the training max beside it.
  let best: TmRecord | undefined;
  for (const r of tmHistory) {
    if (r.lift !== lift || r.effectiveCycle > cycle) continue;
    if (!best || r.createdAt > best.createdAt || (r.createdAt === best.createdAt && (r.id ?? 0) > (best.id ?? 0))) best = r;
  }
  return best?.bankKg ?? 0;
}

/**
 * Story 31.2: cycles with a missing (0) training max get it from tmHistory (the TM in force for that cycle). Cycle 1
 * was stored with 0s when it started before setup's calibration, which dropped its sessions from the strength
 * date and showed "–" in "Training max by cycle".
 */
export function withCycleTms<C extends { index: number; tms: Record<LiftId, number> }>(cycles: readonly C[], records: readonly TmRecord[]): C[] {
  return cycles.map((c) => {
    if (LIFTS.every((l) => (c.tms?.[l] ?? 0) > 0)) return c;
    const from = tmsForCycle(records, c.index);
    return { ...c, tms: Object.fromEntries(LIFTS.map((l) => [l, (c.tms?.[l] ?? 0) > 0 ? c.tms[l] : (from[l] ?? 0)])) as Record<LiftId, number> };
  });
}

export interface SessionRef {
  week: Week;
  day: Day;
}

/**
 * Number for the next cycle: one past every cycle seen in records or logs, so a program reset never
 * reuses a number that old session logs already carry.
 */
export function nextCycleIndex(cycles: readonly { index: number }[], sessions: readonly WorkoutSession[]): number {
  return Math.max(0, ...cycles.map((c) => c.index), ...sessions.map((s) => s.cycle)) + 1;
}

/** Next (week, day) to train in a cycle, or null when all 16 sessions are done or skipped. Story 17: days run in `order`. */
export function nextSessionRef(sessions: readonly WorkoutSession[], cycle: number, order?: DayOrderSource | null): SessionRef | null {
  const closed = new Set(
    sessions.filter((s) => s.cycle === cycle && s.status !== 'in_progress').map((s) => `${s.week}-${s.day}`),
  );
  for (const week of [1, 2, 3, 4] as const) {
    for (const day of dayOrderFor(order, cycle, week)) if (!closed.has(`${week}-${day}`)) return { week, day };
  }
  return null;
}

/** The unfinished session to resume, if any (latest started). */
export function inProgress(sessions: readonly WorkoutSession[]): WorkoutSession | null {
  return sessions.filter((s) => s.status === 'in_progress').sort((a, b) => b.startedAt - a.startedAt)[0] ?? null;
}

export interface E1rmPoint {
  date: string;
  lift: LiftId;
  e1rmKg: number;
  /** Story 25 (PB-4.12): the point's set carried his logged RIR (measured), not the order's estimate. */
  measured?: true;
}

/* e1RM points: lib/training/e1rmPoints.ts (Story 21: kept off the first screen). */

/* ---------------- Strength chart dots (OBS-1F8106) ---------------- */

export interface PrPoint {
  date: YMD;
  lift: LiftId;
  oneRmKg: number;
}

/**
 * Red dots: the 1RMs the owner entered — at setup, a first-session calibration or Settings › Re-test.
 * Only the TM is stored (90% of the 1RM, rounded to 0.5 kg), so the 1RM is TM ÷ 0.9 (within ~0.3 kg).
 */
export function enteredPrPoints(records: readonly TmRecord[]): PrPoint[] {
  return records
    .filter((r) => r.reason === 'setup' || r.reason === 'retest')
    .map((r) => ({ date: toYmd(new Date(r.createdAt)), lift: r.lift, oneRmKg: Math.round((r.tmKg / TM_SHARE) * 10) / 10 }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export interface WeeklyE1rm extends E1rmPoint {
  /** Monday of the week. */
  week: YMD;
}

/**
 * Green points: per lift, the best estimated 1RM of each Monday–Sunday week from the main-lift sets
 * logged that week (e1rmPoints, PB-8.1 with RIR). Dated at the session that set it.
 */
export function weeklyE1rm(points: readonly E1rmPoint[]): WeeklyE1rm[] {
  const best = new Map<string, WeeklyE1rm>();
  for (const p of points) {
    const week = startOfWeek(p.date);
    const key = `${p.lift}|${week}`;
    const cur = best.get(key);
    if (!cur || p.e1rmKg > cur.e1rmKg) best.set(key, { ...p, week });
  }
  return [...best.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** x position (0–1) of a date between the first and last date shown; a single date sits in the middle. */
export function datePosition(date: YMD, first: YMD, last: YMD): number {
  const span = daysBetween(first, last);
  return span <= 0 ? 0.5 : daysBetween(first, date) / span;
}

/* ---------------- Home card (T-011) ---------------- */

export type WorkoutCardState =
  | { kind: 'setup' }
  | { kind: 'briefing'; cycle: number }
  | { kind: 'resume'; session: WorkoutSession }
  /** Story 6 §2: today's workout is done; nothing else starts today. */
  | { kind: 'doneToday'; session: WorkoutSession; next: SessionRef | null; nextDate: YMD | null; cycleDone: boolean }
  /** Story 21 (0.21.2): `date` = the day it is planned for (not today = a rest day; he may still train). */
  | { kind: 'next'; cycle: number; week: Week; day: Day; date: YMD | null }
  | { kind: 'cycleDone'; cycle: number };

/**
 * What the Workout card on Home (and the calendar's today box) shows, from stored records.
 * Order: setup → briefing → resume → doneToday → cycleDone → next. One workout a day: a `done`
 * session dated today (sessions keep their start date) blocks starting another; a skipped one doesn't.
 */
export function workoutCardState(
  program: ({ currentCycle: number; trainingDays?: readonly IsoWeekday[]; weekDays?: WeekDays } & DayOrderSource) | null,
  sessions: readonly WorkoutSession[],
  today: YMD,
  /** Story 21 (0.21.2): the cycle's time away, so the next workout's planned date matches the calendar. */
  breaks?: readonly { start: YMD; end: YMD }[],
): WorkoutCardState {
  if (!program) return { kind: 'setup' };
  if (program.currentCycle < 1) return { kind: 'briefing', cycle: 1 };
  const open = inProgress(sessions);
  if (open) return { kind: 'resume', session: open };
  const next = nextSessionRef(sessions, program.currentCycle, program);
  /**
   * Story 39 (W-B7): only a planned workout counts as today's workout. An own-menu session sits
   * outside the program, so logging one and switching back to the plan hid the planned workout for
   * that day behind a "done today" card -- the plan's own session was still waiting to be done.
   */
  const doneToday = sessions
    .filter((s) => s.date === today && s.status === 'done' && !s.own)
    .sort((a, b) => (b.finishedAt ?? b.startedAt) - (a.finishedAt ?? a.startedAt))[0];
  if (doneToday) {
    // Story 39 (W-B6): time away reaches this branch too, or "next" lands inside a break.
    const planned = planDates({ today, trainingDays: program.trainingDays, sessions, cycle: program.currentCycle, weekDays: program.weekDays ?? null, order: program, breaks: breaks ?? [] });
    return { kind: 'doneToday', session: doneToday, next, nextDate: planned[0]?.date ?? null, cycleDone: next === null };
  }
  if (!next) return { kind: 'cycleDone', cycle: program.currentCycle };
  const planned = planDates({ today, trainingDays: program.trainingDays, sessions, cycle: program.currentCycle, weekDays: program.weekDays ?? null, order: program, breaks: breaks ?? [] });
  return { kind: 'next', cycle: program.currentCycle, week: next.week, day: next.day, date: planned[0]?.date ?? null };
}

/* ---------------- Cycle results (TM progression at the next cycle) ---------------- */

/** Each lift's outcome in a cycle, from the main-lift sets of its sessions (§4.5). */
export function cycleOutcomes(sessions: readonly WorkoutSession[], cycle: number): Record<LiftId, CycleOutcome> {
  const sets: Record<LiftId, LoggedMainSet[]> = { squat: [], bench: [], rdl: [], ohp: [] };
  for (const s of sessions) {
    if (s.cycle !== cycle || s.status !== 'done') continue;
    // Story 22 (PB-5.4): a main lift done after other work doesn't count a short key set as a miss.
    const fatigued = mainAfterWork(s);
    for (const ex of s.exercises) {
      if (ex.slot !== 'main') continue;
      const lift = DAY_LIFT[s.day];
      // Story 37: logs frozen before the rated flag existed still have a deciding set (`ratedOrders`).
      const rated = ratedOrders(ex.prescription, s.block, s.week);
      for (const a of ex.actual) {
        const p = ex.prescription.find((x) => x.order === a.order);
        if (!p || p.kind === 'accessory') continue;
        const isRated = rated.has(p.order);
        const decides = isKeySet(p.kind) || isRated;
        if (fatigued && decides && a.done && a.reps !== null && a.reps < p.repMin) continue;
        // Story 25 (PB-4.13): the rated set and his logged RIR (never the order's) feed the outcome.
        sets[lift].push({
          kind: p.kind,
          targetReps: p.repMin,
          actualReps: a.reps,
          done: a.done,
          pain: a.pain,
          ...(isRated ? { rated: true as const } : {}),
          ...(a.rir !== undefined ? { rir: a.rir } : {}),
          orderedRir: p.rir,
        });
      }
    }
  }
  return {
    squat: cycleOutcome(sets.squat),
    bench: cycleOutcome(sets.bench),
    rdl: cycleOutcome(sets.rdl),
    ohp: cycleOutcome(sets.ohp),
  };
}
