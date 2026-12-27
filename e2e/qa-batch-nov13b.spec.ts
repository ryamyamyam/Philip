import { expect, test, type Page } from '@playwright/test';
import { expandSettings, fresh, liftsInKg, noHorizontalScroll, seedWeights, tab } from './helpers';

/** QA batch #2, Nov 13 2026 (OBS-C856D1, OBS-46BCAD, OBS-FF441B). */

const main = (page: Page) => page.locator('main');

test('OBS-C856D1: the top-left kg ⇄ lb switch is on every screen and is the Settings unit; the bug opens Capture', async ({ page }) => {
  await fresh(page);
  for (const where of ['Home', 'Progress', 'Settings'] as const) {
    await tab(page, where).click();
    await expect(page.getByTestId('quick-unit')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Report a bug or idea' })).toBeVisible();
  }
  const box = await page.getByTestId('quick-unit').boundingBox();
  expect(box!.x).toBeLessThan(40);
  expect(box!.y).toBeLessThan(60);

  // Story 40 (0.40.1): Settings › Units no longer carries a second weight control, so the switch is
  // checked against the line that replaced it.
  await expandSettings(page);
  const units = main(page).getByRole('region', { name: 'Units' });
  const before = (await units.textContent())?.includes('Weight is in kg') ? 'kg' : 'lb';
  const after = before === 'kg' ? 'lb' : 'kg';
  await page.getByRole('button', { name: `Weight in ${before}. Switch to ${after}` }).click();
  await expect(units).toContainText(`Weight is in ${after}`);
  await expect(page.getByRole('button', { name: `Weight in ${after}. Switch to ${before}` })).toBeVisible();

  await page.getByRole('button', { name: 'Report a bug or idea' }).click();
  const panel = page.getByRole('dialog', { name: 'QA & Feedback' });
  await expect(panel.getByLabel('What did you notice?')).toBeVisible();
  await noHorizontalScroll(page);
});

test('OBS-46BCAD: Settings is collapsible groups, closed until tapped (Story 40: seven)', async ({ page }) => {
  await fresh(page);
  await tab(page, 'Settings').click();
  const groups = page.locator('details.settings-group');
  // Story 40 (0.40.1): Extra features is promoted to the top and Help & feedback is split out of App,
  // so seven. The titles are read from the heading, not the whole summary, which now also holds a
  // live line (e.g. "Never backed up").
  await expect(groups).toHaveCount(7);
  await expect(groups.locator('.pm-panel-title')).toHaveText(['Extra features', 'Meal log', 'Workout', 'Philip & AI', 'Units', 'Help & feedback', 'Your data']);
  // Story 33 (owner, 2026-12-21): the targets and the brain moved into their groups, so Settings
  // lands with nothing open.
  await expect(page.getByRole('button', { name: 'Change daily nutrition targets' })).toBeHidden();
  await expect(page.getByRole('region', { name: 'Philip’s brain' })).toBeHidden();
  await expect(page.getByRole('region', { name: 'Philip’s memory' })).toBeHidden();
  await page.locator('#settings-meals').locator('> summary').click();
  await expect(page.getByRole('button', { name: 'Change daily nutrition targets' })).toBeVisible();
  await page.locator('#settings-ai').locator('> summary').click();
  await expect(page.getByRole('region', { name: 'Philip’s brain' }).getByRole('textbox', { name: 'Gemini API key' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Philip’s memory' })).toBeVisible();
  // Open groups stay open when coming back.
  await tab(page, 'Home').click();
  await tab(page, 'Settings').click();
  await expect(page.getByRole('region', { name: 'Philip’s memory' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export backup' })).toBeHidden();
});

test('OBS-FF441B: the briefing preselects Philip’s bulk or cut and says why, not Maintain', async ({ page }) => {
  await fresh(page);
  await tab(page, 'Home').click();
  await main(page).getByRole('button', { name: /^Workout/ }).click();
  await liftsInKg(page);
  await main(page).getByRole('group', { name: 'Bench press' }).getByLabel('Weight (kg)').fill('100');
  await main(page).getByRole('button', { name: 'Save my numbers' }).click();
  await seedWeights(page, [73, 73.2, 72.8]);
  await page.reload();
  const phase = main(page).getByRole('radiogroup', { name: 'Phase' });
  await expect(phase.getByRole('radio', { name: 'Bulk' })).toHaveAttribute('aria-checked', 'true');
  await expect(phase.getByRole('radio', { name: 'Maintain' })).toHaveAttribute('aria-checked', 'false');
  await expect(main(page)).toContainText('No body-fat reading yet');
  await expect(main(page)).not.toContainText('(0% a week)');
});
