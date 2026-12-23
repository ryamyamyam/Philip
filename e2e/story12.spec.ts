import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { addManualFood, fresh, noHorizontalScroll, seedWeights, tab, openSettings, openProgressGroup, liftsInKg, readPhilip } from './helpers';

// The version line follows package.json (bumped every story, CLAUDE.md).
const VERSION = (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }).version;

/**
 * Story 12: Re-plan with Philip on demand (manual mode of the goal sheet), the goal date, "Your time",
 * the 60-minute lifting budget, Copy to today, the day slide and the version line.
 */
const main = (page: Page) => page.getByRole('main');
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Update goals' });
const SHOTS = process.env.STORY12_SHOTS;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false });
};

// Gemini is mocked with page.route(), which misses service-worker fetches (see photo.spec.ts).
test.use({ serviceWorkers: 'block', viewport: { width: 393, height: 793 } });

async function setKey(page: Page) {
  await openSettings(page);
  await page.getByRole('textbox', { name: 'Gemini API key' }).fill('test-key-123');
  await page.getByRole('region', { name: 'Gemini key on this phone' }).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Gemini settings saved.' })).toBeVisible();
}

/** Program set up and cycle 1 started on 2 Nov at 73 kg (Philip's goal: 74 kg). */
async function startCycleOne(page: Page) {
  await tab(page, 'Home').click();
  await main(page).getByRole('button', { name: /^Workout/ }).click();
  const lift = (name: string) => main(page).getByRole('group', { name });
  await liftsInKg(page);
  await lift('Back squat').getByLabel('Weight (kg)').fill('150');
  await lift('Bench press').getByLabel('Weight (kg)').fill('100');
  await lift('Romanian deadlift').getByLabel('Weight (kg)').fill('115');
  await lift('Overhead press').getByLabel('Weight (kg)').fill('50');
  await main(page).getByRole('button', { name: 'Save my numbers' }).click();
  await seedWeights(page, [73, 73.2, 72.8]);
  await page.reload();
  await main(page).getByRole('button', { name: 'Start cycle 1' }).click();
  await expect(main(page).getByRole('button', { name: /(?:Today’s workout|Train today anyway): Day 1/ })).toBeVisible();
}

const openAsk = async (page: Page) => {
  await tab(page, 'Home').click();
  await main(page).getByRole('button', { name: 'Talk to Philip' }).click();
  await expect(page.getByRole('heading', { name: 'Talk to Philip', level: 1 })).toBeVisible();
};
const replan = (page: Page) => main(page).getByRole('button', { name: 'Update goals' });

test('the button: hidden before the first cycle; on Plan, Goals and Ask Philip during one; still usable while a workout is open', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-02T10:00:00'));
  await fresh(page, { at: 'home' });
  await openAsk(page);
  await expect(replan(page)).toHaveCount(0);

  await startCycleOne(page);
  await openAsk(page);
  await expect(replan(page)).toBeEnabled();

  await tab(page, 'Progress').click();
  await openProgressGroup(page, 'goals');
  await expect(page.getByRole('region', { name: 'Goals' }).last().getByRole('button', { name: 'Update goals' })).toBeEnabled();

  await tab(page, 'Home').click();
  await main(page).getByRole('button', { name: /^Workout/ }).click();
  await main(page).getByRole('button', { name: 'Cycle plan' }).click();
  await expect(main(page)).toContainText('New numbers, new target?');
  await expect(replan(page)).toBeEnabled();
  await noHorizontalScroll(page);
  await shot(page, '1-plan-card');

  // Home keeps its single action and still fits the screen.
  await tab(page, 'Home').click();
  await expect(main(page).getByRole('button', { name: 'Update goals' })).toHaveCount(0);

  // Open workout → disabled with the plain line.
  await main(page).getByRole('button', { name: /^Workout/ }).click();
  await main(page).getByRole('button', { name: /(?:Today’s workout|Train today anyway)/ }).click();
  expect(await readPhilip(main(page))).toContain('Give me 60 minutes');
  await expect(main(page)).toContainText('(outside the 60)');
  await main(page).getByRole('button', { name: 'Start workout' }).click();
  // Story 15: Update goals never restarts the cycle, so an open workout doesn't block it.
  await openAsk(page);
  await replan(page).click();
  const s = sheet(page);
  await expect(s).toContainText('Cycle 1 keeps going');
  await expect(s.getByRole('button', { name: 'Generate plan' })).toBeEnabled();
});

// Story 15: the weigh-in hand-off and the manual plan review are "Update goals" now (e2e/story15.spec.ts).

test('your time: days a week and minutes re-plan on Confirm; the version line', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-02T10:00:00'));
  await fresh(page, { at: 'home' });
  await startCycleOne(page);
  await openSettings(page);
  await expect(main(page)).toContainText(`Version ${VERSION}`);
  const time = main(page).getByRole('group', { name: 'Your time' });
  await expect(time.getByRole('radio', { name: '4' })).toHaveAttribute('aria-checked', 'true');
  await expect(time.getByLabel('Lifting, min/session')).toHaveValue('60');
  await time.getByRole('radio', { name: '3' }).click();
  await time.getByLabel('Lifting, min/session').selectOption('45');
  await expect(time).toContainText('Training days: Mon Tue Thu Fri →');
  await expect(time).toContainText('about 5.3 weeks at 3 days a week');
  await expect(time).toContainText('Lifting: up to 45 min a session (was 60)');
  // Carb days follow the new weekdays: training days up, rest days down.
  await expect(time).toContainText('Training days ');
  await expect(time).toContainText('rest days ');
  // Both boxes sit on one line.
  const boxes = await Promise.all(['Lifting, min/session', 'Cardio, min/session max'].map((l) => time.getByLabel(l).boundingBox()));
  expect(Math.abs((boxes[0]?.y ?? 0) - (boxes[1]?.y ?? 99))).toBeLessThan(2);
  await shot(page, '6-your-time');
  await time.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Your time is saved.' })).toBeVisible();
  await expect(main(page).getByRole('group', { name: 'Training days' })).toContainText('Pick 3.');
  await expect(time.getByRole('button', { name: 'Confirm' })).toBeDisabled();

  await tab(page, 'Home').click();
  await main(page).getByRole('button', { name: /^Workout/ }).click();
  await main(page).getByRole('button', { name: /(?:Today’s workout|Train today anyway)/ }).click();
  expect(await readPhilip(main(page))).toContain('Give me 45 minutes');
});

test('copy to today from a swipe, with a meal choice; the day slides when it changes', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit has no Touch constructor for synthetic swipes; verify on a real iPhone.');
  await fresh(page, { at: 'meals' });
  await page.getByRole('button', { name: 'Previous day' }).click();
  await expect(page.getByRole('heading', { name: 'Yesterday' })).toBeVisible();
  await addManualFood(page, { name: 'Chicken rice', calories: '600', protein: '40', fat: '15', carbs: '70', meal: 'Lunch' });
  await expect(page.getByRole('region', { name: 'Lunch' }).getByText('Chicken rice')).toBeVisible();
  await page.evaluate(() => {
    const el = document.querySelector('.meal-card[aria-label="Lunch"] .swipe-content');
    if (!el) throw new Error('row not found');
    const r = el.getBoundingClientRect();
    const y = r.top + r.height / 2;
    const x0 = r.left + r.width * 0.7;
    const touch = (x: number) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
    const fire = (type: string, x: number, list: boolean) =>
      el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: list ? [touch(x)] : [], changedTouches: [touch(x)] }));
    fire('touchstart', x0, true);
    for (let i = 1; i <= 6; i++) fire('touchmove', x0 - (200 * i) / 6, true);
    fire('touchend', x0 - 200, false);
  });
  const actions = page.getByRole('group', { name: /Actions for “Chicken rice”/ });
  await expect(actions.getByRole('button', { name: 'Move' })).toBeVisible();
  await expect(actions.getByRole('button', { name: 'Delete' })).toBeVisible();
  await actions.getByRole('button', { name: 'Copy to today' }).click();
  const dlg = page.getByRole('dialog', { name: 'Copy “Chicken rice” to today' });
  await expect(dlg.getByRole('radio', { name: 'Lunch' })).toHaveAttribute('aria-checked', 'true');
  await dlg.getByRole('radio', { name: 'Dinner' }).click();
  await dlg.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Copied to today’s dinner' })).toBeVisible();
  // The original stays.
  await expect(page.getByRole('region', { name: 'Lunch' }).getByText('Chicken rice')).toBeVisible();

  // Forward: the new day comes in from the right.
  const dx = await page.evaluate(async () => {
    (document.querySelector('button[aria-label="Next day"]') as HTMLButtonElement).click();
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      const a = document.querySelector('.day-slide')?.getAnimations()[0];
      const k = (a?.effect as KeyframeEffect | undefined)?.getKeyframes()[0];
      if (k) return String(k.transform);
    }
    return null;
  });
  expect(dx).toBe('translateX(36px)');
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Dinner' }).getByText('Chicken rice')).toBeVisible();
  await noHorizontalScroll(page);
});
