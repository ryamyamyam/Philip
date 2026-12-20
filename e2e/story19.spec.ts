import { expect, test, type Page } from '@playwright/test';
import { fresh, seedWeights, tab, liftsInKg } from './helpers';

/**
 * Story 19 (D-042): kg/lb on Progress, the Strength charts, more swap options + own exercise, and
 * Time away. At 393×793, the clock on Mon 30 Nov 2026 unless a test moves it.
 */
const main = (page: Page) => page.getByRole('main');
test.use({ serviceWorkers: 'block', viewport: { width: 393, height: 793 } });

async function setUp(page: Page, at = '2026-11-30T10:00:00') {
  await page.clock.setFixedTime(new Date(at));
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
  // Story 20: wait for the cycle to be written before a test moves the clock and reloads.
  await expect(main(page).getByRole('button', { name: 'Start cycle 1' })).toHaveCount(0);
}
const group = (page: Page, name: string) => main(page).locator('details.settings-group', { has: page.getByRole('heading', { name, exact: true }) });
const setUnit = async (page: Page, unit: 'kg' | 'lb') => {
  const btn = page.getByTestId('quick-unit');
  if (!(await btn.locator('.is-on').textContent())?.includes(unit)) await btn.click();
  await expect(btn.locator('.is-on')).toHaveText(unit);
};

test('OBS-07FB96: the kg ⇄ lb switch converts Progress estimation (display only)', async ({ page }) => {
  await setUp(page);
  await tab(page, 'Progress').click();
  await group(page, 'Progress estimation').getByRole('heading', { name: 'Progress estimation' }).click();
  const est = page.getByTestId('progress-estimate');
  const squat = est.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Back squat' }) });
  await setUnit(page, 'kg');
  await expect(est).toContainText('Weights in kg.');
  const kgText = (await squat.getByRole('cell').first().textContent()) ?? '';
  await setUnit(page, 'lb');
  await expect(est).toContainText('Weights in lb.');
  const lbText = (await squat.getByRole('cell').first().textContent()) ?? '';
  expect(lbText).not.toBe(kgText);
  await setUnit(page, 'kg');
  await expect(squat.getByRole('cell').first()).toHaveText(kgText);
});

test('OBS-699DBC + OBS-AC2F9A: no « » on plain panel titles; Strength has one legend row; tab marker clear of the label', async ({ page }) => {
  await setUp(page);
  await tab(page, 'Progress').click();
  const before = await page.locator('.settings-group .pm-panel-title').first().evaluate((el) => getComputedStyle(el, '::before').content);
  expect(before === 'none' || before === 'normal').toBe(true);
  await group(page, 'Strength').getByRole('heading', { name: 'Strength' }).click();
  await expect(main(page).locator('.strength-legend')).toHaveCount(1);
  await expect(main(page).locator('.strength-legend')).toContainText('Red: the PR you entered at setup');
  // The entered PR is a reference line with its dot on it, and the chart has a scale.
  const squat = main(page).getByRole('region', { name: 'Back squat' });
  await expect(squat.locator('[data-line="pr"]')).toHaveCount(1);
  await expect(squat.locator('.strength-y span')).toHaveCount(2);
  await expect(squat.locator('.strength-x span')).toHaveCount(2);
  // "Progress" in the bottom bar: the lit marker sits under the label, not over it.
  const tabBox = await tab(page, 'Progress').boundingBox();
  const marker = await tab(page, 'Progress').evaluate((el) => {
    const s = getComputedStyle(el, '::after');
    return { bottom: parseFloat(s.bottom), height: parseFloat(s.height) };
  });
  expect(tabBox).not.toBeNull();
  expect(marker.bottom + marker.height).toBeLessThanOrEqual(4);
});

test('OBS-51786D: More options always offer a no-machine exercise; Add my own exercise is used at once', async ({ page }) => {
  await setUp(page);
  await main(page).getByRole('button', { name: /^Start today|^Today|^Open today/ }).first().click().catch(() => undefined);
  const row = main(page).locator('.preview-row').first();
  await expect(row).toBeVisible();
  await row.locator('.preview-btn').click();
  const more = row.getByRole('button', { name: /^More options \(\d+\)$/ });
  await more.click();
  await expect(row.getByRole('radio', { name: /no machine/ }).first()).toBeVisible();
  await row.getByRole('button', { name: 'Add my own exercise' }).click();
  await row.getByLabel('Name').fill('Banded split squat');
  await row.getByRole('radio', { name: 'Body weight' }).click();
  await row.getByRole('button', { name: 'Add and use it' }).click();
  await expect(main(page).locator('.preview-row').first()).toContainText('Banded split squat');
});

test('Time away: "Were you away?" after a gap; Shift everything; BREAK on the calendar; Undo', async ({ page }) => {
  await setUp(page);
  // Ten days later, nothing logged.
  await page.clock.setFixedTime(new Date('2026-12-10T10:00:00'));
  await page.reload();
  await tab(page, 'Home').click();
  await main(page).getByRole('button', { name: /^Workout/ }).click();
  await expect(main(page).getByText(/Were you away\?/)).toBeVisible();
  await main(page).getByRole('button', { name: 'Yes, I was away' }).click();
  const panel = page.getByTestId('time-away');
  await expect(panel.getByLabel('From')).toHaveValue('2026-11-30');
  await expect(panel.getByLabel('To')).toHaveValue('2026-12-09');
  await expect(panel).toContainText('10 days away.');
  await expect(panel).toContainText('90%');
  await expect(panel.getByRole('radio', { name: /Shift everything/ })).toHaveAttribute('aria-checked', 'true');
  await panel.getByRole('button', { name: 'Yes, confirm' }).click();
  await expect(panel).toHaveCount(0);
  await expect(main(page).getByText(/Were you away\?/)).toHaveCount(0);
  await expect(main(page).locator('.cal-break').first()).toHaveText('BREAK');
  // Undo from Cycle plan.
  await main(page).page().locator('.workout-head-actions').getByRole('button', { name: /Cycle plan/ }).click();
  await main(page).getByRole('button', { name: 'Undo' }).click();
  await expect(main(page).getByText(/Breaks this cycle/)).toHaveCount(0);
});
