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
