/** Story 36 (OBS-8C73DF): the figure follows the numbers, and stays a body at the edges. */
import { describe, expect, it } from 'vitest';
import { leanOf, silhouetteOf } from './silhouette';

const him = { heightCm: 175, weightKg: 70, bodyFatPct: 18 };

describe('the figure from the numbers', () => {
  it('reads the sample numbers as a plausible build', () => {
    const s = silhouetteOf(him);
    expect(leanOf(him)).toBeCloseTo(57.4, 1);
    expect(s.ffmi).toBeCloseTo(18.7, 1);
    expect(s.shoulder).toBeGreaterThan(s.waist);
  });

  it('fat widens the middle and the side view, not the shoulders', () => {
    const lean = silhouetteOf({ ...him, bodyFatPct: 10 });
    const fat = silhouetteOf({ ...him, bodyFatPct: 30 });
    expect(fat.waist).toBeGreaterThan(lean.waist);
    expect(fat.waistDepth).toBeGreaterThan(lean.waistDepth);
    expect(fat.shoulder).toBeLessThan(lean.shoulder);
  });

  it('more lean mass at the same body fat widens the frame', () => {
    const a = silhouetteOf(him);
    const b = silhouetteOf({ ...him, weightKg: 90 });
    expect(b.shoulder).toBeGreaterThan(a.shoulder);
    expect(b.arm).toBeGreaterThan(a.arm);
  });

  it('the same build at a greater height draws the same, because it is an index', () => {
    const a = silhouetteOf({ heightCm: 170, weightKg: 68.5, bodyFatPct: 18 });
    const b = silhouetteOf({ heightCm: 190, weightKg: 85.6, bodyFatPct: 18 });
    expect(Math.abs(a.shoulder - b.shoulder)).toBeLessThan(1);
  });

  it('an impossible reading still draws a body', () => {
    const s = silhouetteOf({ heightCm: 0, weightKg: 400, bodyFatPct: 99 });
    expect(s.waist).toBeLessThanOrEqual(52);
    expect(s.shoulder).toBeGreaterThanOrEqual(30);
  });
});
