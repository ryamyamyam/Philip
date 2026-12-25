/**
 * Story 36 (OBS-8C73DF): a faceless figure drawn from height, weight and body fat.
 *
 * This is a schematic of the three numbers, not a picture of him and not a prediction of how he will
 * look. Where a body carries its mass is individual, and no formula knows that, so the figure only
 * says what the numbers say: how much lean mass he carries for his height, and how much fat.
 *
 * Both are read as indexes, which is how body composition is compared across heights:
 *   FFMI = lean kg / height m²   (fat-free mass index, typically about 16-25 in trained men)
 *   FMI  = fat kg  / height m²   (fat mass index)
 * Lean drives the shoulders, chest and limbs; fat drives the waist and the side-on depth. Every width
 * is clamped, so an impossible reading still draws a body rather than a shape.
 */
export interface BodyNumbers {
  heightCm: number;
  weightKg: number;
  bodyFatPct: number;
}

/** Widths in drawing units, against a figure 220 units tall. */
export interface Silhouette {
  ffmi: number;
  fmi: number;
  shoulder: number;
  chest: number;
  waist: number;
  hip: number;
  arm: number;
  thigh: number;
  /** Front to back at the waist, for the side view. */
  waistDepth: number;
  chestDepth: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r2 = (v: number) => Math.round(v * 100) / 100;

/** The middle of each range: what an average trained man of his height would draw. */
const MID_FFMI = 19;
const MID_FMI = 4;

export function silhouetteOf({ heightCm, weightKg, bodyFatPct }: BodyNumbers): Silhouette {
  const m = clamp(heightCm, 120, 230) / 100;
  const kg = clamp(weightKg, 30, 300);
  const bf = clamp(bodyFatPct, 3, 60);
  const lean = kg * (1 - bf / 100);
  const fat = kg - lean;
  const ffmi = lean / (m * m);
  const fmi = fat / (m * m);
  const dLean = ffmi - MID_FFMI;
  const dFat = fmi - MID_FMI;
  return {
    ffmi: r2(ffmi),
    fmi: r2(fmi),
    // Lean builds the frame out; fat adds a little to every girth but drives the middle.
    shoulder: r2(clamp(42 + dLean * 2.1 + dFat * 0.5, 30, 62)),
    chest: r2(clamp(34 + dLean * 1.7 + dFat * 0.9, 24, 54)),
    waist: r2(clamp(24 + dFat * 2.6 + dLean * 0.4, 16, 52)),
    hip: r2(clamp(30 + dFat * 1.4 + dLean * 0.5, 22, 50)),
    arm: r2(clamp(9 + dLean * 0.7 + dFat * 0.25, 5.5, 17)),
    thigh: r2(clamp(15 + dLean * 0.8 + dFat * 0.5, 9, 26)),
    waistDepth: r2(clamp(20 + dFat * 2.8 + dLean * 0.3, 13, 48)),
    chestDepth: r2(clamp(24 + dLean * 1.1 + dFat * 0.8, 17, 44)),
  };
}

/** Lean mass (kg) behind the figure, so a caller can show the number it was drawn from. */
export const leanOf = ({ weightKg, bodyFatPct }: BodyNumbers): number =>
  Math.round(weightKg * (1 - bodyFatPct / 100) * 10) / 10;

/* ---------------- Render buckets (Story 36.5) ---------------- */

/**
 * The pre-rendered mannequins sit on a grid of the same two indexes, so one build maps to one bucket at
 * any height. Files: `public/body/body-l{ffmi}-f{fmi}.webp`.
 */
/*
 * Story 37: the owner chose a 25-state grid (FFMI 25 and FMI 1 and 12 added) so the explorer's scrolls stop
 * clamping over his realistic range. `scripts/body-renders.py` is already widened to it, but the buckets
 * here stay at 16 until the nine new `.webp` files are checked in: a bucket with no render falls all the way
 * back to the 0.36.4 schematic, which he rejected, so widening early would show a paper doll where a clay
 * mannequin used to be. Widen these two lines in the same commit as the renders.
 */
export const FFMI_BUCKETS = [17, 19, 21, 23] as const;
export const FMI_BUCKETS = [2, 4, 6, 9] as const;

export interface BodyReadings {
  /** Muscle, % of body weight, as a scale reads it. */
  musclePct?: number | null;
  /** Visceral fat level, as a scale reads it. */
  visceralLevel?: number | null;
}

/**
 * How the optional readings move the pick. Drawing constants, not physiology: what a scale would be
 * expected to read for these numbers, and how far a reading either side of that moves the index. Capped
 * at one index point, so weight and body fat always decide the build.
 */
export const NUDGE = { muscleOfLean: 0.44, perMusclePct: 0.2, visceralPerFmi: 1.6, perVisceral: 0.15, max: 1 } as const;

/** FFMI and FMI for the bucket pick. With no readings these are exactly the indexes. */
export function bodyIndexes(n: BodyNumbers, r: BodyReadings = {}): { ffmi: number; fmi: number } {
  const m = clamp(n.heightCm, 120, 230) / 100;
  const kg = clamp(n.weightKg, 30, 300);
  const bf = clamp(n.bodyFatPct, 3, 60);
  const ffmi = (kg * (1 - bf / 100)) / (m * m);
  const fmi = (kg * bf) / 100 / (m * m);
  const cap = (v: number) => clamp(v, -NUDGE.max, NUDGE.max);
  const dLean = r.musclePct != null && Number.isFinite(r.musclePct) ? cap((r.musclePct - (100 - bf) * NUDGE.muscleOfLean) * NUDGE.perMusclePct) : 0;
  const dFat = r.visceralLevel != null && Number.isFinite(r.visceralLevel) ? cap((r.visceralLevel - fmi * NUDGE.visceralPerFmi) * NUDGE.perVisceral) : 0;
  return { ffmi: ffmi + dLean, fmi: fmi + dFat };
}

/** The nearest bucket, the next one on the value's side, and how far towards it (0 to 0.5). */
function pick(v: number, buckets: readonly number[]): { near: number; next: number; t: number } {
  const x = clamp(v, buckets[0]!, buckets[buckets.length - 1]!);
  let i = 0;
  while (i < buckets.length - 2 && x >= buckets[i + 1]!) i++;
  const lo = buckets[i]!;
  const hi = buckets[i + 1]!;
  const t = (x - lo) / (hi - lo);
  return t <= 0.5 ? { near: lo, next: hi, t } : { near: hi, next: lo, t: 1 - t };
}

export const renderFile = (ffmi: number, fmi: number): string => `body-l${String(ffmi).padStart(2, '0')}-f${String(fmi).padStart(2, '0')}.webp`;

/** Below this the second layer could not be seen, so it is not loaded. */
export const MIN_BLEND = 0.05;

export interface RenderPick {
  /** The nearest bucket, drawn solid. */
  base: string;
  /** Its neighbour on the axis furthest from a bucket centre, drawn over it at `opacity` (at most 0.5). */
  blend: { file: string; opacity: number } | null;
}

/** Which render, or which two, stand for these numbers. Off-grid builds clamp to the edge bucket. */
export function renderPick(n: BodyNumbers, r: BodyReadings = {}): RenderPick {
  const ix = bodyIndexes(n, r);
  const l = pick(ix.ffmi, FFMI_BUCKETS);
  const f = pick(ix.fmi, FMI_BUCKETS);
  const onFat = f.t > l.t;
  const opacity = r2(Math.max(l.t, f.t));
  return {
    base: renderFile(l.near, f.near),
    blend: opacity < MIN_BLEND ? null : { file: onFat ? renderFile(l.near, f.next) : renderFile(l.next, f.near), opacity },
  };
}
