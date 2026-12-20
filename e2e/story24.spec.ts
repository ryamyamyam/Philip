import { expect, test, type Page } from '@playwright/test';
import { fresh, noHorizontalScroll, seedWeights, tab, liftsInKg, openProgressGroup } from './helpers';

/** Story 24 (D-047): supersets (PB-5.7) with one rest per round, Split pair, and tape measurements. */
const main = (page: Page) => page.getByRole('main');

test.use({ serviceWorkers: 'block', viewport: { width: 393, height: 793 } });

test('PB-5.7: leg curl and knee raise run as a superset; the rest comes after the round; Split pair', async ({ page }) => {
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

  const curl = main(page).getByRole('region', { name: 'Lying leg curl', exact: true });
  const knee = main(page).getByRole('region', { name: 'Hanging knee raise', exact: true });
  const split = main(page).getByRole('region', { name: 'Bulgarian split squat', exact: true });
  await expect(curl.getByTestId('superset')).toContainText('Superset with Hanging knee raise. Go straight to it');
  await expect(knee.getByTestId('superset')).toContainText('Superset with Lying leg curl. Rest after this one');
  // Knee- and hip-dominant work never pairs.
  await expect(split.getByTestId('superset')).toHaveCount(0);

  const timer = main(page).getByRole('timer', { name: 'Rest timer' });
  await curl.scrollIntoViewIfNeeded();
  await curl.getByRole('listitem').first().getByRole('button', { name: 'Set 1: as ordered' }).click();
  await expect(timer).toHaveCount(0);
  await knee.getByRole('listitem').first().getByRole('textbox', { name: 'Set 1: your reps' }).fill('12');
  await knee.getByRole('listitem').first().getByRole('button', { name: 'Set 1: mark done' }).click();
  await expect(timer).toBeVisible();

  await curl.getByRole('button', { name: 'Split pair' }).click();
  await expect(curl.getByTestId('superset')).toHaveCount(0);
  await expect(knee.getByTestId('superset')).toHaveCount(0);
  await noHorizontalScroll(page);
});

test('Measurements: waist and shoulders with a weigh-in, the ratio on Progress', async ({ page }) => {
  await fresh(page);
  await tab(page, 'Progress').click();
  await openProgressGroup(page, 'body'); // Story 31: Body starts closed
  const form = page.getByRole('region', { name: 'Log weight' });
  await form.getByLabel('Weight (lb)').fill('171');
  await form.getByLabel('Waist (cm)').fill('80');
  await form.getByLabel('Shoulders (cm)').fill('120');
  await form.getByRole('button', { name: 'Log weight' }).click();
  const m = page.getByTestId('measurements');
  await expect(m).toContainText('120 cm');
  await expect(m).toContainText('80 cm');
  await expect(m).toContainText('Shoulder to waist1.5');
  await noHorizontalScroll(page);
});
