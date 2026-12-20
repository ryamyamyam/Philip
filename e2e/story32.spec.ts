import { expect, test, type Page } from '@playwright/test';
import { expandSettings, fresh, pageToday, tab, openProgressGroup } from './helpers';
import { strengthSeed } from './story16-seed';

/**
 * Story 32 (D-055): "How long do you have?", Low battery, "Didn't feel it here", Import past training.
 * Test data only.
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


const CSV = [
  'type,date,name,exerciseId,lift,kg,reps,perHand,assist',
  'set,2025-07-15,Barbell bench,bench,bench,77.2,10,,',
  'set,2025-07-15,Old cable thing,,,40,10,,',
  'pr,2025-08-09,,,bench,108,1,,',
].join('\n');

test('start screen: pick the minutes or Low battery, and the preview follows', async ({ page }) => {
  await fresh(page, { at: 'home', extras: false });
  await seedLifter(page, false);
  await main(page).getByRole('button', { name: /Workout/ }).click();
  await main(page).getByRole('button', { name: /(?:Today’s workout|Train today anyway)|Next workout|Resume:/ }).click();
  const fit = main(page).getByTestId('time-fit');
  await expect(fit.getByRole('heading', { name: 'How long do you have?' })).toBeVisible();
  const rows = main(page).locator('.start-list > li');
  const full = await rows.count();
  await fit.getByRole('radio', { name: 'Low battery' }).click();
  await expect(fit.getByTestId('fit-line')).toContainText('Tired?');
  await expect(rows).toHaveCount(3); // main lift, one Focus move, the cardio line
  expect(full).toBeGreaterThan(3);
  await fit.getByRole('radio', { name: 'Full plan' }).click();
  await expect(rows).toHaveCount(full);
});

test('workout: "Didn\'t feel it here" shows the fix and can be undone', async ({ page }) => {
  await fresh(page, { at: 'home', extras: false });
  await seedLifter(page, false);
  await main(page).getByRole('button', { name: /Workout/ }).click();
  await main(page).getByRole('button', { name: /(?:Today’s workout|Train today anyway)|Next workout|Resume:/ }).click();
  await main(page).getByRole('button', { name: 'Start workout' }).click();
  const btn = main(page).getByTestId('feel-btn').first();
  await btn.click();
  await expect(main(page).getByTestId('feel-on').first()).toBeVisible();
  await main(page).getByTestId('feel-on').first().getByRole('button', { name: 'Undo' }).click();
  await expect(main(page).getByTestId('feel-btn').first()).toBeVisible();
});

test('Settings: import past training, see it in Progress, remove it', async ({ page }) => {
  await fresh(page, { at: 'home', extras: false });
  await seedLifter(page, false);
  await tab(page, 'Settings').click();
  await expandSettings(page);
  const box = main(page).getByTestId('history-import');
  await box.locator('input[type=file]').setInputFiles({ name: 'history.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('1 workouts, 2 sets');
  await expect(dialog).toContainText('Old cable thing');
  await dialog.getByRole('button', { name: 'Yes, import' }).click();
  await expect(box).toContainText('Imported: 1 workouts');
  await tab(page, 'Progress').click();
  await openProgressGroup(page, 'strength');
  await expect(main(page).getByTestId('past-training')).toContainText('1 workouts');
  await tab(page, 'Settings').click();
  await expandSettings(page);
  await main(page).getByTestId('history-import').getByRole('button', { name: 'Remove imported history' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
  await expect(main(page).getByTestId('history-import')).not.toContainText('Imported:');
});
