#!/usr/bin/env node
/**
 * Story 8 (T-025): bundle size budgets. Run after `npm run build` (`npm run size`).
 * Prints every emitted file with its gzip size and fails when a budget is exceeded.
 * Budgets live here, in one place; raise one only with a note in docs/DECISIONS.md (D-030).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const DIST = new URL('../dist/', import.meta.url).pathname;

/** KB. "initial" = what the first screen downloads: index.html + entry JS + entry CSS. */
export const BUDGET = {
  initialJsGzKb: 177, // 172 → 174: D-033 (QA batch 2026-11-13); 174 → 176: D-034 (Story 11 goal check on Home); 176 → 177: D-036 (top-left quick bar, Strength legend copy)
  initialCssGzKb: 16,
  /** Largest lazy chunk (gzip). */
  lazyChunkGzKb: 30,
  /**
   * Everything the service worker precaches (raw bytes on the phone). Hard limit 1435 (owner, 2026-12-10: not lowered).
   * Verified baseline 1364.4 KB with the push settings (Story 25, D-048, after lossless PNG recompression).
   * Attention threshold 1400 KB: past it, look for waste before adding more; it is a review point, not a limit.
   */
  precacheKb: 1435, // D-052 (Story 29, owner approved 2026-12-16): the list is now the shell, the entry and the workout screen (1041.0 with the push settings, 1032.5 without; was 1452.9 precaching every chunk); limit unchanged. D-051 (Story 28): counts the service worker's own list; latin-ext font and 512 px icon no longer precached (1427.5 with the push settings). D-047 (Story 24, 2026-12-10; owner approved 1435 on 2026-12-10, measured +15 KB with the push settings: 1431.3): rest by type, supersets, hard sets, lats/mid back, goal pace, measurements; en.ts strings for lazy screens moved to lazyEn (first-screen JS 174.9). D-046 addendum (Story 23 reminders, 2026-12-06; owner approved +5–10 KB): reminders (1415.8 measured with the push settings). D-046 (Story 23, 2026-12-06; owner approved ~1405, 1407.9 measured with the push settings): gyms, machines, calibration, end time. D-045 (Story 22, 2026-12-04; approved by the owner 2026-12-04): Done for this one, no-load moves, swap mid-exercise, movable main lift. D-044 (Story 21, 2026-12-01; approved by the owner 2026-12-01): RIR e1RM, Goals by goal, Est. 1RM view, custom export, time-driven Focus (1376 in CI). Measure with VITE_PUSH_URL / VITE_PUSH_VAPID_KEY set, as CI does: the rest-alert code adds ~6 KB; D-043 (Story 20, 2026-12-01; approved by the owner 2026-12-01): gap confession, PB-9.2, Focus (1348); D-042 (Story 19, 2026-11-30; approved by the owner 2026-12-01): more swap options, own exercises, Time away, chart scale (1318); D-039 (owner, 2026-11-15): Story 16's playbook, plausibility, notes and strength code (1260); D-040 (owner, 2026-11-17): Story 17's today's line, moves, swaps, treadmill read (1300)
};

const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else files.push(p);
  }
})(DIST);

const kb = (n) => Math.round((n / 1024) * 10) / 10;
const rows = files
  .filter((f) => !f.endsWith('.map'))
  .map((f) => {
    const buf = readFileSync(f);
    return { file: relative(DIST, f), raw: buf.length, gz: /\.(js|css|html|svg|json|webmanifest)$/.test(f) ? gzipSync(buf, { level: 9 }).length : buf.length };
  })
  .sort((a, b) => b.gz - a.gz);

const html = readFileSync(join(DIST, 'index.html'), 'utf8');
/**
 * Story 40 (0.40.5): EVERY script and stylesheet index.html loads, not the first one found.
 *
 * This used to take `rows.find(...)`, which is honest only while the build emits exactly one entry
 * chunk. Splitting the vendor code into its own chunk gives two, and the old reading picked whichever
 * was larger as "initial JS" -- reporting 99.9 of 177 for a first screen that really downloads 171.5,
 * and counting the app's own entry as a lazy chunk, where it failed the 30 KB budget. A budget that
 * stops being true the moment the build shape changes is not a budget.
 */
const entries = (re) => rows.filter((r) => re.test(r.file) && html.includes(r.file));
const jsEntries = entries(/\.js$/);
const cssEntries = entries(/\.css$/);
const gzSum = (xs) => xs.reduce((n, r) => n + r.gz, 0);
const lazy = rows.filter((r) => r.file.endsWith('.js') && !jsEntries.includes(r) && r.file.startsWith('assets/'));
// Story 28 (D-051): what the service worker actually precaches (its list in dist/sw.js, plus sw.js itself).
const swList = JSON.parse(/const PRECACHE = (\[.*?\]);/s.exec(readFileSync(join(DIST, 'sw.js'), 'utf8'))?.[1] ?? 'null');
const listed = swList ? new Set(swList.map((u) => (u === './' ? 'index.html' : u.replace(/^\.\//, '')))) : null;
const precache = rows.filter((r) => !listed || listed.has(r.file) || r.file === 'sw.js').reduce((s, r) => s + r.raw, 0);

console.log('file'.padEnd(52), 'raw KB'.padStart(8), 'gzip KB'.padStart(8));
for (const r of rows) console.log(r.file.padEnd(52), String(kb(r.raw)).padStart(8), String(kb(r.gz)).padStart(8));

const checks = [
  ['initial JS (gzip)', kb(gzSum(jsEntries)), BUDGET.initialJsGzKb],
  ['initial CSS (gzip)', kb(gzSum(cssEntries)), BUDGET.initialCssGzKb],
  ['largest lazy chunk (gzip)', kb(Math.max(0, ...lazy.map((r) => r.gz))), BUDGET.lazyChunkGzKb],
  ['precache total (raw)', kb(precache), BUDGET.precacheKb],
];
let failed = false;
console.log('\nBudget');
console.log(`     first screen: ${[...jsEntries, ...cssEntries].map((r) => r.file).join(', ') || '(none found)'}`);
for (const [name, value, max] of checks) {
  const ok = value <= max;
  failed ||= !ok;
  console.log(`${ok ? 'ok  ' : 'OVER'} ${name.padEnd(28)} ${String(value).padStart(7)} KB / ${max} KB`);
}
console.log('SIZE ' + JSON.stringify(Object.fromEntries(checks.map(([n, v]) => [n, v]))));
if (failed) {
  console.error('\nSize budget exceeded. Split the code, or raise the budget with a note in D-030.');
  process.exit(1);
}
