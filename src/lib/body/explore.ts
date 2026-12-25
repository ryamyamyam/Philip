/**
 * Story 37 (0.37.4, owner approved 2026-12-25): the ranges the two scroll pickers run over.
 *
 * Body fat 3-45 %, matching what a weigh-in already accepts at the bottom and stopping short of a wall at
 * the top. Weight follows his own height rather than a fixed span, because a fixed 40-150 kg scroll is
 * mostly dead travel for any one person: at 175 cm, BMI 16-40 is 49-122 kg, which is the useful part.
 * Clamped to the overall span so an unusual height still gets a sane scroll.
 */
export const EXPLORE = {
  bfMin: 3,
  bfMax: 45,
  bfStep: 0.5,
  /** BMI span the weight scroll covers for the user's own height. */
  bmiMin: 16,
  bmiMax: 40,
  /** The outer clamp, covering roughly 160-190 cm at those BMIs. */
  kgFloor: 40,
  kgCeil: 150,
  kgStep: 0.5,
} as const;

export interface ExploreRange {
  min: number;
  max: number;
  step: number;
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/** The weight scroll for a height, in kg. Falls back to the outer clamp when the height is unknown. */
export function weightRange(heightCm: number | null | undefined): ExploreRange {
  if (!heightCm || heightCm <= 0) return { min: EXPLORE.kgFloor, max: EXPLORE.kgCeil, step: EXPLORE.kgStep };
  const m = heightCm / 100;
  const min = Math.max(EXPLORE.kgFloor, Math.floor(EXPLORE.bmiMin * m * m));
  const max = Math.min(EXPLORE.kgCeil, Math.ceil(EXPLORE.bmiMax * m * m));
  return { min, max: Math.max(max, min + EXPLORE.kgStep), step: EXPLORE.kgStep };
}

export const bodyFatRange = (): ExploreRange => ({ min: EXPLORE.bfMin, max: EXPLORE.bfMax, step: EXPLORE.bfStep });

/** Every value a scroll offers, lowest first. */
export function values(r: ExploreRange): number[] {
  const out: number[] = [];
  for (let v = r.min; v <= r.max + 1e-9; v += r.step) out.push(r1(v));
  return out;
}

/** Snaps a value onto the scroll, so a number typed or restored from a weigh-in lands on a real stop. */
export function snap(v: number, r: ExploreRange): number {
  const i = Math.round((v - r.min) / r.step);
  return r1(Math.min(r.max, Math.max(r.min, r.min + i * r.step)));
}
