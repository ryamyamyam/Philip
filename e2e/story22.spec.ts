import { expect, test, type Page } from '@playwright/test';
import { fresh, noHorizontalScroll, seedWeights, tab, liftsInKg } from './helpers';

/** Story 22 (D-045): QA batch on 0.21.2 (OBS-C76DE3, OBS-70CF9A, OBS-E46BD9) and the movable main lift (PB-5.4). */
const main = (page: Page) => page.getByRole('main');
const card = (page: Page, n: number) => main(page).locator('.ex-card .ex-name').nth(n);
const SHOTS = process.env.STORY22_SHOTS;

test.use({ serviceWorkers: 'block', viewport: { width: 393, height: 793 } });

test.beforeEach(async ({ page }) => {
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
});

test('OBS-70CF9A + OBS-C76DE3: knee raise has no weight; a miss chases reps; "skip remaining sets" ends it', async ({ page }) => {
  const knee = main(page).getByRole('region', { name: 'Hanging knee raise', exact: true });
  await knee.scrollIntoViewIfNeeded();
  const set1 = knee.getByRole('listitem').first();
  await expect(set1.getByTestId('bw-only')).toHaveText('Bodyweight');
  await expect(set1.getByRole('textbox', { name: /your weight/ })).toHaveCount(0);
  await set1.getByRole('textbox', { name: 'Set 1: your reps' }).fill('5');
  await set1.getByRole('button', { name: 'Set 1: mark done' }).click();
  await expect(knee).toContainText(/No weight to take off here/);
  await expect(knee.getByRole('checkbox', { name: /Drop to/ })).toHaveCount(0);
  await expect(knee.getByRole('checkbox', { name: /End this exercise here/ })).toBeVisible();
  await knee.getByRole('button', { name: 'Keep my orders' }).click();

  const set2 = knee.getByRole('listitem').nth(1);
  await set2.getByRole('textbox', { name: 'Set 2: your reps' }).fill('6');
  await set2.getByRole('button', { name: 'Tell Philip' }).click();
  await set2.getByRole('textbox').last().fill('Skip remaining sets. Feeling fatigue.');
  await set2.getByRole('button', { name: 'Send' }).click();
  const end = knee.getByRole('checkbox', { name: /End this exercise here.*Philip’s pick/ });
  await expect(end).toHaveAttribute('aria-checked', 'true');
  await expect(knee.getByRole('checkbox', { name: /Drop to/ })).toHaveCount(0);
  if (SHOTS) await knee.screenshot({ path: `${SHOTS}/obs-c76de3-end.png` });
  await knee.getByRole('button', { name: 'Apply' }).click();
  await expect(knee.getByTestId('ended-early')).toContainText('Ended early. 2 of');
  await expect(knee.getByRole('listitem')).toHaveCount(2);
  await noHorizontalScroll(page);
});

test('OBS-C76DE3: the "Done for this one" chip', async ({ page }) => {
  const a1 = main(page).getByRole('region', { name: 'Bulgarian split squat', exact: true });
  const set1 = a1.getByRole('listitem').first();
  await set1.getByRole('button', { name: 'Set 1: as ordered' }).click();
  await set1.getByRole('button', { name: 'Tell Philip' }).click();
  await set1.getByRole('radio', { name: 'Done for this one' }).click();
  await expect(a1.getByRole('checkbox', { name: /End this exercise here.*Philip’s pick/ })).toBeVisible();
  await a1.getByRole('button', { name: 'Apply' }).click();
  await expect(a1.getByTestId('ended-early')).toBeVisible();
});

test('OBS-E46BD9: swap after a set is done; the note "I am using the other machine" opens the swap list', async ({ page }) => {
  const a1 = main(page).getByRole('region', { name: 'Bulgarian split squat', exact: true });
  const set1 = a1.getByRole('listitem').first();
  await set1.getByRole('button', { name: 'Set 1: as ordered' }).click();
  const set2 = a1.getByRole('listitem').nth(1);
  await set2.getByRole('button', { name: 'Tell Philip' }).click();
  await set2.getByRole('textbox').last().fill("I'm using the hack squat machine");
  await set2.getByRole('button', { name: 'Send' }).click();
  const swap = a1.getByRole('group', { name: /swap/i });
  await expect(swap).toContainText('Different machine? Pick it here.');
  await expect(swap).toContainText('Sets done stay logged under Bulgarian split squat');
  await expect(swap).toBeInViewport();
  // A machine reads as one weight, not "2 ×" per hand.
  await expect(swap.getByRole('button', { name: /^Hack squat/ })).not.toContainText('2 ×');
  if (SHOTS) await a1.screenshot({ path: `${SHOTS}/obs-e46bd9-swap.png` });
  await swap.getByRole('button', { name: /^Hack squat/ }).click();
  const hack = main(page).getByRole('region', { name: 'Hack squat', exact: true });
  await expect(hack).toContainText('Rest of the sets, swapped in from Bulgarian split squat');
  await expect(main(page).getByRole('region', { name: 'Bulgarian split squat', exact: true }).getByRole('listitem')).toHaveCount(1);
  await expect(card(page, 1)).toContainText('Bulgarian split squat');
  await expect(card(page, 2)).toContainText('Hack squat');
  await noHorizontalScroll(page);
});

test('PB-5.4: the main lift moves down; the order sticks and its card says it comes after other work', async ({ page }) => {
  await main(page).getByRole('button', { name: 'Change the order (or long-press a title)' }).click();
  const list = main(page).getByRole('region', { name: 'Your order today' });
  await list.getByRole('button', { name: 'Move Back squat down' }).click();
  await list.getByRole('button', { name: 'Save order' }).click();
  await expect(card(page, 0)).toContainText('Bulgarian split squat');
  await expect(card(page, 1)).toContainText('Back squat');
  await expect(main(page).getByRole('region', { name: 'Back squat', exact: true }).getByTestId('after-work')).toContainText('After other work today');
  await page.reload();
  await main(page).getByRole('button', { name: /Resume|Today’s workout|Train today anyway/ }).first().click();
  await expect(card(page, 1)).toContainText('Back squat');
});
