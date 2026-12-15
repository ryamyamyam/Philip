/**
 * Story 28 (D-051): feature-module rules, checked on every test run (no new dependency).
 *
 * 1. Boundaries: code outside `src/features/<name>/` may import only that feature's top-level files
 *    (its public entries). Anything in a subfolder (`internal/`, `ui/`, `lib/` …) is private to it.
 * 2. Copy (D-023): every feature's strings (`internal/i18n*.ts`) are words only, no emoji.
 */
import { describe, expect, it } from 'vitest';

/** Every source file as text, keyed `/src/…`. Tests are skipped: they are not shipped code. */
const SOURCES = import.meta.glob(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

const IMPORT = /(?:from\s+|import\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g;

/** POSIX path join + normalise (`/src/a/b` + `../c` → `/src/a/c`). */
function resolvePath(fromFile: string, spec: string): string {
  const parts = fromFile.split('/').slice(0, -1);
  for (const seg of spec.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg !== '.') parts.push(seg);
  }
  return parts.join('/');
}

/** `/src/features/<name>/…` → [name, path inside it], or null for files outside features. */
function featureOf(path: string): [string, string] | null {
  const m = /^\/src\/features\/([^/]+)\/(.+)$/.exec(path);
  return m ? [m[1] as string, m[2] as string] : null;
}

export function boundaryViolations(sources: Record<string, string>): string[] {
  const bad: string[] = [];
  for (const [file, text] of Object.entries(sources)) {
    const from = featureOf(file);
    for (const m of text.matchAll(IMPORT)) {
      const to = featureOf(resolvePath(file, m[1] ?? ''));
      if (!to || (from && from[0] === to[0])) continue;
      if (to[1].includes('/')) bad.push(`${file.slice(5)} → features/${to[0]}/${to[1]}`);
    }
  }
  return bad;
}

describe('D-051 feature boundaries', () => {
  it('reads the source tree', () => expect(Object.keys(SOURCES).length).toBeGreaterThan(100));

  it('nothing reaches into a feature’s private folders', () => {
    expect(boundaryViolations(SOURCES)).toEqual([]);
  });

  it('flags an import of another feature’s internals', () => {
    expect(
      boundaryViolations({
        '/src/views/X.tsx': "import { t } from '../features/notifications/internal/i18n';",
        '/src/features/a/Y.ts': "import { u } from '../b/internal/x'; import { v } from './internal/z'; const w = import('../b/Pub');",
      }),
    ).toEqual(['views/X.tsx → features/notifications/internal/i18n', 'features/a/Y.ts → features/b/internal/x']);
  });
});

const EMOJI = /\p{Extended_Pictographic}/u;
const PACKS = import.meta.glob('/src/features/*/internal/i18n*.ts', { eager: true }) as Record<string, Record<string, unknown>>;

describe('D-023 no emoji in feature strings', () => {
  it('finds the packs', () => expect(Object.keys(PACKS).length).toBeGreaterThan(0));
  for (const [name, mod] of Object.entries(PACKS)) {
    it(name, () => {
      const strings = Object.values(mod)
        .filter((v): v is Record<string, unknown> => !!v && typeof v === 'object')
        .flatMap((o) => Object.values(o))
        .filter((v): v is string => typeof v === 'string');
      expect(strings.length).toBeGreaterThan(0);
      expect(strings.filter((s) => EMOJI.test(s))).toEqual([]);
    });
  }
});
