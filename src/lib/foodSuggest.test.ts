import { describe, expect, it } from 'vitest';
import { applySuggestion, buildFoodIndex, suggestFoods } from './foodSuggest';

const e = (name: string, grams: number | null, createdAt: number) => ({ name, grams, createdAt });
const index = buildFoodIndex(
  [e('Chicken breast', 200, 1), e('chicken breast', 200, 5), e('Chicken breast', 150, 3), e('Chickpeas', 100, 9), e('Rice', 150, 2), e('Greek yogurt', 170, 4), e('Avocado toast', null, 6)],
  [{ id: 'm1', name: 'Usual breakfast', useCount: 9, createdAt: 0, lastUsedAt: 8 }],
);

describe('Story 27: Enter yourself suggests from his history', () => {
  it('"chicken b" → "chicken breast 200 g" (most used portion), before other words', () => {
    expect(suggestFoods(index, 'chicken b')[0]).toMatchObject({ text: 'chicken breast 200 g' });
    expect(suggestFoods(index, 'chick').map((s) => s.label)).toEqual(['chicken breast 200 g', 'Chickpeas 100 g']);
  });
  it('matches a word inside the name and suggests for the food being typed after a comma', () => {
    expect(suggestFoods(index, '2 eggs, yog')[0]?.label).toBe('Greek yogurt 170 g');
    expect(suggestFoods(index, '150 g ri')[0]?.label).toBe('Rice 150 g');
    expect(suggestFoods(index, 'usu')[0]).toMatchObject({ savedMealId: 'm1' });
    expect(suggestFoods(index, '2 eggs, ')).toEqual([]);
  });
  it('a pick replaces only the part being typed and leaves room for the next food', () => {
    expect(applySuggestion('2 eggs, chic', suggestFoods(index, 'chic')[0]!)).toBe('2 eggs, chicken breast 200 g, ');
    expect(applySuggestion('ri', suggestFoods(index, 'ri')[0]!)).toBe('Rice 150 g, ');
  });
});
