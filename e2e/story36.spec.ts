import { expect, test, type Page } from '@playwright/test';
import { fresh, noHorizontalScroll, openProgressGroup, tab } from './helpers';

/** Story 36.5: the body figure. The schematic stands in for a missing or failed render, rings on either. */
const main = (page: Page) => page.getByRole('main');
test.use({ serviceWorkers: 'block', viewport: { width: 393, height: 793 } });

/** Made-up sample numbers. */
async function seedBody(page: Page) {
  await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((r) => { const q = indexedDB.open('philip'); q.onsuccess = () => r(q.result); });
    const tx = db.transaction(['profile', 'weightEntries'], 'readwrite');
    const q = tx.objectStore('profile').get('me');
    q.onsuccess = () => tx.objectStore('profile').put({ ...q.result, id: 'me', sex: 'male', heightCm: 175, weightKg: 70, bodyFatPct: 18, bodyFatDate: '2026-12-24', unitPrefs: { ...q.result.unitPrefs, weight: 'kg' } });
    tx.objectStore('weightEntries').put({ date: '2026-12-24', weightKg: 70, bodyFatPct: 18, bodyFatSource: 'scale', waistCm: 84.5, createdAt: 1, updatedAt: 1 });
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  });
  await page.reload();
}

async function openFigure(page: Page) {
  await tab(page, 'Progress').click();
  await openProgressGroup(page, 'body');
  await expect(main(page).getByRole('img', { name: /^Now · 70 kg/ })).toBeVisible();
}

test('the schematic stands in when no render can load, and the rings work on it', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && /svg|attribute/i.test(m.text()) && errors.push(m.text()));
  await page.route('**/body/*.webp', (r) => r.abort());
  await fresh(page, { at: 'home' });
  await seedBody(page);
  await openFigure(page);
  await expect(main(page).getByTestId('body-schematic').first()).toBeVisible();
  await expect(main(page).getByTestId('body-rings')).toHaveCount(0);
  await main(page).getByLabel('Show measurement rings').check();
  const rings = main(page).getByTestId('body-rings').first();
  // A number only where he measured one: waist yes, chest and hips no.
  await expect(rings).toContainText('84.5 cm');
  await expect(rings.locator('text')).toHaveText(['Chest', /^Waist/, 'Hips']);
  await noHorizontalScroll(page);
  await main(page).getByLabel('Show measurement rings').uncheck();
  await expect(main(page).getByTestId('body-rings')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the Meal log action is inside its card, clear of the line above it (OBS-E5DD54)', async ({ page }) => {
  await fresh(page, { at: 'home' });
  await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((r) => { const q = indexedDB.open('philip'); q.onsuccess = () => r(q.result); });
    const tx = db.transaction('targetPlans', 'readwrite');
    tx.objectStore('targetPlans').add({ effectiveFrom: '2026-01-01', calories: 2346, proteinG: 157, fatG: 78, carbsG: 254, method: 'manual', inputsSnapshot: null, weekdayOverrides: null, createdAt: 1 });
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  });
  await page.goto('./#/meals');
  await page.reload();
  const card = main(page).locator('.today-card');
  await expect(card.locator('.pm-dialog-action')).toBeVisible();
  const box = async (sel: string) => (await card.locator(sel).boundingBox())!;
  const btn = await box('.pm-dialog-action');
  const text = await box('.pm-dialog-text');
  const c = (await card.boundingBox())!;
  // The painted face is inset 8px in the 44px target.
  expect(btn.y + btn.height - 8).toBeLessThan(c.y + c.height);
  expect(btn.y + 8).toBeGreaterThanOrEqual(text.y + text.height - 1);
});
