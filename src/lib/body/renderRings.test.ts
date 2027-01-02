/** Story 36.7: the generated ring table and the checked-in renders cover the same grid as the picker. */
import { expect, it } from 'vitest';
import { RENDER_RINGS } from './renderRings';
import { FFMI_BUCKETS, FMI_BUCKETS, renderFile } from './silhouette';

const files = FFMI_BUCKETS.flatMap((l) => FMI_BUCKETS.map((f) => renderFile(l, f))).sort();

it('every bucket has rings, at one height each across the grid', () => {
  expect(Object.keys(RENDER_RINGS).map((k) => `body-${k}.webp`).sort()).toEqual(files);
  for (const k of ['chest', 'waist', 'hips'] as const) {
    const ys = Object.values(RENDER_RINGS).map((r) => r[k][1]);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(1);
  }
});

it('more fat is a wider waist at every frame', () => {
  for (const l of FFMI_BUCKETS) {
    const rx = FMI_BUCKETS.map((f) => RENDER_RINGS[renderFile(l, f).slice(5, 12)]!.waist[2]);
    expect(rx).toEqual([...rx].sort((a, b) => a - b));
  }
});

it('renders are checked in as a whole set or not at all', () => {
  const front = __BODY_RENDERS__.filter((f) => !f.startsWith('body-side-'));
  const side = __BODY_RENDERS__.filter((f) => f.startsWith('body-side-'));
  if (front.length) expect(front).toEqual(files);
  // D-067: the profile set, for the side view, covers the same grid.
  if (side.length) expect(side).toEqual(files.map((f) => f.replace(/^body-/, 'body-side-')));
});
