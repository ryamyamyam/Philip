import { test as setup } from '@playwright/test';
import { install } from './helpers';

/**
 * Story 42 (0.42.2, D-065): installs the app once per run and saves the result — IndexedDB included,
 * which Playwright's storageState supports — so the other 400-odd tests do not each repeat a delete,
 * a reload and two taps through Philip's tour.
 *
 * The title carries @smoke on purpose: `--grep` filters every project, dependencies included, so
 * without the tag the smoke gate would start from an uninstalled app.
 */
setup('install the app once @smoke', async ({ page, context }) => {
  await install(page);
  await context.storageState({ path: 'playwright/.auth/installed.json', indexedDB: true });
});
