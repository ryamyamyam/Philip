/**
 * Story 39 (0.39.2): the food-logging points from the outside check of 0.37.5. Figures are invented.
 */
import { describe, expect, it } from 'vitest';
import type { QuickFood } from './recents';
import { parseAmount } from './amount';
import { droppedFoodLines, leadingCount, localRow, matchFood, nearFoods, parseFoodLine, splitFoodText } from './foodText';
import { applySuggestion } from './foodSuggest';
import { extractJson, validateAnalysis } from '../services/foodAnalysis/parse';

const q = (name: string, grams: number | null, calories: number, p = 0, f = 0, c = 0): QuickFood => ({
  key: name, name, grams, calories, proteinG: p, fatG: f, carbsG: c, savedFoodId: null, count: 1, lastUsedAt: 0,
});

describe('F-A2: amounts are read as written', () => {
  it('reads fractions, thousands and decimal commas', () => {
    expect(parseAmount('1/2')).toBe(0.5);
    expect(parseAmount('1 1/2')).toBe(1.5);
    expect(parseAmount('1,000')).toBe(1000);
    expect(parseAmount('1 000')).toBe(1000);
    expect(parseAmount('1,5')).toBe(1.5);
    expect(parseAmount('250')).toBe(250);
    expect(parseAmount('nonsense')).toBeNull();
  });

  it('half a cup is half a cup, not two', () => {
    expect(parseFoodLine('1/2 cup rice')).toMatchObject({ name: 'rice', grams: 120 });
  });

  it('a thousand grams is a thousand grams', () => {
    expect(parseFoodLine('1,000 g potatoes')).toMatchObject({ name: 'potatoes', grams: 1000 });
  });

  it('still reads his decimal comma', () => {
    expect(parseFoodLine('1,5 kg potatoes')).toMatchObject({ name: 'potatoes', grams: 1500 });
  });

  it('reads ounces and pounds as weights, not as a number of steaks', () => {
    expect(parseFoodLine('3 oz steak')).toMatchObject({ name: 'steak', grams: 85, count: null });
    expect(parseFoodLine('1 lb mince')).toMatchObject({ name: 'mince', grams: 454 });
  });

  it('splits at a comma with no space after it', () => {
    expect(splitFoodText('2 eggs,150 g rice')).toEqual(['2 eggs', '150 g rice']);
  });
});

describe('F-B1: "and" only separates when an amount follows', () => {
  it('keeps the dishes that are named with "and"', () => {
    expect(splitFoodText('mac and cheese')).toEqual(['mac and cheese']);
    expect(splitFoodText('fish and chips')).toEqual(['fish and chips']);
  });

  it('still separates a real second food', () => {
    expect(splitFoodText('rice and 2 eggs')).toEqual(['rice', '2 eggs']);
  });
});

describe('F-A1: a saved "2 eggs" is not counted twice', () => {
  const saved = q('2 eggs', null, 140, 12, 10, 1);

  it('reads the count already in the stored name', () => {
    expect(leadingCount('2 eggs')).toBe(2);
    expect(leadingCount('eggs')).toBeNull();
    expect(leadingCount('2 % milk')).toBeNull();
  });

  it('logs the same two eggs, not four', () => {
    const row = localRow(parseFoodLine('2 eggs'), [saved]);
    expect(row.macros?.calories).toBe(140);
  });

  it('scales from the stored pair when he logs a different number', () => {
    expect(localRow(parseFoodLine('4 eggs'), [saved]).macros?.calories).toBe(280);
    expect(localRow(parseFoodLine('1 egg'), [saved]).macros?.calories).toBe(70);
  });
});

describe('F-A3: a guess is offered, not filled in', () => {
  const c = [q('Milk chocolate', 100, 535, 7.6, 29.7, 59.4), q('Milk', 100, 64, 3.3, 3.6, 4.7)];

  it('does not fill milk chocolate in for milk', () => {
    const row = localRow(parseFoodLine('200 g milk'), [c[0]!]);
    expect(row.macros).toBeNull();
    expect(row.options.map((o) => o.name)).toEqual(['Milk chocolate']);
  });

  it('still fills in the food he actually named', () => {
    expect(localRow(parseFoodLine('200 g milk'), c).macros?.calories).toBe(128);
  });

  it('offers nothing when nothing is close', () => {
    expect(nearFoods('sardines', c)).toEqual([]);
    expect(matchFood('sardines', c)).toBeNull();
  });
});

describe('F-A4 and F-B2: tapping a suggestion', () => {
  const s = (text: string) => ({ label: text, text, count: 1, last: 0 });

  it('keeps a name with a comma in it as one food', () => {
    expect(applySuggestion('', s('Rice, steamed 200 g'))).toBe('Rice steamed 200 g, ');
    expect(splitFoodText(applySuggestion('', s('Rice, steamed 200 g')))).toHaveLength(1);
  });

  it('keeps the amount he had already typed', () => {
    expect(applySuggestion('150 g ri', s('Rice 200 g'))).toBe('150 g Rice, ');
  });

  it('takes the suggestion whole when he has typed no amount', () => {
    expect(applySuggestion('ri', s('Rice 200 g'))).toBe('Rice 200 g, ');
  });
});

describe('F-A6: a model answering in thousands', () => {
  const reply = (calories: unknown) => ({ items: [{ name: 'A made-up dish', calories, protein_g: 20, fat_g: 10, carbs_g: 100 }] });

  it('reads "1,250" as one thousand two hundred and fifty', () => {
    expect(validateAnalysis(reply('1,250')).items[0]!.calories).toBe(1250);
  });

  it('still reads a plain number and a number with a unit', () => {
    expect(validateAnalysis(reply(640)).items[0]!.calories).toBe(640);
    expect(validateAnalysis(reply('640 kcal')).items[0]!.calories).toBe(640);
  });

  it('flags a total that disagrees with the items', () => {
    const r = validateAnalysis({ ...reply(640), total: { calories: 2000 } });
    expect(r.totalsMismatch).toBe(true);
  });
});

describe('F-B11: the object that holds the answer', () => {
  it('skips an object the other AI put in front of its reply', () => {
    const pasted = '{"note":"here is the schema I used"}\n\n{"items":[{"name":"A made-up dish","calories":500,"protein_g":20,"fat_g":10,"carbs_g":60}]}';
    const got = validateAnalysis(extractJson(pasted));
    expect(got.items).toHaveLength(1);
    expect(got.items[0]!.name).toBe('A made-up dish');
  });

  it('still reads a plain reply', () => {
    const plain = '{"items":[{"name":"A made-up dish","calories":500,"protein_g":20,"fat_g":10,"carbs_g":60}]}';
    expect(validateAnalysis(extractJson(plain)).items).toHaveLength(1);
  });
});

describe('F-B12: more foods than can be read at once', () => {
  it('keeps the first twenty and counts the rest instead of refusing the lot', () => {
    const items = Array.from({ length: 23 }, (_, i) => ({ name: `Made-up food ${i + 1}`, calories: 10, protein_g: 1, fat_g: 1, carbs_g: 1 }));
    const r = validateAnalysis({ items });
    expect(r.items).toHaveLength(20);
    expect(r.dropped).toBe(3);
  });

  it('counts what a typed text left out too', () => {
    expect(droppedFoodLines(Array.from({ length: 23 }, (_, i) => `food${i}`).join(', '))).toBe(3);
    expect(droppedFoodLines('2 eggs, rice')).toBe(0);
  });
});
