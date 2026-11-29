/**
 * Story 18 (D-041): turns projected sessions into the Progress estimation table and the CSV rows.
 * Pure. Display words come in through `labels`/`names` so the strings stay in the i18n pack.
 */
import type { TrainingProgram, YMD } from '../../db/types';
import { addDays, daysBetween, startOfWeek, weekdayOf } from '../date';
import { infoFor } from './sessionLog';
import { startRule } from './startLoad';
import { KG_PER_LB, type PlateUnit } from './plates';
import { DAY_LIFT, LIFTS, type LiftId } from './program';
import type { ExerciseId } from './exercises';
import type { ProjectedSession, SetGroup } from './projection';

export const ESTIMATE_WEEKS = 4;

/** Barbell main lifts load in the plate unit; dumbbells and machines in the dumbbell unit. */
export const unitFor = (slot: string, program: Pick<TrainingProgram, 'bar' | 'weightUnit'>): PlateUnit => (slot === 'main' ? program.bar.plateUnit : program.weightUnit);

/** kg to 0.1 (trailing .0 dropped), lb to whole pounds. */
export function weightIn(kg: number, unit: PlateUnit): string {
  if (unit === 'lb') return String(Math.round(kg / KG_PER_LB));
  const v = Math.round(kg * 10) / 10;
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

export type LoadStyle = 'plain' | 'pair' | 'bodyweight' | 'assist';

export function loadStyle(exerciseId: string): LoadStyle {
  const info = infoFor(exerciseId);
  if (info.bodyweight) return 'bodyweight';
  if (info.pair) return 'pair';
  try {
    if (startRule(exerciseId as ExerciseId).kind === 'assist') return 'assist';
  } catch {
    // An exercise from an older log without a starting rule: a plain load.
  }
  return 'plain';
}

/**
 * One set group as the table shows it: `100×5×3`, `85×5+`, `2×22×10×3` (per hand), `BW×8×3`,
 * `BW+5×8×3`, `assist 20×8×3`, `45s×3` (timed). One set drops the `×1`; warm-ups end in `*`.
 */
export function groupText(g: SetGroup, style: LoadStyle, unit: PlateUnit): string {
  const w = g.kg === null ? '?' : weightIn(g.kg, unit);
  let load: string | null;
  if (style === 'bodyweight') load = g.kg !== null && g.kg > 0 ? `BW+${w}` : 'BW';
  else if (style === 'pair') load = `2×${w}`;
  else if (style === 'assist') load = g.kg === null ? '?' : `assist ${w}`;
  else load = w;
  const reps = g.timed ? `${g.reps}s` : `${g.reps}${g.plus ? '+' : ''}`;
  const sets = g.sets > 1 ? `×${g.sets}` : '';
  return `${load}×${reps}${sets}${g.warmup ? '*' : ''}`;
}

/* ---------------- Table ---------------- */

export interface EstimateWeek {
  /** 1–4 */
  n: number;
  from: YMD;
  to: YMD;
  /** Some session in it belongs to a cycle that hasn't started (assumes every lift hits). */
  projected: boolean;
  /** Every session in it is a deload. */
  deload: boolean;
}

export type EstimateCell =
  | { kind: 'empty' }
  | { kind: 'deload' }
  | { kind: 'needsTm' }
  | { kind: 'sets'; lines: string[]; done: boolean; projected: boolean };

export interface EstimateRow {
  exerciseId: string;
  main: boolean;
  cells: EstimateCell[];
}

export interface EstimateTable {
  weeks: EstimateWeek[];
  rows: EstimateRow[];
  /** Some exercise loads in a different unit than the barbell. */
  mixedUnits: boolean;
}

/** Calendar weeks (Monday start) beginning with the week of `today`. */
export function estimateWeeks(today: YMD, n = ESTIMATE_WEEKS): { from: YMD; to: YMD }[] {
  const start = startOfWeek(today);
  return Array.from({ length: n }, (_, i) => ({ from: addDays(start, i * 7), to: addDays(start, i * 7 + 6) }));
}

export function buildEstimateTable(sessions: readonly ProjectedSession[], today: YMD, program: Pick<TrainingProgram, 'bar' | 'weightUnit'>): EstimateTable {
  const ranges = estimateWeeks(today);
  const inWeek = ranges.map((r) => sessions.filter((s) => s.date >= r.from && s.date <= r.to));
  const weeks: EstimateWeek[] = ranges.map((r, i) => {
    const list = inWeek[i] ?? [];
    return { n: i + 1, ...r, projected: list.some((s) => s.status === 'projected'), deload: list.length > 0 && list.every((s) => s.deload) };
  });

  // Rows: main lifts (Squat, Bench, RDL, OHP order), then accessories in the order they first come up.
  const order: { id: string; main: boolean; rank: number }[] = [];
  const seen = new Set<string>();
  const liftRank = (l: LiftId) => LIFTS.indexOf(l);
  sessions.forEach((s, si) =>
    s.exercises.forEach((e, ei) => {
      if (seen.has(e.exerciseId)) return;
      seen.add(e.exerciseId);
      const main = e.slot === 'main';
      order.push({ id: e.exerciseId, main, rank: main ? liftRank(DAY_LIFT[s.day]) * 100 + si : 10_000 + si * 10 + ei });
    }),
  );
  order.sort((a, b) => a.rank - b.rank);

  let mixedUnits = false;
  const rows: EstimateRow[] = order.map(({ id, main }) => {
    const unit = unitFor(main ? 'main' : 'acc', program);
    if (!main && unit !== program.bar.plateUnit) mixedUnits = true;
    const style = loadStyle(id);
    const cells: EstimateCell[] = weeks.map((w, i) => {
      const list = inWeek[i] ?? [];
      if (w.deload) return { kind: 'deload' };
      const withIt = list.filter((s) => s.exercises.some((e) => e.exerciseId === id) && !s.deload);
      if (withIt.length === 0) return list.some((s) => s.needsTm && !s.deload) ? { kind: 'needsTm' } : { kind: 'empty' };
      const lines = withIt.flatMap((s) => s.exercises.filter((e) => e.exerciseId === id).flatMap((e) => e.groups.map((g) => groupText(g, style, unit))));
      return { kind: 'sets', lines, done: withIt.every((s) => s.status === 'done'), projected: withIt.some((s) => s.status === 'projected') };
    });
    return { exerciseId: id, main, cells };
  });
  return { weeks, rows, mixedUnits };
}

/* ---------------- CSV (RFC 4180, UTF-8 BOM, CRLF) ---------------- */

export type ExportRange = 'today' | 'weekFull' | 'weekRest' | '4w';

/** Dates covered by an export range (inclusive). 4 weeks = today to the end of the fourth calendar week. */
export function exportDates(range: ExportRange, today: YMD): { from: YMD; to: YMD } {
  const start = startOfWeek(today);
  switch (range) {
    case 'today':
      return { from: today, to: today };
    case 'weekFull':
      return { from: start, to: addDays(start, 6) };
    case 'weekRest':
      return { from: today, to: addDays(start, 6) };
    case '4w':
      return { from: today, to: addDays(start, ESTIMATE_WEEKS * 7 - 1) };
  }
}

export const exportFileName = (range: ExportRange, today: YMD): string =>
  `philip-workout-${today}-${range === 'today' ? 'today' : range === '4w' ? '4w' : 'week'}.csv`;

export interface CsvLabels {
  header: readonly [string, string, string, string, string, string, string, string, string, string, string];
  weekdays: readonly string[]; // Sunday first
  kind: Record<SetGroup['kind'], string>;
  status: Record<'done' | 'planned' | 'deload' | 'projected', string>;
  unitHand: string; // "{unit} per hand"
  unitAdded: string; // "{unit} added"
  unitAssist: string; // "{unit} assist"
  bodyweight: string;
  seconds: string; // "{n} s"
}

export function csvField(v: string | number): string {
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: readonly (readonly (string | number)[])[]): string {
  return `﻿${rows.map((r) => r.map(csvField).join(',')).join('\r\n')}\r\n`;
}

const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);

/** One CSV row per set group, every session in date order. */
export function workoutCsvRows(
  sessions: readonly ProjectedSession[],
  today: YMD,
  program: Pick<TrainingProgram, 'bar' | 'weightUnit'>,
  labels: CsvLabels,
  names: { exercise: (id: string) => string; dayLift: (day: number, lift: LiftId) => string },
): string[][] {
  const start = startOfWeek(today);
  const out: string[][] = [[...labels.header]];
  for (const s of sessions) {
    const week = `W${Math.floor(daysBetween(start, s.date) / 7) + 1}`;
    const status = s.status === 'done' ? labels.status.done : s.deload ? labels.status.deload : s.status === 'projected' ? labels.status.projected : labels.status.planned;
    const weekday = labels.weekdays[weekdayOf(s.date)] ?? '';
    for (const e of s.exercises) {
      const unit = unitFor(e.slot, program);
      const style = loadStyle(e.exerciseId);
      for (const g of e.groups) {
        let weight = g.kg === null ? '' : weightIn(g.kg, unit);
        let unitText: string = unit;
        if (style === 'pair') unitText = fill(labels.unitHand, { unit });
        else if (style === 'assist') unitText = fill(labels.unitAssist, { unit });
        else if (style === 'bodyweight') {
          if (g.kg !== null && g.kg > 0) unitText = fill(labels.unitAdded, { unit });
          else {
            weight = '';
            unitText = labels.bodyweight;
          }
        }
        const reps = g.timed ? fill(labels.seconds, { n: String(g.reps) }) : `${g.reps}${g.plus ? '+' : ''}`;
        out.push([s.date, weekday, week, names.dayLift(s.day, s.lift), names.exercise(e.exerciseId), labels.kind[g.kind], weight, unitText, reps, String(g.sets), status]);
      }
    }
  }
  return out;
}
