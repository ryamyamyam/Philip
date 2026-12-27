import { expect, test, type Page } from '@playwright/test';
import { fresh, liftsInKg, openSettings, seedWeights, tab } from './helpers';

/**
 * Story 33 (D-056): the QA batch on 0.32.1. The reps-left ladder (OBS-31490F) is covered where it was
 * already tested, in story25.spec.ts.
 */

const main = (page: Page) => page.getByRole('main');

/** Setup with TMs in kg, cycle 1, Day 1 open (as story25.spec.ts). */
async function startDay1(page: Page) {
  await page.clock.setFixedTime(new Date('2026-11-02T10:00:00'));
  await fresh(page);
  await tab(page, 'Home').click();
  await main(page).getByRole('button', { name: /^Workout/ }).click();
  const lift = (name: string) => main(page).getByRole('group', { name });
  await liftsInKg(page);
  await lift('Back squat').getByLabel('Weight (kg)').fill('150');
  await lift('Bench press').getByLabel('Weight (kg)').fill('100');
  await lift('Romanian deadlift').getByLabel('Weight (kg)').fill('115');
  await lift('Overhead press').getByLabel('Weight (kg)').fill('50');
  await main(page).getByRole('button', { name: 'Save my numbers' }).click();
  await seedWeights(page, [75, 75.2, 74.8]);
  await page.reload();
  await main(page).getByRole('button', { name: 'Start cycle 1' }).click();
  await main(page).getByRole('button', { name: /(?:Today’s workout|Train today anyway): Day 1/ }).click();
  await main(page).getByRole('button', { name: 'Start workout' }).click();
  return main(page).getByRole('region', { name: 'Back squat', exact: true });
}

test.describe('OBS-098875: a logged weight that is not the ordered one', () => {
  test('asks before carrying it, and only fills the sets he has not touched', async ({ page }) => {
    const squat = await startDay1(page);
    // Block A week 1: three warm-ups (0-2), then the work sets 3-5.
    const sets = squat.getByRole('listitem');

    // He lifts set 4 well off the order. Philip asks rather than deciding for him (owner, 2026-12-21).
    await sets.nth(3).getByRole('textbox').first().fill('60');
    await sets.nth(3).getByRole('textbox').nth(1).fill('8');
    await sets.nth(3).getByRole('button', { name: 'Set 4: mark done' }).click();
    const ask = squat.getByTestId('carry-ask');
    await expect(ask).toBeVisible();
    await expect(ask).toContainText('Same weight for the sets left?');

    // No: the sets left stay on the order, and he isn't asked about that weight again.
    await ask.getByRole('button', { name: 'No, keep the order' }).click();
    await expect(squat.getByTestId('carry-ask')).toHaveCount(0);
    await expect(sets.nth(4).getByRole('textbox').first()).toHaveValue('');
    await expect(sets.nth(5).getByRole('textbox').first()).toHaveValue('');

    // A different off-order weight asks again, and yes carries it to the set still open.
    await sets.nth(4).getByRole('textbox').first().fill('65');
    await sets.nth(4).getByRole('textbox').nth(1).fill('8');
    await sets.nth(4).getByRole('button', { name: 'Set 5: mark done' }).click();
    const again = squat.getByTestId('carry-ask');
    await expect(again).toBeVisible();
    await again.getByRole('button', { name: /^Yes,/ }).click();
    await expect(squat.getByTestId('carry-ask')).toHaveCount(0);
    await expect(sets.nth(5).getByRole('textbox').first()).toHaveValue('65');
  });
});

test.describe('Settings (owner asks, 2026-12-21)', () => {
  test('date and time inputs stay inside their panel', async ({ page }) => {
    await fresh(page, { at: 'home' });
    await openSettings(page);
    // The "line through the boxes" was the panel's own border, crossed by native controls that kept
    // their intrinsic width instead of shrinking to it.
    // Story 36: the start date field shows once "Enter by date" is picked.
    await page.getByRole('radio', { name: 'Enter by date' }).click();
    const fields = page.locator('.settings-group input[type="date"], .settings-group input[type="time"]');
    const n = await fields.count();
    expect(n).toBeGreaterThan(0);
    let checked = 0;
    for (let i = 0; i < n; i++) {
      const field = fields.nth(i);
      if (!(await field.isVisible())) continue;
      const box = await field.boundingBox();
      const panel = await field.locator('xpath=ancestor::details[contains(@class,"settings-group")]').boundingBox();
      if (!box || !panel) continue;
      expect(box.x + box.width).toBeLessThanOrEqual(panel.x + panel.width + 1);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  test('Meal log and Workout hold what used to sit loose on the screen', async ({ page }) => {
    await fresh(page, { at: 'home' });
    await tab(page, 'Settings').click();
    const groups = page.locator('details.settings-group');
    // Story 40 (0.40.1): seven groups, and the title is its own element inside the summary now.
    await expect(groups.locator('.pm-panel-title')).toHaveText(['Extra features', 'Meal log', 'Workout', 'Philip & AI', 'Units', 'Help & feedback', 'Your data']);
    // "Open Philip's brain" still lands on the card, now that it lives inside a closed group.
    await page.locator('#settings-meals').locator('> summary').click();
    await expect(page.getByRole('button', { name: 'Change daily nutrition targets' })).toBeVisible();
  });
});
