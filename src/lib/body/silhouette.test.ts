/** Story 36 (OBS-8C73DF): the figure follows the numbers, and stays a body at the edges. */
import { describe, expect, it } from 'vitest';
import { bodyIndexes, FFMI_BUCKETS, FMI_BUCKETS, leanOf, NUDGE, renderFile, renderPick, silhouetteOf } from './silhouette';

/** Made-up sample numbers. */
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

/** Numbers at 200 cm that land exactly on an FFMI / FMI pair (height² = 4). */
const at = (ffmi: number, fmi: number) => ({ heightCm: 200, weightKg: (ffmi + fmi) * 4, bodyFatPct: (fmi / (ffmi + fmi)) * 100 });

describe('which render stands for the numbers', () => {
  it('now, goal and the 95 / 30 check', () => {
    expect(renderPick(him)).toEqual({ base: 'body-l19-f04.webp', blend: { file: 'body-l17-f04.webp', opacity: 0.13 } });
    expect(renderPick({ heightCm: 175, weightKg: 74, bodyFatPct: 14 })).toEqual({ base: 'body-l21-f04.webp', blend: { file: 'body-l21-f02.webp', opacity: 0.31 } });
    expect(renderPick({ heightCm: 175, weightKg: 86, bodyFatPct: 30 })).toEqual({ base: 'body-l19-f09.webp', blend: { file: 'body-l21-f09.webp', opacity: 0.33 } });
  });

  it('every bucket centre is its own render, with nothing over it', () => {
    for (const l of FFMI_BUCKETS) for (const f of FMI_BUCKETS) expect(renderPick(at(l, f))).toEqual({ base: renderFile(l, f), blend: null });
  });

  it('clamps to the edge of the grid', () => {
    expect(renderPick(at(14, 1))).toEqual({ base: 'body-l17-f02.webp', blend: null });
    expect(renderPick(at(27, 14))).toEqual({ base: 'body-l23-f09.webp', blend: null });
    expect(renderPick({ heightCm: 0, weightKg: 400, bodyFatPct: 99 }).base).toMatch(/^body-l(17|19|21|23)-f(02|04|06|09)\.webp$/);
  });

  it('uses the real distance between buckets: 6 to 9 is wider than 4 to 6', () => {
    expect(renderPick(at(19, 7.2))).toEqual({ base: 'body-l19-f06.webp', blend: { file: 'body-l19-f09.webp', opacity: 0.4 } });
    expect(renderPick(at(19, 7.8))).toEqual({ base: 'body-l19-f09.webp', blend: { file: 'body-l19-f06.webp', opacity: 0.4 } });
  });

  it('the picture does not jump where the nearest bucket changes', () => {
    const a = renderPick(at(19.99, 4));
    const b = renderPick(at(20.01, 4));
    expect([a.base, a.blend!.file]).toEqual([b.blend!.file, b.base]);
    expect(a.blend!.opacity + b.blend!.opacity).toBeCloseTo(1, 1);
  });
});

describe('muscle and visceral readings', () => {
  it('change nothing when they are absent', () => {
    expect(bodyIndexes(him, { musclePct: null, visceralLevel: undefined })).toEqual(bodyIndexes(him));
    expect(bodyIndexes(him, { musclePct: Number.NaN })).toEqual(bodyIndexes(him));
    expect(bodyIndexes(him).ffmi).toBeCloseTo(silhouetteOf(him).ffmi, 2);
  });

  it('change nothing when they read what these numbers imply', () => {
    const base = bodyIndexes(him);
    const same = bodyIndexes(him, { musclePct: (100 - him.bodyFatPct) * NUDGE.muscleOfLean, visceralLevel: base.fmi * NUDGE.visceralPerFmi });
    expect(same.ffmi).toBeCloseTo(base.ffmi, 6);
    expect(same.fmi).toBeCloseTo(base.fmi, 6);
  });

  it('muscle moves only the frame, visceral only the middle, by one index point at most', () => {
    const base = bodyIndexes(him);
    const up = bodyIndexes(him, { musclePct: 60 });
    expect(up.ffmi - base.ffmi).toBeCloseTo(1, 6);
    expect(up.fmi).toBe(base.fmi);
    const belly = bodyIndexes(him, { visceralLevel: 30 });
    expect(belly.fmi - base.fmi).toBeCloseTo(1, 6);
    expect(belly.ffmi).toBe(base.ffmi);
    expect(bodyIndexes(him, { musclePct: 10 }).ffmi - base.ffmi).toBeCloseTo(-1, 6);
  });
});
