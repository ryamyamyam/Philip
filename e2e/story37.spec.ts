import { expect, test, type Page } from '@playwright/test';
import { expandSettings, fresh, markBackedUp, openProgressGroup, setExtras, tab } from './helpers';

/**
 * Story 37 (D-060). Covers the surfaces this story added, on seeds that stay simple enough to be read at a
 * glance. The progression rules themselves (PB-4.13 correction, PB-4.15 banked steps, PB-4.16, PB-9.3's
 * quiet period, PB-9.4's lever) are pinned by unit tests, which is where the real
 * evidence lives; this file checks that the screens exist, open, and say what those rules decided.
 */
const main = (page: Page) => page.getByRole('main');
test.use({ serviceWorkers: 'block', viewport: { width: 393, height: 793 } });

/** Made-up sample numbers, so the body panel and the explorer have something to draw. */
async function seedBody(page: Page) {
  await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((r) => {
      const q = indexedDB.open('philip');
      q.onsuccess = () => r(q.result);
    });
    const tx = db.transaction(['profile', 'weightEntries'], 'readwrite');
    const q = tx.objectStore('profile').get('me');
    q.onsuccess = () =>
      tx.objectStore('profile').put({ ...q.result, id: 'me', sex: 'male', heightCm: 178, weightKg: 70, bodyFatPct: 18, bodyFatDate: '2026-12-24', unitPrefs: { ...q.result.unitPrefs, weight: 'kg' } });
    tx.objectStore('weightEntries').put({ date: '2026-12-24', weightKg: 70, bodyFatPct: 18, bodyFatSource: 'scale', createdAt: 1, updatedAt: 1 });
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  });
  await page.reload();
}

/** Last backup N days ago, with enough entries that the nudge has something to protect. */
async function backupAge(page: Page, days: number) {
  await page.evaluate(async (days) => {
    // Enough weigh-ins that there is something worth protecting (BACKUP_MIN_ENTRIES).
    const seed: IDBDatabase = await new Promise((r) => {
      const q = indexedDB.open('philip');
      q.onsuccess = () => r(q.result);
    });
    const wtx = seed.transaction('weightEntries', 'readwrite');
    for (let i = 0; i < 6; i++) wtx.objectStore('weightEntries').put({ date: `2026-11-${String(i + 1).padStart(2, '0')}`, weightKg: 70 + i * 0.1, createdAt: 1, updatedAt: 1 });
    await new Promise((r) => (wtx.oncomplete = r));
    seed.close();
    const db: IDBDatabase = await new Promise((r) => {
      const q = indexedDB.open('philip');
      q.onsuccess = () => r(q.result);
    });
    const tx = db.transaction('meta', 'readwrite');
    tx.objectStore('meta').put({ key: 'lastBackupAt', value: Date.now() - days * 86_400_000 });
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  }, days);
  await page.reload();
}

test.describe('Why isn’t this moving?', () => {
  test('is hidden until the switch is on, then opens and names each decision', async ({ page }) => {
    await fresh(page, { at: 'home' });
    await tab(page, 'Settings').click();
    await expect(main(page).getByTestId('open-why-stuck')).toHaveCount(0);

    await setExtras(page, true);
    await page.reload();
    await tab(page, 'Settings').click();
    await expandSettings(page);
    const open = main(page).getByTestId('open-why-stuck');
    await expect(open).toBeVisible();
    await open.click();

    const sheet = page.getByRole('dialog');
    // Story 40 (0.40.2): one Why sheet; the section is a tab, and this door opens on it.
    await expect(sheet.getByRole('heading', { name: 'Why', exact: true })).toBeVisible();
    await expect(sheet.getByTestId('why-tab-number')).toHaveAttribute('aria-selected', 'true');
    // Every section is there, even with nothing logged: an empty answer is still an answer.
    for (const heading of ['Your training max, cycle by cycle', 'Every point on the chart, and what put it there', 'What your lifting has told the chart']) {
      await expect(sheet.getByRole('heading', { name: heading })).toBeVisible();
    }
    await expect(sheet.getByTestId('stuck-lift-bench')).toBeVisible();
    await sheet.getByTestId('stuck-lift-bench').click();
    await expect(sheet.getByTestId('stuck-lift-bench')).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('keeping the record', () => {
  test('Home nudges as the last backup ages, and sends him to the export', async ({ page }) => {
    await fresh(page, { at: 'home' });
    await markBackedUp(page);
    await page.reload();
    await expect(main(page)).not.toContainText('Last backup was');

    await backupAge(page, 9);
    await expect(main(page)).toContainText('Last backup was 9 days ago');

    await backupAge(page, 20);
    await expect(main(page)).toContainText('has not been backed up for 20 days');
  });

  test('a file can be read back, and says so plainly before there is one', async ({ page }) => {
    await fresh(page, { at: 'home' });
    // Story 40 (0.40.1): the checks sit behind the diagnostics switch now.
    await setExtras(page, true);
    await page.reload();
    await tab(page, 'Settings').click();
    await expandSettings(page);
    await main(page).getByTestId('verify-backup').click();
    await expect(main(page)).toContainText('Export a backup first');
    await expect(main(page).getByTestId('export-history-csv')).toBeVisible();
  });
});

test.describe('the mannequin', () => {
  test('is centred with the rings off, and widens when they are on', async ({ page }) => {
    await fresh(page, { at: 'home' });
    await seedBody(page);
    await tab(page, 'Progress').click();
    await openProgressGroup(page, 'body');
    const svg = main(page).getByRole('img', { name: /^Now · 70 kg/ });
    await expect(svg).toBeVisible();
    // Narrow once a render has loaded; the schematic fallback keeps the full frame for its side view.
    const narrow = await svg.getAttribute('viewBox');
    expect(narrow === '0 0 100 215' || narrow === '0 0 215 215').toBe(true);
    await main(page).getByLabel('Show measurement rings').check();
    await expect(svg).toHaveAttribute('viewBox', '0 0 215 215');
  });

  test('draws abs and muscle lines over the render, more of them when leaner (D-067)', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && /svg|attribute|filter/i.test(m.text()) && errors.push(m.text()));
    await fresh(page, { at: 'home' });
    await seedBody(page);
    await tab(page, 'Progress').click();
    await openProgressGroup(page, 'body');
    await expect(main(page).getByTestId('body-definition').first()).toBeAttached();
    await main(page).getByTestId('explore-open').click();
    const bf = main(page).getByTestId('explore-bf');
    const explorer = main(page).getByRole('img', { name: /^(Trying|Where you are now)/ }).getByTestId('body-definition');
    await bf.selectOption('8');
    await expect(explorer).toBeAttached();
    const lean = await explorer.locator('path').count();
    await bf.selectOption('30');
    await expect.poll(() => explorer.locator('path').count()).toBeLessThan(lean);
    // The side view swaps in the profile renders, keeps the lines, and has no rings to show.
    await main(page).getByTestId('fig-side').check();
    await expect(main(page).getByLabel('Show measurement rings')).toHaveCount(0);
    await expect(main(page).locator('image[href*="body-side-"]').first()).toBeAttached();
    await expect(main(page).getByRole('img', { name: /^Now · 70 kg/ }).getByTestId('body-definition')).toBeAttached();
    expect(errors).toEqual([]);
  });

  test('the explorer scrolls both numbers and can hand them to Update goals', async ({ page }) => {
    await fresh(page, { at: 'home' });
    await seedBody(page);
    await tab(page, 'Progress').click();
    await openProgressGroup(page, 'body');
    await main(page).getByTestId('explore-open').click();

    const weight = main(page).getByTestId('explore-weight');
    const bf = main(page).getByTestId('explore-bf');
    await expect(weight).toBeVisible();
    await expect(bf).toBeVisible();
    await weight.selectOption('85');
    await bf.selectOption('20');
    await expect(main(page).getByRole('img', { name: /85 kg/ })).toBeVisible();
    await expect(main(page)).toContainText('Lean mass');

    await main(page).getByTestId('explore-use').click();
    await expect(page.getByRole('dialog')).toBeVisible();
  });
});
