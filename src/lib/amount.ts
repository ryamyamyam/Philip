/**
 * Story 39 (F-A2, F-A6): reading an amount a person or a model wrote.
 *
 * Two readers used to do this badly in two different ways. `foodText` matched a bare `\d+(?:[.,]\d+)?`,
 * so "1/2 cup rice" found the 2 and poured half a litre, and "1,000 g potatoes" found "1,000", turned
 * the comma into a dot and logged one gram. `foodAnalysis/parse` replaced the first comma with a dot,
 * so a model answering "1,250" was read as 1.25. Both had to keep working for "1,5 kg", which is how he
 * writes a decimal.
 *
 * The rule, in one place: a comma between digits is a thousands separator when exactly three digits
 * follow it and a decimal point otherwise, a slash is a fraction, and a space inside a number is a
 * thousands separator too.
 */

/** The shapes an amount can take, for building a regex that has to find one inside a longer string. */
export const AMOUNT_RE = String.raw`\d{1,3}(?:[,\u00a0 ]\d{3})+(?:\.\d+)?|\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?`;

export function parseAmount(raw: string): number | null {
  const s = raw.trim().replace(/\u00a0/g, ' ');
  if (!s) return null;

  const mixed = /^(\d+)\s+(\d+)\/(\d+)$/.exec(s);
  if (mixed) {
    const d = Number(mixed[3]);
    return d === 0 ? null : Number(mixed[1]) + Number(mixed[2]) / d;
  }
  const frac = /^(\d+)\/(\d+)$/.exec(s);
  if (frac) {
    const d = Number(frac[2]);
    return d === 0 ? null : Number(frac[1]) / d;
  }
  // 1,000 / 1 000 / 1,234,567.5 -- groups of exactly three.
  if (/^\d{1,3}(?:[, ]\d{3})+(?:\.\d+)?$/.test(s)) {
    const n = Number(s.replace(/[, ]/g, ''));
    return Number.isFinite(n) ? n : null;
  }
  // 1,5 -- a decimal comma, which is how he writes one.
  if (/^\d+,\d+$/.test(s)) {
    const n = Number(s.replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** The first amount in a longer string ("about 1,250 kcal" -> 1250), or null. */
export function firstAmount(text: string): number | null {
  const m = new RegExp(AMOUNT_RE).exec(text);
  return m ? parseAmount(m[0]) : null;
}
