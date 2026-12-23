import { expect, test, type Page } from '@playwright/test';
import { fresh, noHorizontalScroll, readPhilip } from './helpers';

/** Story 26 (D-049): the weekly PB-2.4 calorie check, from Home's line to a new plan. */
test.use({ serviceWorkers: 'block', viewport: { width: 393, height: 793 } });

/** Gaining 0.6 % a week on a +0.3 % plan for 5 weeks, food logged every day. */
async function seed(page: Page) {
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('philip');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const tx = db.transaction(['profile', 'targetPlans', 'foodEntries', 'weightEntries'], 'readwrite');
    const prof = tx.objectStore('profile');
    const me = await new Promise<Record<string, unknown>>((res) => {
      const g = prof.get('me');
      g.onsuccess = () => res((g.result as Record<string, unknown>) ?? { id: 'me' });
    });
    prof.put({ ...me, sex: 'male', weightKg: 77, heightCm: 178, goal: 'gain', weeklyRateKg: 0.23, targetWeightKg: 80 });
    tx.objectStore('targetPlans').add({ effectiveFrom: '2026-11-20', calories: 2900, proteinG: 160, fatG: 80, carbsG: 385, method: 'calculated', inputsSnapshot: { weightKg: 77, goal: 'gain', weeklyRateKg: 0.23 }, createdAt: 1 });
    for (let i = 0; i <= 33; i++) {
      const d = new Date(2026, 10, 10 + i);
      const date = ymd(d);
      tx.objectStore('foodEntries').put({ id: `s26-${i}`, date, meal: 'lunch', name: 'Rice bowl', grams: null, source: 'manual', savedFoodId: null, estimate: null, calories: 2900, proteinG: 160, fatG: 80, carbsG: 385, createdAt: 1, updatedAt: 1 });
      if (i % 3 === 0) tx.objectStore('weightEntries').put({ date, weightKg: Math.round((77 + (0.462 * i) / 7) * 100) / 100, createdAt: 1, updatedAt: 1 });
    }
    await new Promise((res) => (tx.oncomplete = res));
    db.close();
  });
}

test('PB-2.4: two weeks off pace → Home offers the fix; Yes saves new targets, protein unchanged', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T10:00:00'));
  await fresh(page, { at: 'home' });
  await seed(page);
  await page.reload();
  const main = page.getByRole('main');
  // Story 35: Philip's box pages at two rows, so read his line by tapping through it.
  const calib = main.locator('.pm-dialog', { has: page.getByRole('button', { name: 'See it' }) });
  expect(await readPhilip(calib)).toContain('Two weeks off the planned pace. I have a small calorie fix ready.');
  await main.getByRole('button', { name: 'See it' }).click();

  const sheet = page.getByRole('dialog', { name: 'Weekly calorie check' });
  expect(await readPhilip(sheet)).toContain('kcal a day less, protein untouched');
  await expect(sheet).toContainText('Week of');
  await expect(sheet).toContainText('Measured maintenance (last 28 days');
  await expect(sheet).toContainText('P 160 g');
  await noHorizontalScroll(page);
  await sheet.getByRole('button', { name: 'Yes, apply' }).click();
  await expect(page.getByText('New targets saved from today.')).toBeVisible();
  await expect(main.getByText('I have a small calorie fix ready.')).toHaveCount(0);

  // Asked once per week: a reload doesn't bring it back.
  await page.reload();
  await expect(page.getByRole('main').getByText('Two weeks off the planned pace.')).toHaveCount(0);
});

test('PB-2.4: Not now leaves the targets alone', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T10:00:00'));
  await fresh(page, { at: 'home' });
  await seed(page);
  await page.reload();
  await page.getByRole('main').getByRole('button', { name: 'See it' }).click();
  const sheet = page.getByRole('dialog', { name: 'Weekly calorie check' });
  await sheet.getByRole('button', { name: 'Not now' }).click();
  await expect(page.getByText('Not now: I check again in 2 weeks.')).toBeVisible();
  const plans = await page.evaluate(
    () =>
      new Promise<number>((res) => {
        const r = indexedDB.open('philip');
        r.onsuccess = () => {
          const c = r.result.transaction('targetPlans').objectStore('targetPlans').count();
          c.onsuccess = () => res(c.result);
        };
      }),
  );
  expect(plans).toBe(1);
});
