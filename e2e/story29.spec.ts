import { expect, test } from '@playwright/test';
import { fresh, tab } from './helpers';

/**
 * Story 29 (D-052): optimizations from the 0.28.1 code review.
 * The service worker is blocked so page.route() sees every chunk request (as on webkit-iphone).
 */
test.use({ serviceWorkers: 'block' });

test.describe('Story 29 item 3: crash safety', () => {
  test('a chunk that fails reloads once, then shows the plain fallback; Reload works', async ({ page }) => {
    await fresh(page, { at: 'home' });
    let loads = 0;
    page.on('load', () => loads++);
    await page.route(/\/assets\/SettingsView-[^/]+\.js$/, (r) => r.abort());

    await tab(page, 'Settings').click();
    const alert = page.getByRole('alert').filter({ hasText: 'Something broke on this screen' });
    await expect(alert).toBeVisible();
    // One reload for the deploy case, not a loop.
    expect(loads).toBe(1);
    await page.waitForTimeout(500);
    expect(loads).toBe(1);
    // The tab bar stays, so the rest of the app is still reachable.
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();

    await alert.getByRole('button', { name: 'Details' }).click();
    await expect(alert.locator('.error-details')).not.toBeEmpty();

    await page.unroute(/\/assets\/SettingsView-[^/]+\.js$/);
    await alert.getByRole('button', { name: 'Reload' }).click();
    await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible();
    // The chunk loaded, so the next deploy gets its own reload again.
    expect(await page.evaluate(() => sessionStorage.getItem('philip-chunk-reload'))).toBeNull();
  });
});
