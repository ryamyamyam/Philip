/**
 * Story 37 (Part A4, owner approved 2026-12-25): the whole record as plain CSV.
 *
 * The JSON backup is the thing that restores, but it is Philip's own format: readable only by this app, and
 * only while this app exists. A long history deserves a copy that opens in anything. Two sections in
 * one file — weigh-ins with their body readings, then every logged set — so one file is the whole record.
 */
import type { WeightEntry, WorkoutSession } from '../db/types';
import { toYmd } from './date';

const cell = (v: unknown): string => {
  if (v === null || v === undefined) return '';
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const row = (xs: readonly unknown[]): string => xs.map(cell).join(',');

const WEIGH_HEADER = ['date', 'weight_kg', 'body_fat_pct', 'body_fat_source', 'muscle_pct', 'visceral_level', 'body_age', 'bmr_kcal', 'shoulder_cm', 'chest_cm', 'waist_cm', 'upper_arm_cm', 'thigh_cm'] as const;
const SET_HEADER = ['date', 'session_id', 'cycle', 'block', 'week', 'day', 'exercise_id', 'slot', 'set_order', 'kind', 'ordered_kg', 'ordered_reps', 'ordered_rir', 'ordered_rest_s', 'actual_kg', 'actual_reps', 'logged_rir', 'done', 'pain', 'done_at_iso', 'note'] as const;

export interface HistoryCsvInput {
  weights: readonly WeightEntry[];
  sessions: readonly WorkoutSession[];
}

/** One CSV holding both sections. Pure, so it is testable and cannot touch the database. */
export function historyCsv({ weights, sessions }: HistoryCsvInput): string {
  const lines: string[] = ['# Philip history export', '', '# Weigh-ins', row(WEIGH_HEADER)];
  for (const w of [...weights].sort((a, b) => a.date.localeCompare(b.date))) {
    const e = w as WeightEntry & Record<string, unknown>;
    lines.push(
      row([w.date, w.weightKg, e.bodyFatPct, e.bodyFatSource, e.musclePct, e.visceralLevel, e.bodyAge, e.bmr, e.shoulderCm, e.chestCm, e.waistCm, e.upperArmCm, e.thighCm]),
    );
  }
  lines.push('', '# Sets', row(SET_HEADER));
  for (const s of [...sessions].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))) {
    if (s.status === 'skipped') continue;
    for (const ex of s.exercises) {
      for (const a of ex.actual) {
        const p = ex.prescription.find((x) => x.order === a.order);
        lines.push(
          row([
            s.date,
            s.id,
            s.cycle,
            s.block,
            s.week,
            s.day,
            ex.exerciseId,
            ex.slot,
            a.order,
            p?.kind,
            p?.kg,
            p?.targetReps ?? p?.repMin,
            p?.rir,
            p?.restSec,
            a.kg,
            a.reps,
            a.rir,
            a.done ? 1 : 0,
            a.pain ? 1 : 0,
            a.doneAt === undefined ? '' : new Date(a.doneAt).toISOString(),
            a.note,
          ]),
        );
      }
    }
  }
  return `${lines.join('\n')}\n`;
}

// Story 39 (S-B12): the local date, like `backupFileName`. `toISOString` named the file with yesterday's
// date all evening in UTC+8, so two exports on the same evening collided with the day before's.
export const historyCsvName = (now: Date = new Date()): string => `philip-history-${toYmd(now)}.csv`;
