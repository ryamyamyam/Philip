/** Story 26 (D-049): the weekly calorie check end to end on a database, and the weigh-in refresh. */
import { describe, expect, it } from 'vitest';
import { freshDb } from '../test/helpers';
import { addDays } from '../lib/date';
import { META, addTargetPlan } from './repo';
import { answerCalibration, refreshCalibration } from './calibrateRepo';
import type { CalibOffer } from '../lib/goal/calibrate';
import type { PhilipDB } from './db';
import { planForDate } from '../lib/nutrition';

const TODAY = '2026-12-14';

async function seed(d: PhilipDB, carbDays = false) {
  await d.profile.update('me', { sex: 'male', weightKg: 77, heightCm: 178, goal: 'gain', weeklyRateKg: 0.23, targetWeightKg: 80 });
  await addTargetPlan(
    {
      effectiveFrom: '2026-11-20',
      calories: 2900,
      proteinG: 160,
      fatG: 80,
      carbsG: 385,
      method: 'calculated',
      inputsSnapshot: { weightKg: 77, goal: 'gain', weeklyRateKg: 0.23, ...(carbDays ? { carbDays: true } : {}) },
      weekdayOverrides: carbDays ? { 1: { calories: 3100, proteinG: 160, fatG: 75, carbsG: 450 } } : null,
    },
    d,
  );
  let i = 0;
  for (let day = '2026-11-10'; day <= '2026-12-13'; day = addDays(day, 1), i++) {
    await d.foodEntries.add({ id: `f${i}`, date: day, meal: 'lunch', name: 'x', grams: null, source: 'manual', savedFoodId: null, estimate: null, calories: 2900, proteinG: 160, fatG: 80, carbsG: 385, createdAt: 1, updatedAt: 1 });
    if (i % 3 === 0) await d.weightEntries.put({ date: day, weightKg: Math.round((77 + (0.462 * i) / 7) * 100) / 100, createdAt: 1, updatedAt: 1 });
  }
}

describe('Story 26: weekly calorie check (database)', () => {
  it('stores the offer, a Yes appends a new plan and answers the week', async () => {
    const d = await freshDb();
    await seed(d);
    const offer = (await refreshCalibration(TODAY, d)) as CalibOffer;
    expect(offer).not.toBeNull();
    expect((await d.meta.get(META.calibrationOffer))?.value).toEqual(offer);
    const before = await d.targetPlans.count();
    await answerCalibration(offer, true, TODAY, d);
    expect(await d.targetPlans.count()).toBe(before + 1);
    const p = planForDate(await d.targetPlans.toArray(), TODAY)!;
    expect(p.calories).toBe(offer.to.calories);
    expect(p.proteinG).toBe(160);
    expect(p.inputsSnapshot?.calibrationKcal).toBe(offer.deltaKcal);
    expect(await d.meta.get(META.calibrationOffer)).toBeUndefined();
    // Same week again: quiet. The old plan is untouched (append-only).
    expect(await refreshCalibration(TODAY, d)).toBeNull();
    expect((await d.targetPlans.toArray()).find((x) => x.effectiveFrom === '2026-11-20')?.calories).toBe(2900);
  });

  it('Not now changes nothing and stays quiet for 2 weeks', async () => {
    const d = await freshDb();
    await seed(d);
    const offer = (await refreshCalibration(TODAY, d)) as CalibOffer;
    await answerCalibration(offer, false, TODAY, d);
    expect(await d.targetPlans.count()).toBe(1);
    expect(await refreshCalibration(addDays(TODAY, 7), d)).toBeNull();
  });

  it('a plan with carb days is re-split on the new numbers', async () => {
    const d = await freshDb();
    await seed(d, true);
    await d.trainingProgram.put({ ...(await d.trainingProgram.get('me'))!, id: 'me', trainingDays: [1, 2, 4, 5] } as never);
    const offer = (await refreshCalibration(TODAY, d)) as CalibOffer;
    await answerCalibration(offer, true, TODAY, d);
    const p = planForDate(await d.targetPlans.toArray(), TODAY)!;
    expect(p.weekdayOverrides).toBeTruthy();
    expect(p.weekdayOverrides?.[1]?.calories).toBeLessThan(3100);
  });
});
