import { defineConfig, devices } from '@playwright/test';

/**
 * Primary target is WebKit (closest to iPhone Safari): `npx playwright install webkit` once.
 * The chromium-mobile project exists for environments where WebKit isn't installed.
 */
/** Written by the `setup` project; an installed app with its IndexedDB, reused by every test. */
const SEEDED = 'playwright/.auth/installed.json';

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  // Story 42 (D-065): `fullyParallel: false` parallelised files only, so the long crawls in
  // buttons.spec and workout.spec ran internally serial and formed the tail of a 4:41 run.
  fullyParallel: true,
  // Story 42: '75%' measured 6:02 with one flake; '100%' measured 6:16 with three. Past this point the
  // browsers contend instead of overlapping, so the worker count is not the lever - the per-test waiting
  // is. Keep 75%.
  workers: '75%',
  // A retry is cheaper than a re-run of the whole suite, and it is where the trace is recorded.
  retries: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173/',
    // Story 42: every test used to record a trace to disk to throw it away. Only a retry keeps one.
    trace: 'on-first-retry',
    serviceWorkers: 'allow',
  },
  webServer: {
    // Story 42: `npm run verify` builds once; each project run no longer rebuilds.
    command: 'npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/',
    reuseExistingServer: true,
    timeout: 120_000,
  },
  projects: [
    // Story 42 (0.42.2): installs the app once and saves it, IndexedDB included, for every project below.
    { name: 'setup', testMatch: /seed\.setup\.ts/, use: { ...devices['iPhone 15'], serviceWorkers: 'block' } },
    // WebKit: page.route() misses fetches from service-worker-controlled pages, so mocked Gemini
    // calls leaked to the real API. Block the SW here; offline is covered in Chromium (and skipped on WebKit).
    {
      name: 'webkit-iphone',
      use: { ...devices['iPhone 15'], serviceWorkers: 'block', storageState: SEEDED },
      dependencies: ['setup'],
    },
    {
      name: 'chromium-mobile',
      use: { ...devices['Pixel 7'], viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, storageState: SEEDED },
      dependencies: ['setup'],
    },
  ],
});
