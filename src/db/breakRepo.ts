/**
 * Story 19 (D-042, PB-9.1): writes for Time away. Breaks live on the running cycle (`breaks`, optional;
 * backups stay schemaVersion 1). TM changes are appended to tmHistory, never edited; Undo (24 h) appends
 * the old TMs back with reason 'undo'.
 */
import { db, newId, type PhilipDB } from './db';
import type { CycleRecord, TmRecord, WorkoutSession, YMD } from './types';
import { todayYmd, toYmd } from '../lib/date';
import { blockForCycle, LIFTS } from '../lib/training/program';
import { tmsForCycle } from '../lib/training/progress';
import { planDates, trainingDaysOrDefault } from '../lib/training/schedule';
import { breakDays, doneSince, pb9For, shiftedDeadline, trainingDatesIn, UNDO_MS, type BreakActivity, type BreakChoice, type BreakRange, type CycleBreak } from '../lib/training/breaks';

export interface BreakInput extends BreakRange {
  activity: BreakActivity;
  choice: BreakChoice;
}

/** What confirming would do (the sheet's preview); also used by `logBreak`. */
export interface BreakPreview {
  days: number;
  tier: CycleBreak['tier'];
  reentry: CycleBreak['reentry'];
  tmPct: number | null;
  deadlineFrom: YMD | null;
  deadlineTo: YMD | null;
  /** Sessions "Keep my dates" would close. */
  skipCount: number;
  /** The last planned workout (goal day) after the change. */
  goalDayFrom: YMD | null;
  goalDayTo: YMD | null;
  /**
   * Story 20 (D-043): workouts done after the break (he was already back). When > 0 the re-entry and any
   * TM change count as done, and only "Shift everything" is offered (Keep my dates would close upcoming
   * sessions, not the missed ones).
   */
  back: number;
}

async function current(database: PhilipDB) {
  const program = await database.trainingProgram.get('me');
  if (!program || program.currentCycle < 1) return null;
  const cycle = await database.cycles.where('index').equals(program.currentCycle).first();
  if (!cycle) return null;
  const sessions = await database.workoutSessions.toArray();
  return { program, cycle, sessions };
}

type Ctx = NonNullable<Awaited<ReturnType<typeof current>>>;

function skippedRefs(ctx: Ctx, r: BreakRange, today: YMD) {
  const { program, cycle, sessions } = ctx;
  const base = { trainingDays: program.trainingDays ?? null, sessions, cycle: cycle.index, weekDays: program.weekDays ?? null, order: program, breaks: cycle.breaks ?? [] };
  if (r.end < today) {
    // Past: the sessions he would have done are the next ones in line, on the training days he missed.
    const dates = trainingDatesIn(r, program.trainingDays, program.weekDays);
    return planDates({ ...base, today }).slice(0, dates.length).map((p, i) => ({ ...p, date: dates[i] ?? p.date }));
  }
  return planDates({ ...base, today }).filter((p) => p.date >= r.start && p.date <= r.end);
}

function previewFor(ctx: Ctx, raw: BreakInput, today: YMD): BreakPreview {
  const { program, cycle, sessions } = ctx;
  const back = raw.end < today ? doneSince(raw.end, sessions, today) : 0;
  const input: BreakInput = back > 0 ? { ...raw, choice: 'shift' } : raw;
  const days = breakDays(input);
  const pb = pb9For(days, input.activity);
  const perWeek = trainingDaysOrDefault(program.trainingDays).length;
  const skips = skippedRefs(ctx, input, today);
  const deadline = cycle.goal.deadline ?? null;
  const base = { trainingDays: program.trainingDays ?? null, cycle: cycle.index, weekDays: program.weekDays ?? null, order: program };
  const goalBefore = planDates({ ...base, sessions, today, breaks: cycle.breaks ?? [] }).at(-1)?.date ?? null;
  const fakeSkipped = skips.map((p) => ({ cycle: cycle.index, week: p.week, day: p.day, status: 'skipped', date: p.date }) as WorkoutSession);
  const after = planDates({ ...base, sessions: input.choice === 'keep' ? [...sessions, ...fakeSkipped] : sessions, today, breaks: [...(cycle.breaks ?? []), input] });
  return {
    days,
    tier: pb.tier,
    reentry: pb.weeks > 0 && back === 0 ? { sessions: pb.weeks * perWeek, loadPct: pb.loadPct, volume: pb.volume } : null,
    tmPct: back === 0 ? pb.tmPct : null,
    deadlineFrom: deadline,
    deadlineTo: input.choice === 'shift' ? shiftedDeadline(deadline, input) : deadline,
    skipCount: skips.length,
    goalDayFrom: goalBefore,
    goalDayTo: after.at(-1)?.date ?? null,
    back,
  };
}

export async function previewBreak(input: BreakInput, database: PhilipDB = db, today: YMD = todayYmd()): Promise<BreakPreview | null> {
  const ctx = await current(database);
  return ctx ? previewFor(ctx, input, today) : null;
}

/** Confirms a break: writes it on the cycle and applies the chosen schedule change and PB-9.1. */
export async function logBreak(raw: BreakInput, database: PhilipDB = db, today: YMD = todayYmd(), now = Date.now()): Promise<CycleBreak | null> {
  return database.transaction('rw', [database.trainingProgram, database.cycles, database.workoutSessions, database.tmHistory], async () => {
    const ctx = await current(database);
    if (!ctx) return null;
    const { cycle } = ctx;
    const p = previewFor(ctx, raw, today);
    // Story 20: already back → shift only (the preview forced it too).
    const input: BreakInput = p.back > 0 ? { ...raw, choice: 'shift' } : raw;
    const skippedIds: string[] = [];
    if (input.choice === 'keep') {
      for (const r of skippedRefs(ctx, input, today)) {
        const id = newId();
        skippedIds.push(id);
        await database.workoutSessions.put({
          id,
          date: r.date,
          cycle: cycle.index,
          block: blockForCycle(cycle.index),
          week: r.week,
          day: r.day,
          status: 'skipped',
          estMinutes: 0,
          startedAt: now,
          finishedAt: now,
          exercises: [],
        });
      }
    }
    const tmBefore: CycleBreak['undo']['tmBefore'] = [];
    if (p.tmPct !== null) {
      const tms = tmsForCycle(await database.tmHistory.toArray(), cycle.index);
      for (const lift of LIFTS) {
        const tm = tms[lift];
        if (tm === null) continue;
        tmBefore.push({ lift, tmKg: tm });
        await database.tmHistory.add({ lift, tmKg: Math.round(tm * p.tmPct * 2) / 2, effectiveCycle: cycle.index, reason: 'adjust', createdAt: now } as TmRecord);
      }
    }
    const rec: CycleBreak = {
      start: input.start,
      end: input.end,
      activity: input.activity,
      choice: input.choice,
      tier: p.tier,
      reentry: p.reentry,
      ...(p.back > 0 ? { confessed: { back: p.back } } : {}),
      createdAt: now,
      undo: { deadline: cycle.goal.deadline ?? null, skippedIds, tmBefore },
    };
    const goal = input.choice === 'shift' && p.deadlineTo ? { ...cycle.goal, deadline: p.deadlineTo } : cycle.goal;
    await database.cycles.put({ ...cycle, goal, breaks: [...(cycle.breaks ?? []), rec].sort((a, b) => (a.start < b.start ? -1 : 1)) } as CycleRecord);
    return rec;
  });
}

/** Undo within 24 h of confirming: removes the break and puts back what it changed. */
export async function undoBreak(createdAt: number, database: PhilipDB = db, now = Date.now()): Promise<boolean> {
  if (now - createdAt > UNDO_MS) return false;
  return database.transaction('rw', [database.trainingProgram, database.cycles, database.workoutSessions, database.tmHistory], async () => {
    const ctx = await current(database);
    const b = ctx?.cycle.breaks?.find((x) => x.createdAt === createdAt);
    if (!ctx || !b) return false;
    for (const id of b.undo.skippedIds) {
      const s = await database.workoutSessions.get(id);
      if (s && s.status === 'skipped' && s.exercises.length === 0) await database.workoutSessions.delete(id);
    }
    for (const t of b.undo.tmBefore) {
      await database.tmHistory.add({ lift: t.lift, tmKg: t.tmKg, effectiveCycle: ctx.cycle.index, reason: 'undo', createdAt: now } as TmRecord);
    }
    const goal = b.choice === 'shift' ? { ...ctx.cycle.goal, ...(b.undo.deadline ? { deadline: b.undo.deadline } : {}) } : ctx.cycle.goal;
    await database.cycles.put({ ...ctx.cycle, goal, breaks: (ctx.cycle.breaks ?? []).filter((x) => x.createdAt !== createdAt) });
    return true;
  });
}

/** "No" to "Were you away?": not asked again for a gap starting that day (Story 20: every gap is remembered). */
export async function dismissGap(from: YMD, database: PhilipDB = db): Promise<void> {
  const ctx = await current(database);
  if (!ctx) return;
  const all = [...new Set([...(ctx.cycle.breakAskDismissedAll ?? []), from])].sort();
  await database.cycles.put({ ...ctx.cycle, breakAskDismissed: from, breakAskDismissedAll: all });
}

export const cycleStartYmd = (c: CycleRecord): YMD => toYmd(new Date(c.startedAt));
