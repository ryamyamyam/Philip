import { expect, test, type Page } from '@playwright/test';
import { fresh, markBackedUp, openTargets, tab, openSettings, openProgressGroup, readPhilip } from './helpers';

/** QA batch, Nov 13 2026. */

async function calculatedTargets(page: Page) {
  await openSettings(page);
  await page.getByRole('radiogroup', { name: 'Body weight' }).getByRole('radio', { name: 'kg' }).click();
  await page.getByRole('radiogroup', { name: 'Height' }).getByRole('radio', { name: 'cm' }).click();
  await openTargets(page);
  const calc = page.getByRole('region', { name: 'Calculator' });
  await calc.getByLabel('Sex').selectOption('male');
  await calc.getByLabel('Date of birth').fill('1998-03-01');
  await calc.getByLabel('Height (cm)').fill('180');
  await calc.getByLabel('Weight (kg)').fill('90');
  await calc.getByLabel('Your day, outside the gym').selectOption('active');
  await calc.getByRole('radio', { name: 'Lose fat' }).click();
  await calc.getByLabel('Target weight (kg)').fill('80');
  await calc.getByLabel('Rate per week (kg)').fill('0.5');
  await calc.getByRole('button', { name: 'Calculate' }).click();
  await page.getByRole('button', { name: 'Use these targets' }).click();
}

test('OBS-3037F2: after a weigh-in Philip checks the targets and offers new ones; the plan line is kept', async ({ page }) => {
  await fresh(page);
  await markBackedUp(page);
  await calculatedTargets(page);
  await tab(page, 'Progress').click();
  await openProgressGroup(page, 'body'); // Story 31: Body starts closed
  const form = page.getByRole('region', { name: 'Log weight' });
  const take = page.getByRole('region', { name: 'Philip’s take' });
  await expect(take).toHaveCount(0);

  // A small change: targets still fit.
  await form.getByLabel('Weight (kg)').fill('89.8');
  await form.getByRole('button', { name: 'Log weight' }).click();
  expect(await readPhilip(take)).toContain('Your targets still fit this weight.');
  await expect(take).toContainText('Training stays on plan');

  // A bigger change: Story 27: the targets renew by themselves, from today, with Undo.
  const status = page.getByRole('region', { name: 'Weight log' }).getByRole('status');
  await form.getByLabel('Weight (kg)').fill('86');
  await form.getByRole('button', { name: 'Log weight' }).click();
  /**
   * Story 39 (G-A3): 86 is 3.8 kg from the 89.8 just logged, so Philip asks before it goes in -- one
   * mistyped weigh-in used to move the trend and the calories with it. This one is meant, so: yes.
   */
  await expect(form.getByTestId('weight-confirm')).toContainText('Is this right?');
  await form.getByRole('button', { name: 'Yes, save it' }).click();
  // Story 35: the box pages at two rows, so the second sentence is a tap away.
  expect(await readPhilip(take, 'New weight, new numbers.')).toContain('New weight, new numbers. Updated from today:');
  await expect(take.getByTestId('weighin-auto')).toBeVisible();
  await page.screenshot({ path: 'e2e/screenshots/393-weigh-in-take.png', fullPage: true });
  // The plan line did not restart from 86 kg.
  await expect(status).toContainText('Ahead of plan by 4 kg');
  await expect(page.getByRole('region', { name: 'Weight log' }).locator('.pm-row', { hasText: 'Plan today' })).toContainText('90 kg');
  // Logging the same weight again: nothing left to change.
  await form.getByLabel('Weight (kg)').fill('86');
  await form.getByRole('button', { name: 'Log weight' }).click();
  expect(await readPhilip(take, 'Your targets still fit this weight.')).toContain('Your targets still fit this weight.');
});

test('Story 27: Undo after a weigh-in renewed the targets puts the old ones back', async ({ page }) => {
  await fresh(page);
  await markBackedUp(page);
  await calculatedTargets(page);
  await tab(page, 'Progress').click();
  await openProgressGroup(page, 'body'); // Story 31: Body starts closed
  const form = page.getByRole('region', { name: 'Log weight' });
  const take = page.getByRole('region', { name: 'Philip’s take' });
  await form.getByLabel('Weight (kg)').fill('86');
  await form.getByRole('button', { name: 'Log weight' }).click();
  expect(await readPhilip(take)).toContain('Updated from today:');
  await take.getByRole('button', { name: 'Undo, keep my old targets' }).click();
  await expect(page.getByText('Old targets are back from today.')).toBeVisible();
  expect(await readPhilip(take, 'Targets kept.')).toContain('Targets kept.');
});

test('OBS-3037F2: no calculated targets → Philip points to Targets', async ({ page }) => {
  await fresh(page);
  await markBackedUp(page);
  await tab(page, 'Progress').click();
  await openProgressGroup(page, 'body'); // Story 31: Body starts closed
  const form = page.getByRole('region', { name: 'Log weight' });
  await form.getByLabel(/Weight \((kg|lb)\)/).fill('180');
  await form.getByRole('button', { name: 'Log weight' }).click();
  const take = page.getByRole('region', { name: 'Philip’s take' });
  expect(await readPhilip(take)).toContain('Give me calculated targets');
  await take.getByRole('button', { name: 'Open Targets' }).click();
  await expect(page.getByRole('region', { name: 'Calculator' })).toBeVisible();
});
