import { expect, test, type Page } from '@playwright/test';
import { openCardActions, fresh, noHorizontalScroll, openSettings, seedWeights, tab, liftsInKg } from './helpers';

/** Story 23 (D-046): gyms, machines with calibration (PB-8.6), and "When did you leave the gym?". */
const main = (page: Page) => page.getByRole('main');
const SHOTS = process.env.STORY23_SHOTS;

test.use({ serviceWorkers: 'block', viewport: { width: 393, height: 793 } });

async function setUp(page: Page, gyms: boolean) {
  await page.clock.install({ time: new Date('2026-11-02T10:00:00') });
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
  if (gyms) {
    await openSettings(page);
    const g = page.getByTestId('gym-settings');
    for (const name of ['Home gym', 'Downtown']) {
      await g.getByRole('button', { name: 'Add a gym' }).click();
      await g.getByTestId('gym-name').fill(name);
      await g.getByRole('button', { name: 'Save' }).click();
      await expect(g.getByText(name, { exact: true })).toBeVisible();
    }
    await g.getByRole('listitem').filter({ hasText: 'Downtown' }).getByLabel('Plates here').selectOption('kg');
    await noHorizontalScroll(page);
    if (SHOTS) await g.screenshot({ path: `${SHOTS}/gyms.png` });
    await tab(page, 'Home').click();
    await main(page).getByRole('button', { name: /^Workout/ }).click();
  }
  await main(page).getByRole('button', { name: /(?:Today’s workout|Train today anyway): Day 1/ }).click();
  await main(page).getByRole('button', { name: 'Start workout' }).click();
}

test('gym chip; a new machine starts as an estimate, the first set calibrates it, and it is remembered at that gym', async ({ page }) => {
  await setUp(page, true);
  const chip = page.getByTestId('gym-chip');
  await expect(chip).toHaveValue(/.+/);
  await expect(chip.locator('option:checked')).toHaveText('Home gym');
  await chip.selectOption({ label: 'Downtown' });

  const curl = main(page).getByRole('region', { name: 'Lying leg curl', exact: true });
  await curl.scrollIntoViewIfNeeded();
  const set1 = curl.getByRole('listitem').first();
  const usual = await set1.locator('.set-target').innerText();
  await openCardActions(curl);
  await curl.getByRole('button', { name: 'Different machine' }).click();
  const picker = curl.getByTestId('machine-picker');
  await expect(picker).toContainText('Which machine?');
  await picker.getByTestId('machine-name').fill('Seated curl, back corner');
  await picker.getByRole('button', { name: 'Use this machine' }).click();
  const line = curl.getByTestId('machine-line');
  await expect(line).toContainText('On Seated curl, back corner.');
  await expect(line).toContainText('careful guess');
  await expect(line).toContainText('Not counted toward progress until calibrated.');
  await expect(set1.locator('.set-target')).not.toHaveText(usual);
  if (SHOTS) await curl.screenshot({ path: `${SHOTS}/machine-first.png` });

  // Feeler set: heavier than the guess for the same reps → this machine runs heavier than the usual one.
  await set1.getByRole('textbox', { name: /Set 1: your weight/ }).fill('60');
  await set1.getByRole('textbox', { name: 'Set 1: your reps' }).fill('12');
  await set1.getByRole('button', { name: 'Set 1: mark done' }).click();
  await expect(line).toContainText(/Read it\. This machine runs at \d+% of your usual one\./);
  await expect(line).toContainText('Counts toward progress after conversion.');
  if (SHOTS) await curl.screenshot({ path: `${SHOTS}/machine-calibrated.png` });

  // Back to the usual machine and again: the saved machine is listed with its calibration.
  await openCardActions(curl);
  await curl.getByRole('button', { name: 'Different machine' }).click();
  await expect(picker.getByRole('button', { name: /Seated curl, back corner · calibrated \d+%/ })).toBeVisible();
  await picker.getByRole('button', { name: 'My usual machine' }).click();
  await expect(curl.getByTestId('machine-line')).toHaveCount(0);
  await noHorizontalScroll(page);
});

test('no gyms set up: no chip, and Different machine still works (typed name)', async ({ page }) => {
  await setUp(page, false);
  await expect(page.getByTestId('gym-chip')).toHaveCount(0);
  const curl = main(page).getByRole('region', { name: 'Lying leg curl', exact: true });
  await openCardActions(curl);
  await curl.getByRole('button', { name: 'Different machine' }).click();
  await curl.getByTestId('machine-name').fill('Hotel gym curl');
  await curl.getByRole('button', { name: 'Use this machine' }).click();
  await expect(curl.getByTestId('machine-line')).toContainText('On Hotel gym curl.');
});

test('after 2.5 h Philip asks when he left; the finish check keeps that time', async ({ page }) => {
  await setUp(page, false);
  const bss = main(page).getByRole('region', { name: 'Bulgarian split squat', exact: true });
  await bss.getByRole('listitem').first().getByRole('button', { name: 'Set 1: as ordered' }).click();
  await expect(page.getByTestId('leave-ask')).toHaveCount(0);
  // He forgot to end it: three hours later.
  await page.clock.fastForward('03:00:00');
  const ask = page.getByTestId('leave-ask');
  await expect(ask).toContainText('Still at the gym? You started at');
  await expect(ask.getByRole('button', { name: /^I left at 10:0[5-6]/ })).toBeVisible();
  if (SHOTS) await ask.screenshot({ path: `${SHOTS}/leave-ask.png` });
  await ask.getByRole('button', { name: 'Pick the time' }).click();
  await ask.getByTestId('end-time').fill('10:45');
  await ask.getByRole('button', { name: /^I left at 10:45/ }).click();
  await expect(page.getByTestId('finish-time').getByTestId('end-time')).toHaveValue('10:45');
  await main(page).getByRole('button', { name: 'Yes, that is right' }).click();
  const minutes = await page.evaluate(async () => {
    const open = indexedDB.open('philip');
    const db: IDBDatabase = await new Promise((r) => (open.onsuccess = () => r(open.result)));
    const all: { status: string; startedAt: number; finishedAt: number }[] = await new Promise((r) => {
      const req = db.transaction('workoutSessions').objectStore('workoutSessions').getAll();
      req.onsuccess = () => r(req.result);
    });
    const s = all.find((x) => x.status === 'done')!;
    return Math.round((s.finishedAt - s.startedAt) / 60000);
  });
  expect(minutes).toBe(45);
});

test('"Still here" puts the question away', async ({ page }) => {
  await setUp(page, false);
  await page.clock.fastForward('02:31:00');
  const ask = page.getByTestId('leave-ask');
  await ask.getByRole('button', { name: 'Still here' }).click();
  await expect(ask).toHaveCount(0);
});

test('Story 37: a held chunk says the part is still loading, rather than leaving a pressed button with nothing under it', async ({ page }) => {
  // The picker lives in a lazy chunk behind Suspense. Held back, the button reads pressed and, before
  // Story 37, nothing rendered at all: no panel, no line, no way to tell it apart from a dead control.
  //
  // Two things this test keeps getting wrong, so they are written down. The chunk is SessionParts, which
  // is what `import('../SessionParts')` builds to and the only chunk carrying the name field; s23 is the
  // strings chunk, shared and already fetched with the workout screen, so delaying it proves nothing. And
  // `false` matters: the gyms extra is on either way (fresh() switches every extra on), so the picker is
  // there to open, while setting a gym up walks through Settings and fetches this chunk during the setup,
  // after which the import resolves from memory and no request is ever delayed.
  await page.route('**/assets/SessionParts-*.js', async (route) => {
    await new Promise((r) => setTimeout(r, 3000));
    await route.continue();
  });
  await setUp(page, false);
  const curl = main(page).getByRole('region', { name: 'Lying leg curl', exact: true });
  await openCardActions(curl);
  await curl.getByRole('button', { name: 'Different machine' }).click();
  await expect(curl.getByTestId('slow-part')).toBeVisible();
  // Once it lands the line goes and the picker is there, so the fallback never outstays the wait.
  await expect(curl.getByTestId('machine-name')).toBeVisible({ timeout: 15_000 });
  await expect(curl.getByTestId('slow-part')).toHaveCount(0);
});

/**
 * 0.40.6: the picker opens at the head of the card while "Different machine" sits at its foot behind
 * "More" (Story 40, 0.40.3), so on a phone it opened above the fold and nothing scrolled. Story 22's
 * scroll only ran for the swap nudge, and this path carries none.
 */
test('the machine picker comes into view when it opens from Different machine', async ({ page }) => {
  await setUp(page, true);
  const curl = main(page).getByRole('region', { name: 'Lying leg curl', exact: true });
  await openCardActions(curl);
  await curl.getByRole('button', { name: 'Different machine' }).click();
  const picker = curl.getByTestId('machine-picker');
  await expect(picker).toBeVisible();
  const height = page.viewportSize()?.height ?? 793;
  // The smooth scroll settles, so poll rather than reading one frame.
  await expect
    .poll(async () => {
      const box = await picker.boundingBox();
      return box ? box.y >= 0 && box.y < height : false;
    })
    .toBe(true);
});
