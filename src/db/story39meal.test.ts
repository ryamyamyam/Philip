/**
 * Story 39 (0.39.2, F-B4 and F-B5): saving a meal. Figures are invented.
 */
import { describe, expect, it } from 'vitest';
import { freshDb } from '../test/helpers';
import { addFoodEntriesAndMeal, saveMeal, savedMealNamed, type NewFoodEntry } from './repo';

const food = (name: string): NewFoodEntry => ({ date: '2001-02-03', meal: 'lunch', name, grams: 100, calories: 200, proteinG: 10, fatG: 5, carbsG: 25, source: 'manual', estimate: null, savedFoodId: null });

describe('F-B5: the food and the saved meal land together', () => {
  it('writes both', async () => {
    const a = await freshDb();
    const { ids, mealId } = await addFoodEntriesAndMeal([food('A made-up food')], { name: 'A made-up meal', items: [{ name: 'A made-up food', grams: 100, calories: 200, proteinG: 10, fatG: 5, carbsG: 25 }] }, a);
    expect(ids).toHaveLength(1);
    expect(mealId).toBeTruthy();
    expect(await a.foodEntries.count()).toBe(1);
    expect(await a.savedMeals.count()).toBe(1);
  });

  it('leaves no food behind when the meal cannot be saved, so a retry cannot log it twice', async () => {
    const a = await freshDb();
    // An empty item list is the failure saveMeal raises; before Story 39 the food was already written.
    await expect(addFoodEntriesAndMeal([food('A made-up food')], { name: 'A made-up meal', items: [] }, a)).rejects.toThrow();
    expect(await a.foodEntries.count()).toBe(0);
    expect(await a.savedMeals.count()).toBe(0);
  });

  it('writes the food alone when he is not saving a meal', async () => {
    const a = await freshDb();
    const { mealId } = await addFoodEntriesAndMeal([food('A made-up food')], null, a);
    expect(mealId).toBeNull();
    expect(await a.foodEntries.count()).toBe(1);
  });
});

describe('F-B4: the name a meal would replace', () => {
  it('finds the meal that name belongs to, however it is cased', async () => {
    const a = await freshDb();
    await saveMeal('A Made-Up Meal', [{ name: 'A made-up food', grams: 100, calories: 200, proteinG: 10, fatG: 5, carbsG: 25 }], a);
    expect((await savedMealNamed('a made-up meal', a))?.name).toBe('A Made-Up Meal');
    expect(await savedMealNamed('Another made-up meal', a)).toBeNull();
    expect(await savedMealNamed('   ', a)).toBeNull();
  });
});
