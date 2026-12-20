/**
 * Story 32 (D-055): the past-training CSV. One row per set, plus one row per tested 1RM:
 *
 *   type,date,name,exerciseId,lift,kg,reps,perHand,assist
 *   set,2025-07-15,槓鈴臥推,bench,bench,77.2,10,,
 *   pr,2026-07-30,,,bench,110,1,,
 *
 * kg is metric (the converter turned lb into kg). `perHand` / `assist` are 1 or empty. A `pr` row's name
 * column is an optional note. Rows that don't parse are counted and skipped, never guessed.
 */
import type { ImportedExercise, ImportedHistory, ImportedPr, ImportedSession } from '../../db/types';
import { isValidYmd } from '../../lib/date';
import { LIFTS, type LiftId } from '../../lib/training/program';
import { EXERCISES } from '../../lib/training/exercises';

export interface ParseResult {
  history: ImportedHistory;
  skipped: number;
}

export class HistoryCsvError extends Error {
  constructor(readonly code: 'empty' | 'header') {
    super(code);
    this.name = 'HistoryCsvError';
  }
}

const HEADER = ['type', 'date', 'name', 'exerciseId', 'lift', 'kg', 'reps', 'perHand', 'assist'];

/** Splits one CSV line (quotes with "" escapes, commas inside quotes). */
export function csvCells(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (q) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out.map((x) => x.trim());
}

const isLift = (x: string): x is LiftId => (LIFTS as readonly string[]).includes(x);
const known = (id: string) => id !== '' && id in EXERCISES;

export function parseHistoryCsv(text: string, source: string, now: number): ParseResult {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim() !== '');
  if (!lines.length) throw new HistoryCsvError('empty');
  const head = csvCells(lines[0]!);
  if (HEADER.some((h, i) => head[i] !== h)) throw new HistoryCsvError('header');
  let skipped = 0;
  const byDate = new Map<string, Map<string, ImportedExercise>>();
  const prs: ImportedPr[] = [];
  for (const line of lines.slice(1)) {
    const [type, date = '', name = '', exerciseId = '', lift = '', kgS = '', repsS = '', perHand = '', assist = ''] = csvCells(line);
    const kg = Number(kgS);
    const reps = Number(repsS);
    if (!isValidYmd(date) || !Number.isFinite(kg) || kg < 0 || kg > 1000 || !Number.isInteger(reps) || reps < 1 || reps > 100) {
      skipped++;
      continue;
    }
    if (type === 'pr') {
      if (!isLift(lift) || kg <= 0) {
        skipped++;
        continue;
      }
      prs.push({ lift, date, kg, ...(name ? { note: name.slice(0, 60) } : {}) });
      continue;
    }
    if (type !== 'set' || !name) {
      skipped++;
      continue;
    }
    const day = byDate.get(date) ?? new Map<string, ImportedExercise>();
    byDate.set(date, day);
    const key = `${name}|${perHand}|${assist}`;
    let ex = day.get(key);
    if (!ex) {
      ex = {
        name: name.slice(0, 80),
        exerciseId: known(exerciseId) ? exerciseId : null,
        lift: isLift(lift) && perHand !== '1' && assist !== '1' ? lift : null,
        sets: [],
        ...(perHand === '1' ? { perHand: true as const } : {}),
        ...(assist === '1' ? { assist: true as const } : {}),
      };
      day.set(key, ex);
    }
    ex.sets.push([kg, reps]);
  }
  const sessions: ImportedSession[] = [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, m]) => ({ date, exercises: [...m.values()] }));
  prs.sort((a, b) => a.date.localeCompare(b.date));
  return { history: { importedAt: now, source: source.slice(0, 120), sessions, prs }, skipped };
}
