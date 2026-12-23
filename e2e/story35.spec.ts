import { expect, test, type Page } from '@playwright/test';
import { fresh, noHorizontalScroll, openProgressGroup, tab } from './helpers';

/** Story 35 (D-058): body fat and the tape on a weigh-in; Philip's dialog box pages at two rows. */
const main = (page: Page) => page.getByRole('main');

test.use({ serviceWorkers: 'block', viewport: { width: 393, height: 793 } });

/** Story 29: a US-English locale starts the body-weight switch on lb, so never hard-code the unit. */
const weightField = (page: Page) => main(page).getByLabel(/^Weight \(/);

async function openBody(page: Page) {
  await tab(page, 'Progress').click();
  await openProgressGroup(page, 'body');
}

test('body fat is offered without the extras, and the tape sites are not', async ({ page }) => {
  await fresh(page, { extras: false, at: 'home' });
  await openBody(page);
  await expect(main(page).getByLabel('Body fat (%)')).toBeVisible();
  await expect(main(page).getByLabel('Read with')).toBeVisible();
  for (const label of ['Shoulders (cm)', 'Chest (cm)', 'Waist (cm)', 'Upper arm (cm)', 'Thigh (cm)']) {
    await expect(main(page).getByLabel(label)).toHaveCount(0);
  }
});

test('the tape sites appear once Extra features are on', async ({ page }) => {
  await fresh(page, { at: 'home' });
  await openBody(page);
  for (const label of ['Shoulders (cm)', 'Chest (cm)', 'Waist (cm)', 'Upper arm (cm)', 'Thigh (cm)']) {
    await expect(main(page).getByLabel(label)).toBeVisible();
  }
  await noHorizontalScroll(page);
});

test('a reading shows in Progress › Body, and the method is remembered next time', async ({ page }) => {
  await fresh(page, { extras: false, at: 'home' });
  await openBody(page);
  await weightField(page).fill('170');
  await main(page).getByLabel('Body fat (%)').fill('15');
  await main(page).getByLabel('Read with').selectOption('dexa');
  await main(page).getByRole('button', { name: 'Log weight' }).click();

  const panel = main(page).getByTestId('body-fat');
  await expect(panel).toContainText('15 % · DEXA');
  await expect(panel).toContainText('one reading');
  // "Remember last": the picker comes back on DEXA without being set again.
  await expect(main(page).getByLabel('Read with')).toHaveValue('dexa');
});

test('two readings from one method average into what the targets use', async ({ page }) => {
  await fresh(page, { extras: false, at: 'home' });
  await openBody(page);
  const log = async (date: string, kg: string, pct: string) => {
    await weightField(page).fill(kg);
    await main(page).getByLabel('Body fat (%)').fill(pct);
    await main(page).getByLabel('Date').fill(date);
    await main(page).getByRole('button', { name: 'Log weight' }).click();
    await expect(weightField(page)).toHaveValue('');
  };
  await log('2026-12-01', '170', '16');
  await log('2026-12-08', '171', '14');
  await expect(main(page).getByTestId('body-fat')).toContainText('15 % (average of 2)');
});

test('a long line from Philip pages two rows at a time and the action waits for the last page', async ({ page }) => {
  await fresh(page, { at: 'home' });
  const bar = main(page).locator('.pm-dialog-with-portrait').first();
  await expect(bar).toBeVisible();
  const rows = async () => {
    const box = bar.locator('.pm-dialog-text');
    return box.evaluate((el) => Math.round(el.scrollHeight / parseFloat(getComputedStyle(el).lineHeight)));
  };
  expect(await rows()).toBeLessThanOrEqual(2);
  // Philip never ends up shorter than the box he speaks from.
  const [boxH, faceH] = await bar.evaluate((el) => [
    el.getBoundingClientRect().height,
    el.querySelector('.pm-char')?.getBoundingClientRect().height ?? 0,
  ]);
  expect(faceH).toBeGreaterThan(boxH);
  const next = bar.getByRole('button', { name: 'More' });
  if (await next.count()) {
    await expect(bar.locator('.pm-dialog-action')).toHaveCount(0);
    while (await bar.getByRole('button', { name: 'More' }).count()) {
      await bar.getByRole('button', { name: 'More' }).click();
      expect(await rows()).toBeLessThanOrEqual(2);
    }
  }
});
