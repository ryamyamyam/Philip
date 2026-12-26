import { round1 } from '../../lib/nutrition';
import { firstAmount, parseAmount } from '../../lib/amount';
import { AnalysisError, type AnalysisItem, type AnalysisResult, type Confidence } from './types';

const MAX_ITEMS = 20;
const LIMITS = { grams: 5000, calories: 10000, macro: 1000 };

/**
 * Pulls the first JSON object out of arbitrary model/clipboard text.
 * Handles ```json fences and leading/trailing prose.
 */
export function extractJson(text: string): unknown {
  const trimmed = text.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidates = [fence?.[1], trimmed, ...balancedObjects(trimmed)].filter((c): c is string => Boolean(c));
  const parsed: unknown[] = [];
  for (const c of candidates) {
    try {
      parsed.push(JSON.parse(c));
    } catch {
      /* try next */
    }
  }
  if (parsed.length === 0) throw new AnalysisError('invalidResponse', 'No JSON object found');
  /**
   * Story 39 (F-B11): take the object that answers the question, not the first one in the text. A paste
   * from another AI often opens with an object of its own -- a preamble, a schema it is echoing back --
   * and reading that one refused a reply whose real answer was further down.
   */
  return parsed.find((p) => hasItems(p)) ?? parsed[0];
}

const hasItems = (v: unknown): boolean => isObj(v) && Array.isArray(pick(v, 'items', 'foods', 'food_items'));

/** Every balanced `{...}` in the text, in the order they start. */
function* balancedObjects(s: string): Generator<string> {
  for (let i = s.indexOf('{'); i >= 0; i = s.indexOf('{', i + 1)) {
    const found = balancedObject(s, i);
    if (found) yield found;
  }
}

function balancedObject(s: string, from = 0): string | null {
  const start = s.indexOf('{', from);
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) return s.slice(start, i + 1);
  }
  return null;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Accepts numbers or numeric strings ("120", "120 g", "1,250"). Returns null when not usable.
 *
 * Story 39 (F-A6): this used to replace the first comma with a dot, so a model answering "1,250" was
 * read as 1.25 -- a day's calories logged as one and a quarter. `parseAmount` knows a thousands comma
 * from a decimal one, and is the same reader the typed text box uses.
 */
function num(v: unknown, max: number): number | null {
  let n: number | null;
  if (typeof v === 'number') n = v;
  else if (typeof v === 'string') n = parseAmount(v) ?? firstAmount(v);
  else return null;
  if (n == null || !Number.isFinite(n) || n < 0 || n > max) return null;
  return n;
}

function pick(o: Record<string, unknown>, ...keys: string[]): unknown {
  for (const k of keys) if (k in o) return o[k];
  return undefined;
}

function confidence(v: unknown): Confidence {
  const s = typeof v === 'string' ? v.toLowerCase().trim() : '';
  if (s === 'high' || s === 'medium' || s === 'low') return s;
  if (typeof v === 'number') return v >= 0.75 ? 'high' : v >= 0.45 ? 'medium' : 'low';
  return 'low';
}

/**
 * Validates and normalizes a parsed analysis. Rejects anything that doesn't contain
 * plausible numbers for every item. Totals are recomputed from items.
 */
export function validateAnalysis(raw: unknown): AnalysisResult {
  if (!isObj(raw)) throw new AnalysisError('invalidResponse', 'Response is not an object');
  const rawItems = pick(raw, 'items', 'foods', 'food_items');
  if (!Array.isArray(rawItems)) throw new AnalysisError('invalidResponse', 'Missing items array');
  /**
   * Story 39 (F-B12): a text naming more foods than we take used to be refused outright, which lost the
   * nineteen that were fine along with the twenty-first. The first twenty are kept and the rest are
   * counted, so the review can say what was left out.
   */
  const dropped = Math.max(0, rawItems.length - MAX_ITEMS);

  const items: AnalysisItem[] = rawItems.slice(0, MAX_ITEMS).map((it, i) => {
    if (!isObj(it)) throw new AnalysisError('invalidResponse', `Item ${i + 1} is not an object`);
    const name = typeof it.name === 'string' ? it.name.trim().slice(0, 120) : '';
    const calories = num(pick(it, 'calories', 'kcal', 'energy_kcal'), LIMITS.calories);
    const proteinG = num(pick(it, 'protein_g', 'protein', 'proteinG'), LIMITS.macro);
    const fatG = num(pick(it, 'fat_g', 'fat', 'fatG'), LIMITS.macro);
    const carbsG = num(pick(it, 'carbs_g', 'carbs', 'carbohydrates_g', 'carbohydrates', 'carbsG'), LIMITS.macro);
    const grams = num(pick(it, 'grams', 'weight_g', 'estimated_grams'), LIMITS.grams);
    if (!name || calories == null || proteinG == null || fatG == null || carbsG == null) {
      throw new AnalysisError('invalidResponse', `Item ${i + 1} is missing required values`);
    }
    return {
      name,
      description: typeof it.description === 'string' ? it.description.trim().slice(0, 500) : '',
      grams: grams == null ? null : Math.round(grams),
      calories: Math.round(calories),
      proteinG: round1(proteinG),
      fatG: round1(fatG),
      carbsG: round1(carbsG),
      confidence: confidence(it.confidence),
    };
  });

  const totals = items.reduce(
    (a, b) => ({
      calories: a.calories + b.calories,
      proteinG: round1(a.proteinG + b.proteinG),
      fatG: round1(a.fatG + b.fatG),
      carbsG: round1(a.carbsG + b.carbsG),
    }),
    { calories: 0, proteinG: 0, fatG: 0, carbsG: 0 },
  );

  let totalsMismatch = false;
  const rawTotal = pick(raw, 'total', 'totals');
  if (isObj(rawTotal)) {
    const kcal = num(pick(rawTotal, 'calories', 'kcal'), 100000);
    if (kcal != null && Math.abs(kcal - totals.calories) > Math.max(25, totals.calories * 0.05)) totalsMismatch = true;
  }

  const rawNotes = pick(raw, 'uncertainties', 'notes', 'uncertainty');
  const notes = (Array.isArray(rawNotes) ? rawNotes : typeof rawNotes === 'string' ? [rawNotes] : [])
    .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
    .map((n) => n.trim().slice(0, 300))
    .slice(0, 10);

  return { items, totals, notes, totalsMismatch, ...(dropped > 0 ? { dropped } : {}) };
}

/** Convenience for pasted text (Claude handoff). */
export function parseAnalysisText(text: string): AnalysisResult {
  return validateAnalysis(extractJson(text));
}
