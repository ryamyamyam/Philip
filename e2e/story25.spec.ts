import { expect, test, type Page } from '@playwright/test';
import { fresh, noHorizontalScroll, seedWeights, tab, liftsInKg } from './helpers';

/** Story 25 (D-048): honest main-lift labels (PB-4.11) and the reps-left ask on the last set (PB-4.12). */
const main = (page: Page) => page.getByRole('main');

test.use({ serviceWorkers: 'block', viewport: { width: 393, height: 793 } });

test('PB-4.12: the last work set asks for reps left; one tap logs it, a second keeps it (Story 29)', async ({ page }) => {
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

  const squat = main(page).getByRole('region', { name: 'Back squat', exact: true });
  const sets = squat.getByRole('listitem');
  // Block A week 1: three warm-ups, then 65 % and 75 % (honestly 5+ in the tank) and the 85 % + set.
  await expect(sets.nth(3)).toContainText('Leave 5+ in the tank');
  await expect(sets.nth(5)).toContainText('Leave 1+ in the tank');
  await expect(main(page).getByTestId('rir-ask')).toHaveCount(0);

  // An earlier work set never asks.
  await sets.nth(3).getByRole('button', { name: 'Set 4: as ordered' }).click();
  await expect(squat.getByTestId('rir-ask')).toHaveCount(0);

  // The last work set asks once it is done.
  await sets.nth(5).getByRole('textbox').first().fill('115');
  await sets.nth(5).getByRole('textbox').nth(1).fill('7');
  await sets.nth(5).getByRole('button', { name: 'Set 6: mark done' }).click();
  const ask = squat.getByTestId('rir-ask');
  await expect(ask).toBeVisible();
  await expect(ask).toContainText('How many more clean reps did you have?');
  // Story 33 (OBS-31490F): one yes/no at a time instead of naming a number. Two yeses then a no = 2 left.
  await expect(ask.getByTestId('rir-question')).toHaveText('Could you have done one more clean rep?');
  await ask.getByTestId('rir-yes').click();
  await expect(ask.getByTestId('rir-question')).toHaveText('And 2 more?');
  await ask.getByTestId('rir-yes').click();
  await expect(ask.getByTestId('rir-question')).toHaveText('And 3 more?');
  await ask.getByTestId('rir-no').click();
  await expect(ask).toContainText('Logged: 2 left.');

  // Changing it starts the ladder again; one no = none left.
  await ask.getByTestId('rir-change').click();
  await expect(ask.getByTestId('rir-question')).toHaveText('Could you have done one more clean rep?');
  await ask.getByTestId('rir-no').click();
  await expect(ask).toContainText('Logged: nothing left.');

  // Survives a reload (stored on the set).
  await ask.getByTestId('rir-change').click();
  await ask.getByTestId('rir-yes').click();
  await ask.getByTestId('rir-no').click();
  await page.waitForTimeout(300); // let the autosave land before the reload
  await page.reload();
  await tab(page, 'Home').click();
  await main(page).getByRole('button', { name: /^Workout/ }).click();
  await main(page).getByRole('button', { name: /(?:Today’s workout|Train today anyway)|Next workout|Resume:/ }).click();
  await expect(main(page).getByRole('region', { name: 'Back squat', exact: true }).getByTestId('rir-ask')).toContainText('Logged: 1 left.');
  await noHorizontalScroll(page);
});
