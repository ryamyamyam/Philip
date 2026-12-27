import { expect, test, type Page } from '@playwright/test';
import { expandSettings, fresh, pageToday, tab, openProgressGroup } from './helpers';
import { strengthSeed } from './story16-seed';

/**
 * Story 28 (D-051): extras hidden by default, Talk to Philip check-ins, My own menu, the notification
 * check. Test data only.
 */
test.use({ serviceWorkers: 'block', viewport: { width: 393, height: 793 } });

const main = (page: Page) => page.getByRole('main');

/** The Story 16 lifter (program, cycles, sessions), optionally in own-menu mode. Test data only. */
async function seedLifter(page: Page, own: boolean) {
  await expect
    .poll(async () =>
      page.evaluate(async () => {
        const db: IDBDatabase = await new Promise((res) => {
          const r = indexedDB.open('philip');
          r.onsuccess = () => res(r.result);
        });
        const n = await new Promise<number>((res) => {
          const q = db.transaction('meta').objectStore('meta').count('playbookUpdate');
          q.onsuccess = () => res(q.result);
        });
        db.close();
        return n;
      }),
    )
    .toBe(1);
  const s = strengthSeed(await pageToday(page));
  await page.evaluate(
    async ({ s, own }) => {
      const db: IDBDatabase = await new Promise((res) => {
        const r = indexedDB.open('philip');
        r.onsuccess = () => res(r.result);
      });
      const tx = db.transaction(['trainingProgram', 'cycles', 'tmHistory', 'workoutSessions', 'slotChoices'], 'readwrite');
      tx.objectStore('trainingProgram').put(own ? { ...s.program, mode: 'own' } : s.program);
      for (const c of s.cycles) tx.objectStore('cycles').put(c);
      for (const r of s.tmHistory) tx.objectStore('tmHistory').put(r);
      for (const r of s.sessions) tx.objectStore('workoutSessions').put(r);
      for (const r of s.slotChoices) tx.objectStore('slotChoices').put(r);
      await new Promise((res) => (tx.oncomplete = res));
      db.close();
    },
    { s, own },
  );
  // Dexie's live queries don't see writes from outside the app: reload.
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
}

test('extras are hidden by default and come back from Settings (Story 40: their own group)', async ({ page }) => {
  await fresh(page, { at: 'home', extras: false });
  await tab(page, 'Progress').click();
  await openProgressGroup(page, 'body'); // Story 31: Body starts closed
  await expect(main(page).getByLabel(/Waist/)).toHaveCount(0);
  await tab(page, 'Settings').click();
  await expandSettings(page);
  const extras = main(page).getByTestId('extras-settings');
  // Story 37 added the "Why isn't this moving?" switch.
  await expect(extras.getByRole('checkbox')).toHaveCount(6);
  for (const box of await extras.getByRole('checkbox').all()) await expect(box).not.toBeChecked();
  await extras.getByRole('checkbox', { name: /Tape measurements/ }).click();
  await expect(extras.getByRole('checkbox', { name: /Tape measurements/ })).toBeChecked();
  await tab(page, 'Progress').click();
  await openProgressGroup(page, 'body'); // Story 31: Body starts closed
  await expect(main(page).getByLabel(/Waist/).first()).toBeVisible();
});

test('Talk to Philip: a weekly check-in shows the numbers; no key offers the copy for Claude', async ({ page }) => {
  await fresh(page, { at: 'home', extras: false });
  await main(page).getByRole('button', { name: 'Talk to Philip' }).click();
  await expect(page.getByRole('heading', { name: 'Talk to Philip', level: 1 })).toBeVisible();
  await main(page).getByRole('button', { name: 'Weekly check-in' }).click();
  const panel = main(page).getByTestId('insight-week');
  await expect(panel).toBeVisible();
  await expect(panel.getByText('Workouts')).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Copy numbers for Claude' })).toBeVisible();
});

test('My own menu: start, add an exercise, log a set, rest runs, finish', async ({ page }) => {
  await fresh(page, { at: 'home', extras: false });
  await seedLifter(page, true);
  await expect(main(page).getByRole('button', { name: /Workout/ })).toContainText('Your menu');
  await main(page).getByRole('button', { name: /Workout/ }).click();
  await main(page).getByTestId('own-start').click();
  const picker = main(page).getByTestId('own-picker');
  await picker.getByLabel('Search exercises').fill('lateral');
  await picker.getByRole('button').filter({ hasText: /lateral/i }).first().click();
  const card = main(page).locator('section.ex-card').first();
  await expect(card.getByText('First time.', { exact: false }).or(card.getByText('Last time', { exact: false }))).toBeVisible();
  const row = card.locator('li.own-set').first();
  await row.getByLabel(/Weight/).fill('10');
  await row.getByLabel('Reps').fill('12');
  await row.getByRole('button', { name: 'Done' }).click();
  await expect(main(page).getByRole('timer')).toBeVisible();
  await main(page).getByTestId('own-finish').click();
  await expect(main(page).getByText(/Done today: 1 sets/)).toBeVisible();
});

test('Settings › Training: plan switch, notification check names the missing build setting', async ({ page }) => {
  await fresh(page, { at: 'home', extras: false });
  await seedLifter(page, false);
  await tab(page, 'Settings').click();
  await expandSettings(page);
  const mode = main(page).getByTestId('plan-mode');
  await expect(mode.getByRole('radio', { name: 'Philip’s plan' })).toHaveAttribute('aria-checked', 'true');
  const check = main(page).getByTestId('push-check');
  await check.getByRole('button', { name: 'Check notifications' }).click();
  // No Worker in the test build: the first link fails and says how to fix it.
  await expect(check.getByTestId('push-steps')).toContainText('VITE_PUSH_URL');
  await mode.getByRole('radio', { name: 'My own menu' }).click();
  await expect(mode.getByRole('radio', { name: 'My own menu' })).toHaveAttribute('aria-checked', 'true');
  await expect(main(page).getByTestId('iphone-timer').getByRole('checkbox')).not.toBeChecked();
});
