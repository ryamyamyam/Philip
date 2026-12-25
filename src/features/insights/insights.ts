/**
 * Story 28 (D-051): Talk to Philip › Weekly check-in, Monthly review, Long-term. The numbers come from
 * the app (pure, tested); Gemini only writes them up in Philip's voice, by the playbook, and ends with
 * three things for next week. Without AI he still gets the numbers (and can copy them for Claude).
 */
import type { WorkoutSession, YMD } from '../../db/types';
import { addDays, daysBetween } from '../../lib/date';
import { LOAD_RULE } from '../../lib/training/exercises';
import { REPLAN_LABEL } from '../../i18n/labels';
import { PLAYBOOK_PROMPT, splitOutside } from '../../lib/playbook/prompt';
import { restByKind, sessionRest } from '../../lib/training/restActual';
import { e1rmSeries, mainIds } from '../../lib/strength/e1rm';
import { LIFTS, type LiftId } from '../../lib/training/program';
import { trendKg } from '../../lib/weightTrend';

export type Period = 'week' | 'month' | 'long';
export const PERIODS: readonly Period[] = ['week', 'month', 'long'];
/** Longest look-back for "Long-term" (days). */
export const LONG_MAX_DAYS = 365;

export interface DayFood {
  date: YMD;
  calories: number;
  proteinG: number;
}

export interface InsightInput {
  period: Period;
  today: YMD;
  /** Start of the current goal (Long-term starts there; null = the first log). */
  goalStart: YMD | null;
  /** Food totals per logged day (days with no entries are absent). */
  foods: readonly DayFood[];
  /** The day's targets (null = no plan that day). */
  target: (date: YMD) => { calories: number; proteinG: number } | null;
  sessions: readonly WorkoutSession[];
  weights: readonly { date: YMD; weightKg: number }[];
  /** ISO weekdays he trains on (1 = Mon). */
  trainingDays: readonly number[];
  /** The goal's planned weight change per week (kg; null = no goal). */
  goalKgPerWeek: number | null;
}

export interface Insight {
  period: Period;
  from: YMD;
  to: YMD;
  days: number;
  food: { logged: number; avgKcal: number; avgTargetKcal: number | null; avgProteinG: number; avgTargetProteinG: number | null; proteinDays: number } | null;
  training: { done: number; planned: number };
  lifts: { lift: LiftId; fromKg: number; toKg: number }[];
  /**
   * Story 37 (PB-5.9): how long his sessions really ran and how much of that was rest, from the tick
   * stamps. Null when no session in the range carries them (they start with Story 23, 2026-12-06).
   */
  rest: { sessions: number; medianSpanMin: number; restSharePct: number | null; betweenSetsSec: number | null; orderedSec: number | null } | null;
  weight: { fromKg: number; toKg: number; perWeekKg: number; goalPerWeekKg: number | null } | null;
}

/** Protein counts as hit at this share of the target. */
export const PROTEIN_HIT = 0.9;

const isoWeekday = (d: YMD): number => {
  const w = new Date(`${d}T12:00:00`).getDay();
  return w === 0 ? 7 : w;
};
const r1 = (n: number) => Math.round(n * 10) / 10;

export function periodRange(period: Period, today: YMD, goalStart: YMD | null, firstLog: YMD | null): { from: YMD; to: YMD } {
  if (period === 'week') return { from: addDays(today, -6), to: today };
  if (period === 'month') return { from: addDays(today, -29), to: today };
  const earliest = addDays(today, -(LONG_MAX_DAYS - 1));
  const start = goalStart ?? firstLog ?? addDays(today, -29);
  return { from: start < earliest ? earliest : start > today ? today : start, to: today };
}

export function computeInsight(i: InsightInput): Insight {
  const firstLog = [...i.foods.map((f) => f.date), ...i.sessions.map((s) => s.date), ...i.weights.map((w) => w.date)].sort()[0] ?? null;
  const { from, to } = periodRange(i.period, i.today, i.goalStart, firstLog);
  const days = daysBetween(from, to) + 1;
  const inRange = (d: YMD) => d >= from && d <= to;

  // Food: averages over the days he logged (a blank day is "not logged", not zero calories).
  const foods = i.foods.filter((f) => inRange(f.date) && f.calories > 0);
  let food: Insight['food'] = null;
  if (foods.length) {
    const targets = foods.map((f) => i.target(f.date));
    const withT = targets.filter((x): x is { calories: number; proteinG: number } => x !== null);
    const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    food = {
      logged: foods.length,
      avgKcal: Math.round(avg(foods.map((f) => f.calories))),
      avgTargetKcal: withT.length ? Math.round(avg(withT.map((x) => x.calories))) : null,
      avgProteinG: Math.round(avg(foods.map((f) => f.proteinG))),
      avgTargetProteinG: withT.length ? Math.round(avg(withT.map((x) => x.proteinG))) : null,
      proteinDays: foods.filter((f, k) => {
        const tg = targets[k];
        return !!tg && f.proteinG >= tg.proteinG * PROTEIN_HIT;
      }).length,
    };
  }

  // Training: finished workouts (any mode) against his training weekdays in the range.
  const done = i.sessions.filter((s) => s.status === 'done' && inRange(s.date)).length;
  let planned = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) if (i.trainingDays.includes(isoWeekday(d))) planned++;

  // Big 4: best e1RM at the start of the range (latest before or first inside) to the latest.
  const lifts: Insight['lifts'] = [];
  for (const lift of LIFTS) {
    const s = e1rmSeries(i.sessions, mainIds(lift), true).filter((p) => p.date <= to);
    const last = s[s.length - 1];
    const before = [...s].reverse().find((p) => p.date < from) ?? s.find((p) => inRange(p.date));
    if (last && before && inRange(last.date)) lifts.push({ lift, fromKg: r1(before.e1rm), toKg: r1(last.e1rm) });
  }

  // Weight: the smoothed trend (PB-6.1), never single weigh-ins.
  const a = trendKg(i.weights, from);
  const b = trendKg(i.weights, to);
  const weight = a !== null && b !== null && days >= 7 ? { fromKg: r1(a), toKg: r1(b), perWeekKg: r1(((b - a) / (days - 1)) * 7), goalPerWeekKg: i.goalKgPerWeek === null ? null : r1(i.goalKgPerWeek) } : null;

  // Rest (PB-5.9): read-only, from the stamps. A session with one stamp says nothing about rest.
  const inRangeDone = i.sessions.filter((s) => s.status === 'done' && inRange(s.date));
  const stamped = inRangeDone.map((s) => sessionRest(s)).filter((r) => r.stamped > 1 && r.spanSec !== null);
  const within = restByKind(inRangeDone).find((r) => r.kind === 'withinExercise');
  const mid = (xs: number[]) => (xs.length ? [...xs].sort((p, q) => p - q)[xs.length >> 1]! : null);
  const spanMid = mid(stamped.map((r) => r.spanSec!));
  const shareMid = mid(stamped.map((r) => r.restShare).filter((v): v is number => v !== null));
  const rest: Insight['rest'] =
    spanMid === null
      ? null
      : {
          sessions: stamped.length,
          medianSpanMin: Math.round(spanMid / 60),
          restSharePct: shareMid === null ? null : Math.round(shareMid * 100),
          betweenSetsSec: within?.medianSec ?? null,
          orderedSec: within?.orderedMedianSec ?? null,
        };

  return { period: i.period, from, to, days, food, training: { done, planned }, lifts, weight, rest };
}

const LIFT_NAME: Record<LiftId, string> = { squat: 'Squat', bench: 'Bench press', rdl: 'Romanian deadlift', ohp: 'Overhead press' };

/** Plain lines of the numbers (for the prompt, and the copy for Claude). */
export function insightText(x: Insight): string {
  const lines = [`Period: ${x.from} to ${x.to} (${x.days} days).`];
  if (x.food) {
    lines.push(`Food logged on ${x.food.logged} of ${x.days} days.`);
    lines.push(`Average on logged days: ${x.food.avgKcal} kcal${x.food.avgTargetKcal !== null ? ` (target ${x.food.avgTargetKcal})` : ''}, protein ${x.food.avgProteinG} g${x.food.avgTargetProteinG !== null ? ` (target ${x.food.avgTargetProteinG})` : ''}.`);
    lines.push(`Protein target (90%+) hit on ${x.food.proteinDays} of ${x.food.logged} logged days.`);
  } else lines.push('No food logged in this period.');
  lines.push(`Workouts done: ${x.training.done} of ${x.training.planned} planned training days.`);
  if (x.lifts.length) lines.push(`Estimated 1-rep max (kg): ${x.lifts.map((l) => `${LIFT_NAME[l.lift]} ${l.fromKg} to ${l.toKg}`).join('; ')}.`);
  else lines.push('No Big 4 sets logged in this period.');
  if (x.rest) {
    const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    lines.push(
      `Sessions ran a median ${x.rest.medianSpanMin} minutes over ${x.rest.sessions} with tick times${x.rest.restSharePct !== null ? `, ${x.rest.restSharePct}% of it resting` : ''}.`,
    );
    if (x.rest.betweenSetsSec !== null) {
      lines.push(`Rest between sets: ${mmss(x.rest.betweenSetsSec)} against ${x.rest.orderedSec === null ? 'no order' : mmss(x.rest.orderedSec)} ordered.`);
    }
  }
  if (x.weight)
    lines.push(
      `Weight trend: ${x.weight.fromKg} kg to ${x.weight.toKg} kg (${x.weight.perWeekKg >= 0 ? '+' : ''}${x.weight.perWeekKg} kg a week)${x.weight.goalPerWeekKg !== null ? `; the goal asks ${x.weight.goalPerWeekKg >= 0 ? '+' : ''}${x.weight.goalPerWeekKg} kg a week` : ''}.`,
    );
  else lines.push('Not enough weigh-ins for a weight trend.');
  return lines.join('\n');
}

const KIND: Record<Period, string> = { week: 'weekly check-in', month: 'monthly review', long: 'long-term review (since this goal started)' };

/** The prompt: Philip writes up the numbers by the playbook. */
export function insightPrompt(x: Insight, brief: string): string {
  return [
    "You are Philip, the lifter's personal strength and nutrition coach: dominant and in charge, but charming and persuasive. Sharp, witty, short sentences. You never scold or shame; when effort dips you make the next step sound irresistible. Never comment on body, weight or appearance. No sexual content. No emoji.",
    'Never diagnose. If anything suggests pain, injury, dizziness or chest symptoms, tell them to stop that activity and see a professional.',
    `Write the lifter's ${KIND[x.period]}. Use ONLY the numbers under "This period" and the brief; never invent numbers. Say how it went (food, training, strength, weight trend against the goal), then what matters most for the goal.`,
    'Then exactly 3 concrete things for the next week, each one short and doable.',
    // Story 29 (D-052, item 7): the button's own label, so the prompt never names a button the app doesn't have.
    `You cannot change the plan here. If the numbers say the plan itself should change (calories, macros, training days or the goal), set "replan" to true and say in one line that "${REPLAN_LABEL}" is where to do it.`,
    LOAD_RULE,
    PLAYBOOK_PROMPT,
    'Reply ONLY with JSON: {"message": string (plain words, max 700 chars), "next": [string, string, string], "replan": boolean, "outside": boolean}.',
    '',
    'This period:',
    insightText(x),
    '',
    brief,
  ].join('\n');
}

const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu;

export function parseInsightReply(raw: unknown): { message: string; outside: boolean; next: string[]; replan: boolean } | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const text = typeof r.message === 'string' ? r.message.replace(EMOJI, '').trim().slice(0, 800) : '';
  if (!text) return null;
  const next = Array.isArray(r.next)
    ? r.next
        .filter((s): s is string => typeof s === 'string')
        .map((s) => s.replace(EMOJI, '').trim().slice(0, 160))
        .filter(Boolean)
        .slice(0, 3)
    : [];
  const { text: message, outside } = splitOutside(text, raw);
  return message ? { message, outside, next, replan: r.replan === true } : null;
}
