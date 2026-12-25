/**
 * Story 37 (0.37.4): the explorer's scroll ranges, and what the 25-state grid can actually show.
 */
import { describe, expect, it } from 'vitest';
import { bodyFatRange, EXPLORE, snap, values, weightRange } from './explore';
import { bodyIndexes, FFMI_BUCKETS, FMI_BUCKETS, renderPick } from './silhouette';

describe('the scroll ranges', () => {
  it('weight follows his own height instead of a fixed span of dead travel', () => {
    const r = weightRange(175);
    expect(r.min).toBe(49); // BMI 16
    expect(r.max).toBe(123); // BMI 40, rounded up
    const tall = weightRange(190);
    expect(tall.min).toBeGreaterThan(r.min);
    expect(tall.max).toBeGreaterThan(r.max);
  });

  it('stays inside the outer clamp at any height', () => {
    for (const h of [140, 160, 175, 190, 210]) {
      const r = weightRange(h);
      expect(r.min).toBeGreaterThanOrEqual(EXPLORE.kgFloor);
      expect(r.max).toBeLessThanOrEqual(EXPLORE.kgCeil);
      expect(r.max).toBeGreaterThan(r.min);
    }
  });

  it('falls back to the clamp when the height is unknown', () => {
    expect(weightRange(null)).toEqual({ min: EXPLORE.kgFloor, max: EXPLORE.kgCeil, step: EXPLORE.kgStep });
  });

  it('body fat runs 3 to 45, in halves', () => {
    const r = bodyFatRange();
    expect([r.min, r.max]).toEqual([3, 45]);
    const all = values(r);
    expect(all[0]).toBe(3);
    expect(all.at(-1)).toBe(45);
    expect(all[1]).toBe(3.5);
  });

  it('snaps a number onto a real stop, and never past the ends', () => {
    const r = bodyFatRange();
    expect(snap(16.4, r)).toBe(16.5);
    expect(snap(0, r)).toBe(3);
    expect(snap(99, r)).toBe(45);
  });
});

describe('what the 25-state grid covers (owner chose 25, 2026-12-25)', () => {
  const at = (weightKg: number, bodyFatPct: number) => bodyIndexes({ heightCm: 175, weightKg, bodyFatPct });
  const inGrid = (ffmi: number, fmi: number) =>
    ffmi >= FFMI_BUCKETS[0]! && ffmi <= FFMI_BUCKETS[FFMI_BUCKETS.length - 1]! && fmi >= FMI_BUCKETS[0]! && fmi <= FMI_BUCKETS[FMI_BUCKETS.length - 1]!;

  it('the ends of the scrolls clamp, and the panel says so rather than pretending', () => {
    // The code grid stays at 16 until the nine new renders land (see silhouette.ts). Until then a lean-heavy
    // build and a very high body fat both sit outside it, which is what the "stops changing" line is for.
    const lean = at(85, 10); // FFMI 25.0
    const heavy = at(80, 40); // FFMI 15.7, FMI 10.4
    expect(inGrid(lean.ffmi, lean.fmi)).toBe(false);
    expect(inGrid(heavy.ffmi, heavy.fmi)).toBe(false);
  });

  it('the middle of the scrolls is covered, which is where he lives', () => {
    for (const [w, bf] of [[70, 15], [79, 16.4], [80, 20], [75, 12]] as const) {
      const ix = at(w, bf);
      expect(inGrid(ix.ffmi, ix.fmi)).toBe(true);
    }
  });

  it('his own numbers sit comfortably inside it', () => {
    const mine = at(79, 16.4);
    expect(inGrid(mine.ffmi, mine.fmi)).toBe(true);
  });

  it('every pick names a file on the grid, and blends towards a neighbour on it', () => {
    for (const w of [55, 70, 75, 95, 120]) {
      for (const bf of [3, 10, 16.4, 25, 45]) {
        const pick = renderPick({ heightCm: 175, weightKg: w, bodyFatPct: bf });
        expect(pick.base).toMatch(/^body-l\d\d-f\d\d\.webp$/);
        if (pick.blend) expect(pick.blend.file).toMatch(/^body-l\d\d-f\d\d\.webp$/);
        if (pick.blend) expect(pick.blend.opacity).toBeLessThanOrEqual(0.5);
      }
    }
  });
});
