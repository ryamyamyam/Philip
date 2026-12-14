/**
 * Story 27: "Enter yourself" suggests from his own history while he types ("chicken b" → "chicken breast
 * 200 g"), like a search box. Pure and local: built from logged foods and saved meals, nothing sent anywhere.
 * The typed text can hold several foods ("2 eggs, 150 g rice"); suggestions are for the part after the
 * last comma or line break.
 */
export interface SuggestSource {
  name: string;
  grams: number | null;
  createdAt: number;
}

export interface FoodSuggestion {
  /** What shows in the list. */
  label: string;
  /** What goes into the text box. */
  text: string;
  /** Saved meals open their saved items directly. */
  savedMealId?: string;
  count: number;
  last: number;
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** One row per food name (most used portion), plus saved meals. */
export function buildFoodIndex(entries: readonly SuggestSource[], saved: readonly { id: string; name: string; useCount: number; lastUsedAt?: number | null; createdAt: number }[] = []): FoodSuggestion[] {
  const byName = new Map<string, { name: string; count: number; last: number; grams: Map<number, number> }>();
  for (const e of entries) {
    const key = norm(e.name);
    if (!key) continue;
    const row = byName.get(key) ?? { name: e.name.trim(), count: 0, last: 0, grams: new Map<number, number>() };
    row.count++;
    if (e.createdAt > row.last) {
      row.last = e.createdAt;
      row.name = e.name.trim();
    }
    if (e.grams !== null && e.grams > 0) row.grams.set(Math.round(e.grams), (row.grams.get(Math.round(e.grams)) ?? 0) + 1);
    byName.set(key, row);
  }
  const foods: FoodSuggestion[] = [...byName.values()].map((r) => {
    const g = [...r.grams.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0];
    const text = g ? `${r.name} ${g} g` : r.name;
    return { label: text, text, count: r.count, last: r.last };
  });
  const meals: FoodSuggestion[] = saved.map((m) => ({ label: m.name, text: m.name, savedMealId: m.id, count: m.useCount, last: m.lastUsedAt ?? m.createdAt }));
  return [...meals, ...foods];
}

/** The part being typed now: after the last comma, semicolon or line break. */
export function currentPart(text: string): { start: number; part: string } {
  const i = Math.max(text.lastIndexOf(','), text.lastIndexOf(';'), text.lastIndexOf('\n'));
  const start = i + 1;
  return { start, part: text.slice(start) };
}

/** Best matches for what he is typing: whole-name prefix first, then a word prefix, then anywhere; ties by use, then recency. */
export function suggestFoods(index: readonly FoodSuggestion[], text: string, limit = 5): FoodSuggestion[] {
  const q = norm(currentPart(text).part).replace(/^\d+(\.\d+)?\s*(g|ml|x|×)?\s*/, '');
  if (q.length < 1) return [];
  const scored: { s: FoodSuggestion; rank: number }[] = [];
  for (const s of index) {
    const n = norm(s.label);
    if (n === norm(currentPart(text).part)) continue;
    const rank = n.startsWith(q) ? 3 : n.split(' ').some((w) => w.startsWith(q)) ? 2 : q.length >= 3 && n.includes(q) ? 1 : 0;
    if (rank) scored.push({ s, rank });
  }
  scored.sort((a, b) => b.rank - a.rank || b.s.count - a.s.count || b.s.last - a.s.last);
  return scored.slice(0, limit).map((x) => x.s);
}

/** The text with the part being typed replaced by the suggestion, ready for the next food. */
export function applySuggestion(text: string, s: FoodSuggestion): string {
  const { start } = currentPart(text);
  const head = text.slice(0, start);
  return `${head}${head && !/\s$/.test(head) ? ' ' : ''}${s.text}, `;
}
