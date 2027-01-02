/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import type { OutputBundle } from 'rollup';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

/**
 * Story 29 (D-052, item 16; owner approved 2026-12-16): the JS and CSS the service worker precaches: the
 * entry chunk and what it imports, and the workout screen (the chunk holding SessionView, what it imports and
 * what it loads lazily). Every other chunk (Settings, Progress, Talk to Philip, Targets, sheets) is cached by
 * the fetch handler the first time it is opened.
 *
 * Story 34.1 (D-057 addendum, owner approved 2026-12-22): "Enter yourself" (TypeFoodView) joins the list.
 * Story 27 moved it to its own page (#/meals/type), which put it outside the precache, so a cold offline
 * start could not type a meal in at all — against the offline-first invariant, and the cause of the
 * long-standing `food-logging` "works offline after first load" failure.
 */
function precachedCode(bundle: OutputBundle): Set<string> {
  const keep = new Set<string>();
  const add = (f: string) => {
    const c = bundle[f];
    if (!c || keep.has(f)) return;
    keep.add(f);
    if (c.type !== 'chunk') return;
    c.imports.forEach(add);
    c.viteMetadata?.importedCss.forEach((css) => keep.add(css));
  };
  const chunks = Object.values(bundle).filter((c) => c.type === 'chunk');
  for (const c of chunks) if (c.isEntry) add(c.fileName);
  const screens = [
    '/src/views/workout/SessionView.tsx',
    // Story 34.1: the food flow and the two watchers the shell mounts on every screen.
    '/src/views/TypeFoodView.tsx',
    '/src/components/GoalWatcher.tsx',
    '/src/components/PlaybookWatcher.tsx',
  ];
  for (const c of chunks) {
    if (!Object.keys(c.modules).some((m) => screens.some((s) => m.endsWith(s)))) continue;
    add(c.fileName);
    c.dynamicImports.forEach(add);
  }
  return keep;
}

/**
 * Generates dist/sw.js with its precache list (shell, entry, workout screen, fonts and images; see
 * precachedCode). Hand-rolled instead of a PWA plugin to keep dependencies minimal.
 */
function serviceWorker(): Plugin {
  return {
    name: 'philip-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      // Story 28 (D-051): not precached, fetched (and then cached by the service worker) only when used:
      // the accented-letters subset of the pixel font (English copy never needs it; a typed food name with
      // an accent loads it on demand) and the 512 px install icon (read by iOS at install, not offline).
      const notPrecached = (f: string) => /latin-ext-.*\.woff2$/.test(f);
      const code = precachedCode(bundle);
      const isCode = (f: string) => f.endsWith('.js') || f.endsWith('.css');
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map') && !notPrecached(f) && (!isCode(f) || code.has(f)));
      const publicFiles = ['manifest.webmanifest', 'icon-192.png', 'apple-touch-icon.png', 'favicon.svg'];
      const precache = ['./', ...files.map((f) => `./${f}`), ...publicFiles.map((f) => `./${f}`)];
      const version = createHash('sha256').update(precache.join('|') + Date.now()).digest('hex').slice(0, 12);
      const template = readFileSync(new URL('./src/sw-template.js', import.meta.url), 'utf8');
      const source = template
        .replace('__PRECACHE__', JSON.stringify(precache))
        .replace('__VERSION__', JSON.stringify(version));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

/**
 * Story 36.5: the mannequin renders checked in under public/body, so the app only asks for files that
 * exist. They are not in the precache list above (publicFiles is explicit): the service worker keeps each
 * one after its first view.
 */
function bodyRenders(): string[] {
  const dir = new URL('./public/body/', import.meta.url);
  return existsSync(dir) ? readdirSync(dir).filter((f) => /^body-(side-)?l\d{2}-f\d{2}\.webp$/.test(f)).sort() : [];
}

export default defineConfig({
  // Relative base so the build works at https://<user>.github.io/<repo>/ for any repo name.
  base: './',
  define: { __APP_VERSION__: JSON.stringify((JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }).version), __BODY_RENDERS__: JSON.stringify(bodyRenders()) },
  plugins: [react(), serviceWorker()],
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        /**
         * Story 40 (0.40.5): React and Dexie in their own chunk.
         *
         * They are about 100 KB gzipped of a 173 KB first screen and they change only when a dependency
         * is bumped, which is rarely. Held apart, a deploy re-downloads the app chunk alone (71.6 KB)
         * instead of all 173, because the vendor file keeps its content hash and stays in the cache.
         * Measured: first load is 171.5 KB across the two, 1.5 KB BELOW the single chunk -- the vendor
         * boundary compresses better than the combined file. It also clears Vite's 500 KB raw warning.
         */
        manualChunks: { vendor: ['react', 'react-dom', 'react-dom/client', 'dexie', 'dexie-react-hooks'] },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    setupFiles: ['src/test/setup.ts'],
  },
});
