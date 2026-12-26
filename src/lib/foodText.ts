/**
 * Local (no-AI) parsing of typed food text for the add flow (OBS-BC1840 / OBS-A2F21F).
 * Used when there's no Gemini key or Gemini fails: never block logging behind AI.
 *
 *   "2 eggs, 150 g rice, 1 tbsp olive oil"
 *     → [{name:"eggs", count:2}, {name:"rice", grams:150}, {name:"olive oil", grams:15}]
 *
 * Household units are converted with rough water-density approximations
 * (tbsp 15 g, tsp 5 g, cup 240 g) and the user can correct the grams on the review list.
 */
import type { Macros } from '../db/types';
import type { QuickFood } from './recents';
import { round1 } from './nutrition';
import { AMOUNT_RE, parseAmount } from './amount';

export interface ParsedFoodLine {
  name: string;
  grams: number | null;
  /** Bare leading count ("2 eggs"), when no weight was given. */
  count: number | null;
  /** The line as typed. */
  raw: string;
}

const UNIT_GRAMS: Record<string, number> = {
  g: 1, gr: 1, gram: 1, grams: 1, ml: 1,
  kg: 1000, l: 1000,
  tbsp: 15, tablespoon: 15, tablespoons: 15,
  tsp: 5, teaspoon: 5, teaspoons: 5,
  cup: 240, cups: 240,
  // Story 39 (F-A2): "3 oz steak" used to fall through to the count branch and log three steaks.
  oz: 28.349523125, ounce: 28.349523125, ounces: 28.349523125,
  lb: 453.59237, lbs: 453.59237, pound: 453.59237, pounds: 453.59237,
};

/** The unit words the parser knows, for anything else that has to find an amount in the same text. */
export const UNIT_WORDS = Object.keys(UNIT_GRAMS).join('|');

export const MAX_ITEMS = 20;

/** A comma inside a number, held out of the way while the text is split on its commas. */
const COMMA_HOLD = '\u0000';
const holdNumericCommas = (s: string) => s.replace(/(\d),(\d)/g, `$1${COMMA_HOLD}$2`);
const releaseNumericCommas = (s: string) => s.split(COMMA_HOLD).join(',');

/**
 * Splits on commas, semicolons, new lines and "+", and on "and" or "&" only when an amount follows.
 *
 * Story 39 (F-A2): the comma rule was `,(?!\d)`, which kept "1,5 kg" together -- and also kept
 * "2 eggs,150 g rice" together, as one food called "2 eggs,150 g rice". A comma inside a number is held
 * aside first, so every comma that is left is a separator whether or not a digit follows it.
 *
 * Story 39 (F-B1): "and" used to split unconditionally, so "mac and cheese" and "fish and chips" each
 * became two foods. It only separates when what follows it starts with an amount.
 */
export function splitFoodText(text: string): string[] {
  const held = holdNumericCommas(text);
  const joiner = new RegExp(`\\n|;|\\+|,|(?:\\band\\b|&)(?=\\s*(?:${AMOUNT_RE})\\s*\\S)`, 'i');
  return held
    .split(joiner)
    .map((s) => releaseNumericCommas(s ?? '').trim())
    .filter(Boolean)
    .slice(0, MAX_ITEMS);
}

/** Story 39 (F-B12): how many foods were left out because one text named more than we take. */
export function droppedFoodLines(text: string): number {
  const held = holdNumericCommas(text);
  const joiner = new RegExp(`\\n|;|\\+|,|(?:\\band\\b|&)(?=\\s*(?:${AMOUNT_RE})\\s*\\S)`, 'i');
  const all = held.split(joiner).map((s) => (s ?? '').trim()).filter(Boolean);
  return Math.max(0, all.length - MAX_ITEMS);
}

export function parseFoodLine(line: string): ParsedFoodLine {
  let s = line.trim().replace(/\s+/g, ' ');
  let grams: number | null = null;
  let count: number | null = null;
  // Story 39 (F-A2): the amount can be a fraction, a thousands-separated number or a decimal comma.
  const unitRe = new RegExp(`(${AMOUNT_RE})\\s*(${Object.keys(UNIT_GRAMS).join('|')})\\b\\.?`, 'i');
  const m = s.match(unitRe);
  if (m) {
    const factor = UNIT_GRAMS[m[2]!.toLowerCase()] ?? 1;
    // "2 x 1 tbsp" style counts multiply the unit amount.
    const before = s.slice(0, m.index).match(new RegExp(`(${AMOUNT_RE})\\s*[x×]\\s*$`, 'i'));
    const mult = (before ? parseAmount(before[1]!) : 1) ?? 1;
    const amount = parseAmount(m[1]!);
    grams = amount == null ? null : Math.round(amount * factor * mult);
    s = (s.slice(0, before ? m.index! - before[0].length : m.index) + ' ' + s.slice(m.index! + m[0].length)).trim();
  } else {
    const c = s.match(new RegExp(`^(${AMOUNT_RE})\\s*[x×]?\\s+(.+)$`, 'i')) ?? s.match(new RegExp(`^(.+?)\\s+[x×]\\s*(${AMOUNT_RE})$`, 'i'));
    if (c) {
      const leading = /^\d/.test(c[1]!);
      count = parseAmount(leading ? c[1]! : c[2]!);
      s = (leading ? c[2]! : c[1]!).trim();
    }
  }
  const name = s.replace(/^(of|x)\s+/i, '').replace(/\s+/g, ' ').trim();
  return { raw: line.trim(), name: name || line.trim(), grams: grams != null && grams > 0 ? grams : null, count: count != null && count > 0 ? count : null };
}

export const parseFoodText = (text: string): ParsedFoodLine[] => splitFoodText(text).map(parseFoodLine);

const fold = (s: string) =>
  s.toLocaleLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const singular = (w: string) => (w.length > 3 && w.endsWith('es') ? w.slice(0, -2) : w.length > 2 && w.endsWith('s') ? w.slice(0, -1) : w);
const tokens = (s: string) => fold(s).split(' ').filter(Boolean).map(singular);

/**
 * The food this line certainly names, among My Foods and recent foods (candidates in priority order).
 *
 * Story 39 (F-A3): this used to accept a candidate whose words were all in the query *or* the other way
 * round, which meant a one-word query matched anything containing that word: "200 g milk" was filled in
 * as Milk chocolate, 1,070 kcal, and nothing on the review list said where the number came from. Only a
 * name that matches word for word (folded and singularized, so "egg" and "Eggs" are the same food) is
 * filled in now. Anything less certain goes to `nearFoods` and he picks.
 */
export function matchFood(name: string, candidates: readonly QuickFood[]): QuickFood | null {
  const q = tokens(name);
  if (!q.length) return null;
  const key = q.join(' ');
  const exact = candidates.find((c) => tokens(c.name).join(' ') === key);
  if (exact) return exact;
  // Still exact once a count the app itself wrote into the name is set aside ("2 eggs" is the egg row).
  return candidates.find((c) => tokens(withoutLeadingCount(c.name)).join(' ') === key) ?? null;
}

/**
 * Story 39 (F-A3): the foods this line might mean, for him to choose from. These are the matches the
 * old `matchFood` would have filled in silently.
 */
export function nearFoods(name: string, candidates: readonly QuickFood[], limit = 3): QuickFood[] {
  const q = tokens(name);
  if (!q.length) return [];
  const qs = new Set(q);
  const exactKey = q.join(' ');
  const out: QuickFood[] = [];
  for (const c of candidates) {
    const ct = tokens(c.name);
    if (!ct.length || ct.join(' ') === exactKey) continue;
    const cs = new Set(ct);
    if (ct.every((w) => qs.has(w)) || q.every((w) => cs.has(w))) out.push(c);
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Story 39 (F-A1): the count the app wrote into a name when nothing matched ("2 eggs").
 *
 * A food with no match is saved under the line as typed, count and all. The next "2 eggs" then matched
 * that row and multiplied its macros by two again, so 140 kcal became 280, and again on the next
 * logging. The count in the stored name is part of what its macros already cover, so it has to come out
 * of the scaling. Foods already saved that way are read correctly here without a migration.
 */
export function leadingCount(name: string): number | null {
  // A letter has to follow, or "2 % milk" reads as two of something.
  const m = /^(\d+(?:[.,]\d+)?)\s+\p{L}/u.exec(name.trim());
  if (!m) return null;
  const n = parseAmount(m[1]!);
  return n != null && n > 0 ? n : null;
}

const withoutLeadingCount = (name: string) => (leadingCount(name) == null ? name : name.trim().replace(/^\S+\s+/, ''));

export interface LocalFoodRow {
  name: string;
  grams: number | null;
  /** Null when no known food matched: the user fills these in. */
  macros: Macros | null;
  matched: QuickFood | null;
  /**
   * Story 39 (F-A3): foods this line might have meant, when none matched for certain. He picks one
   * rather than having a guess filled in as though it were known.
   */
  options: QuickFood[];
}

/** Turns one parsed line into a review row, prefilling macros from a matched food when possible. */
export function localRow(line: ParsedFoodLine, candidates: readonly QuickFood[]): LocalFoodRow {
  const match = matchFood(line.name, candidates);
  // No match: keep a typed count in the name ("2 eggs") so nothing the user wrote is lost.
  if (!match) {
    return {
      name: line.count != null ? `${line.count} ${line.name}` : line.name,
      grams: line.grams,
      macros: null,
      matched: null,
      options: nearFoods(line.name, candidates),
    };
  }
  const base: Macros = { calories: match.calories, proteinG: match.proteinG, fatG: match.fatG, carbsG: match.carbsG };
  // Story 39 (F-A1): a count already in the stored name is part of what its macros cover.
  const per = leadingCount(match.name) ?? 1;
  let k = 1;
  let grams = match.grams;
  if (line.grams != null && match.grams && match.grams > 0) {
    k = line.grams / match.grams;
    grams = line.grams;
  } else if (line.grams != null) {
    // Matched food has no weight, so the typed weight can't scale it. Keep the typed weight, one portion.
    grams = line.grams;
  } else if (line.count != null) {
    k = line.count / per;
    grams = match.grams != null ? Math.round(match.grams * k) : null;
  }
  return {
    name: match.name,
    grams,
    macros: {
      calories: Math.round(base.calories * k),
      proteinG: round1(base.proteinG * k),
      fatG: round1(base.fatG * k),
      carbsG: round1(base.carbsG * k),
    },
    matched: match,
    options: [],
  };
}

export const localRows = (text: string, candidates: readonly QuickFood[]): LocalFoodRow[] =>
  parseFoodText(text).map((l) => localRow(l, candidates));
