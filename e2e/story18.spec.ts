import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { fresh, noHorizontalScroll, seedWeights, tab, liftsInKg } from './helpers';

/**
 * Story 18 (D-041): Progress in collapsible groups, Progress estimation, and the workout CSV export.
 * At 393×793, the clock on Mon 30 Nov 2026.
 */
const main = (page: Page) => page.getByRole('main');
const SHOTS = process.env.STORY18_SHOTS;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
};

test.use({ serviceWorkers: 'block', viewport: { width: 393, height: 793 } });

async function setUp(page: Page) {
  await page.clock.setFixedTime(new Date('2026-11-30T10:00:00'));
  await fresh(page, { at: 'home' });
  await main(page).getByRole('button', { name: /^Workout/ }).click();
  const lift = (name: string) => main(page).getByRole('group', { name });
  await liftsInKg(page);
  await lift('Back squat').getByLabel('Weight (kg)').fill('150');
  await lift('Bench press').getByLabel('Weight (kg)').fill('100');
  await lift('Romanian deadlift').getByLabel('Weight (kg)').fill('115');
  await lift('Overhead press').getByLabel('Weight (kg)').fill('50');
  await main(page).getByRole('button', { name: 'Save my numbers' }).click();
  await seedWeights(page, [79.8, 80, 80.1]);
  await page.reload();
  await main(page).getByRole('button', { name: 'Start cycle 1' }).click();
}

const group = (page: Page, name: string) => main(page).locator('details.settings-group', { has: page.getByRole('heading', { name, exact: true }) });

test('Progress: Body, Strength, Goals and Progress estimation are collapsible groups; Body starts closed (Story 31)', async ({ page }) => {
  await setUp(page);
  await tab(page, 'Progress').click();
  for (const name of ['Body', 'Strength', 'Goals', 'Progress estimation']) await expect(group(page, name)).toBeVisible();
  await expect(main(page).getByRole('tab')).toHaveCount(0);
  await expect(group(page, 'Body')).not.toHaveAttribute('open', '');
  await expect(group(page, 'Strength')).not.toHaveAttribute('open', '');
  await group(page, 'Strength').getByRole('heading', { name: 'Strength' }).click();
  await expect(group(page, 'Strength')).toHaveAttribute('open', '');
  await group(page, 'Body').getByRole('heading', { name: 'Body', exact: true }).click();
  await expect(group(page, 'Body')).toHaveAttribute('open', '');
  await group(page, 'Body').getByRole('heading', { name: 'Body', exact: true }).click();
  await expect(group(page, 'Body')).not.toHaveAttribute('open', '');
  // Open state survives leaving and coming back in the same run.
  await tab(page, 'Home').click();
  await tab(page, 'Progress').click();
  await expect(group(page, 'Strength')).toHaveAttribute('open', '');
  await expect(group(page, 'Body')).not.toHaveAttribute('open', '');
});

test('Progress estimation: every exercise × four weeks, warm-ups marked, deload week, export preset to 4 weeks', async ({ page }) => {
  await setUp(page);
  await tab(page, 'Progress').click();
  await group(page, 'Progress estimation').getByRole('heading', { name: 'Progress estimation' }).click();
  const est = page.getByTestId('progress-estimate');
  await expect(est).toBeVisible();
  const table = est.getByRole('table');
  await expect(table.getByRole('columnheader')).toHaveCount(5);
  await expect(table.getByRole('rowheader', { name: 'Back squat' })).toBeVisible();
  const squat = table.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Back squat' }) });
  const cells = squat.getByRole('cell');
  await expect(cells).toHaveCount(4);
  await expect(cells.nth(0)).toContainText('*'); // warm-ups
  await expect(cells.nth(0)).toContainText(/×5\+/); // block A week 1 ends on a plus set
  await expect(cells.nth(3)).toHaveText('deload');
  expect(await table.getByRole('row').count()).toBeGreaterThan(8); // the Big 4 plus accessories
  await noHorizontalScroll(page);
  await shot(page, 'story18-estimate');

  await est.getByRole('button', { name: 'Export' }).click();
  const sheet = page.getByTestId('export-sheet');
  await expect(sheet.getByRole('radio', { name: 'Next 4 weeks' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('export-preview')).toContainText(/^16 workouts · \d+ set rows$/);
});

test('Export from Workout: next to Cycle plan; today / this week (both modes) / 4 weeks; Save makes a CSV with BOM', async ({ page }) => {
  await setUp(page);
  const header = page.locator('.view-workout .pm-status-row');
  await expect(header.getByRole('button', { name: 'Export' })).toBeVisible();
  await expect(header.getByRole('button', { name: 'Cycle plan' })).toBeVisible();
  await noHorizontalScroll(page);
  await header.getByRole('button', { name: 'Export' }).click();
  const sheet = page.getByTestId('export-sheet');
  const preview = page.getByTestId('export-preview');
  await expect(sheet.getByRole('radio', { name: 'Today' })).toHaveAttribute('aria-checked', 'true');
  await expect(preview).toContainText(/^1 workout · \d+ set rows$/);
  await sheet.getByRole('radio', { name: 'This week' }).click();
  await expect(sheet.getByRole('radio', { name: 'Full week (Mon–Sun)' })).toHaveAttribute('aria-checked', 'true');
  await expect(preview).toContainText(/^4 workouts/);
  await sheet.getByRole('radio', { name: 'Today onward' }).click();
  await expect(preview).toContainText(/^4 workouts/); // Monday: today onward is the whole week
  await sheet.getByRole('radio', { name: 'Next 4 weeks' }).click();
  await expect(preview).toContainText(/^16 workouts/);
  await shot(page, 'story18-export-sheet');

  // Chromium has no file share: the download fallback.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
  });
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save to Files' }).click()]);
  expect(download.suggestedFilename()).toBe('philip-workout-2026-11-30-4w.csv');
  const text = await readFile((await download.path())!, 'utf8');
  expect(text.charCodeAt(0)).toBe(0xfeff);
  const lines = text.slice(1).split('\r\n');
  expect(lines[0]).toBe('Date,Weekday,Week,Day lift,Exercise,Set group,Weight,Unit,Reps,Sets,Status');
  expect(lines[1]).toMatch(/^2026-11-30,Mon,W1,Day 1 · Back squat,Back squat,Warm-up,/);
  expect(text).toContain(',deload');
  await expect(page.getByTestId('export-sheet')).toHaveCount(0);
});

test('Home still fits 393×793 without the body card', async ({ page }) => {
  await setUp(page);
  await tab(page, 'Home').click();
  await expect(page.getByTestId('tl-strength')).toBeVisible();
  const [sh, ih] = await page.evaluate(() => [document.documentElement.scrollHeight, window.innerHeight]);
  expect(sh).toBeLessThanOrEqual(ih + 1);
  await shot(page, 'story18-home');
});
