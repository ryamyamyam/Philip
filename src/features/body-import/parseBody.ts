/**
 * Story 36 (OBS-1F810A): past body readings, pasted as text. The rows below are made-up examples.
 *
 * The paste is what a body-composition scale gave him, kept by hand over three years, so the shape
 * changes along the way and the parser follows it rather than demanding one format:
 *
 *   2024                                    <- a year on its own line sets the year for what follows
 *   增肌期                                   <- a phase header marks the block the rows belong to
 *   2/10 體重90, 肌肉量33.0%, 體脂率24.0%      <- labelled: read by label, because the order changes
 *   8/17 86.3 20.6 34.9 1875 38 8           <- bare: weight, body fat, muscle, BMR, body age, visceral
 *   熱量攝取降到2500                          <- a note: skipped, never read as a reading
 *
 * Nothing is guessed: a row that cannot be read is counted and skipped, and a reading outside its
 * range is dropped on its own rather than taking the row with it. The one judgement call is a row of
 * five numbers (no body age): the last number is read as a body age when it is 20
 * or more and as a visceral level otherwise, and the row is marked so the preview can show it.
 */
import { BMR_KCAL, BODY_AGE, MUSCLE_PCT, VISCERAL_LEVEL, type YMD } from '../../db/types';
import { BODY_FAT_RANGE } from '../../lib/targets';
import { KG_PER_LB } from '../../lib/numbers';

export type ImportPhase = 'gain' | 'lose' | null;

export interface BodyRow {
  date: YMD;
  weightKg: number;
  bodyFatPct?: number;
  musclePct?: number;
  bmrKcal?: number;
  bodyAge?: number;
  visceralLevel?: number;
  phase: ImportPhase;
  /** The five-number row whose last value had to be judged by size. */
  assumed?: boolean;
}

export interface BodyParse {
  rows: BodyRow[];
  /** Lines that looked like a reading and could not be read. */
  skipped: number;
  /** Lines that were plainly not readings (notes, headers). */
  notes: number;
  /**
   * Story 39 (S-B3): the lightest and heaviest weight read, so the preview shows the range it is about
   * to write. A paste in pounds read as kilograms used to pass every range check silently; seeing the
   * numbers is how he catches a mis-read paste before it becomes a weigh-in.
   */
  lowKg: number | null;
  highKg: number | null;
  /**
   * Story 39 (S-B3): dates that appeared on more than one line. The last line wins, as a correction
   * written underneath would, but it used to win without a word.
   */
  duplicates: YMD[];
}

const WEIGHT_KG = { min: 20, max: 400 } as const;
/**
 * Story 39 (S-B3): a line that says its weight is in pounds. 165 lb is 165 kg to a reader that does not
 * look, and both sit inside the weight range, so nothing caught it.
 */
const IN_POUNDS = /\b(?:lbs?|pounds?)\b|磅/i;
/** A five-number row's last value is a body age from here up, a visceral level below it. */
export const BODY_AGE_FLOOR = 20;

const LABELS: [RegExp, keyof BodyRow][] = [
  [/體重/, 'weightKg'],
  [/體脂率|體脂/, 'bodyFatPct'],
  [/肌肉量|骨骼肌/, 'musclePct'],
  [/基礎代謝率|基礎代謝/, 'bmrKcal'],
  [/體年齡/, 'bodyAge'],
  [/內臟轉換|內臟脂肪|內臟/, 'visceralLevel'],
];

const inRange = (v: number, r: { min: number; max: number }) => v >= r.min && v <= r.max;

const RANGES = {
  weightKg: WEIGHT_KG,
  bodyFatPct: BODY_FAT_RANGE,
  musclePct: MUSCLE_PCT,
  bmrKcal: BMR_KCAL,
  bodyAge: BODY_AGE,
  visceralLevel: VISCERAL_LEVEL,
} as const;

type Key = keyof typeof RANGES;
const ORDER: Key[] = ['weightKg', 'bodyFatPct', 'musclePct', 'bmrKcal', 'bodyAge', 'visceralLevel'];

/** Two digits, so a month and a day always read the same way. */
const pad = (n: number) => String(n).padStart(2, '0');

export function toYmdFrom(year: number, month: number, day: number): YMD | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return `${year}-${pad(month)}-${pad(day)}` as YMD;
}

/** Every number in a line, with any percent sign and comma dropped. */
function numbers(s: string): number[] {
  return (s.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
}

export function parseBodyText(text: string, today: YMD): BodyParse {
  const rows: BodyRow[] = [];
  let skipped = 0;
  let notes = 0;
  let year: number | null = null;
  let phase: ImportPhase = null;
  const thisYear = Number(today.slice(0, 4));

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '') continue;

    const asYear = /^(20\d{2})\s*$/.exec(line);
    if (asYear) {
      year = Number(asYear[1]);
      continue;
    }
    if (/增肌期/.test(line)) {
      phase = 'gain';
      notes++;
      continue;
    }
    if (/減脂期/.test(line)) {
      phase = 'lose';
      notes++;
      continue;
    }

    const head = /^(\d{1,2})\s*\/\s*(\d{1,2})\b/.exec(line);
    if (!head) {
      notes++;
      continue;
    }
    const date = toYmdFrom(year ?? thisYear, Number(head[1]), Number(head[2]));
    const rest = line.slice(head[0].length);
    if (!date || date > today) {
      skipped++;
      continue;
    }

    const labelled = LABELS.some(([re]) => re.test(rest));
    const got: Partial<Record<Key, number>> = {};
    let assumed = false;

    if (labelled) {
      // The order changes between rows (5/18 puts body fat before muscle), so each value is found by
      // its own label and what carries no label is left out.
      // Never by the commas: 6/15 runs two readings together and 8/10 has a full stop between them.
      for (const [re, key] of LABELS) {
        const hit = new RegExp(`(?:${re.source})\\s*(\\d+(?:\\.\\d+)?)`).exec(rest);
        if (hit) got[key as Key] = Number(hit[1]);
      }
    } else {
      const ns = numbers(rest);
      if (ns.length === 5) {
        // A row can have no body age. Judged by size, and marked.
        const last = ns[4]!;
        const keys: Key[] = ['weightKg', 'bodyFatPct', 'musclePct', 'bmrKcal', last >= BODY_AGE_FLOOR ? 'bodyAge' : 'visceralLevel'];
        keys.forEach((k, i) => (got[k] = ns[i]));
        assumed = true;
      } else {
        ORDER.slice(0, ns.length).forEach((k, i) => (got[k] = ns[i]));
      }
    }

    // Story 39 (S-B3): pounds become kilograms before the range check, which both units pass.
    const weightKg = got.weightKg === undefined ? undefined : IN_POUNDS.test(line) ? got.weightKg * KG_PER_LB : got.weightKg;
    if (weightKg === undefined || !inRange(weightKg, WEIGHT_KG)) {
      skipped++;
      continue;
    }
    const row: BodyRow = { date, weightKg: Math.round(weightKg * 10) / 10, phase };
    for (const k of ORDER) {
      if (k === 'weightKg') continue;
      const v = got[k];
      // A reading outside its range is dropped on its own: the rest of the row still counts.
      if (v !== undefined && inRange(v, RANGES[k])) row[k] = Math.round(v * 10) / 10;
    }
    if (assumed) row.assumed = true;
    rows.push(row);
  }

  // Same date twice in one paste: the later line wins, as a correction written underneath would.
  // Story 39 (S-B3): it is still the later line, but the preview now says which dates it happened to.
  const byDate = new Map<YMD, BodyRow>();
  const duplicates: YMD[] = [];
  for (const r of rows) {
    if (byDate.has(r.date) && !duplicates.includes(r.date)) duplicates.push(r.date);
    byDate.set(r.date, r);
  }
  const out = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  const kgs = out.map((r) => r.weightKg);
  return {
    rows: out,
    skipped,
    notes,
    lowKg: kgs.length ? Math.min(...kgs) : null,
    highKg: kgs.length ? Math.max(...kgs) : null,
    duplicates: duplicates.sort(),
  };
}

export interface BodyBlock {
  phase: ImportPhase;
  from: YMD;
  to: YMD;
  weeks: number;
  kg: number;
  kgPerWeek: number;
  bodyFat: number | null;
  muscle: number | null;
  rows: number;
}

const DAY = 86400000;
const days = (a: YMD, b: YMD) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

/**
 * The bulk and cut blocks his headers marked, each one measured end to end. Numbers only: what the
 * weight did, how fast, and what body fat and muscle did across it.
 */
export function blocksOf(rows: readonly BodyRow[]): BodyBlock[] {
  const out: BodyBlock[] = [];
  let run: BodyRow[] = [];
  const close = () => {
    if (run.length < 2) {
      run = [];
      return;
    }
    const a = run[0]!;
    const b = run[run.length - 1]!;
    const d = days(a.date, b.date);
    const weeks = d / 7;
    const kg = Math.round((b.weightKg - a.weightKg) * 10) / 10;
    const firstOf = (k: 'bodyFatPct' | 'musclePct') => run.find((r) => r[k] != null)?.[k] ?? null;
    const lastOf = (k: 'bodyFatPct' | 'musclePct') => [...run].reverse().find((r) => r[k] != null)?.[k] ?? null;
    const change = (k: 'bodyFatPct' | 'musclePct') => {
      const x = firstOf(k);
      const y = lastOf(k);
      return x != null && y != null ? Math.round((y - x) * 10) / 10 : null;
    };
    out.push({
      phase: a.phase,
      from: a.date,
      to: b.date,
      weeks: Math.round(weeks * 10) / 10,
      kg,
      kgPerWeek: weeks > 0 ? Math.round((kg / weeks) * 100) / 100 : 0,
      bodyFat: change('bodyFatPct'),
      muscle: change('musclePct'),
      rows: run.length,
    });
    run = [];
  };
  for (const r of rows) {
    if (run.length > 0 && run[0]!.phase !== r.phase) close();
    run.push(r);
  }
  close();
  return out;
}
