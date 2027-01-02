/**
 * 0.42.5 fix (D-067, owner 2027-01-02): muscle definition and fat softness drawn over the clay renders, so body fat
 * reads at a glance. The 16 renders sit on a 4 x 4 grid, so 12 % and 16 % at the same lean mass often pick
 * the same one. This layer follows body fat continuously instead: abs, the lines beside and between them,
 * the pec line, serratus and V-lines fade in as he gets leaner, and a belly fold, love-handle crease and
 * chest fold come in as he gets fatter.
 *
 * Drawing choices, not physiology: roughly where these lines show on a man, as the usual body-fat charts
 * put them. No file here reads or stores anything about him.
 *
 * Geometry: every render uses the same camera (orthographic, body turned 30 degrees, 8 degrees down), and
 * its rings give the torso's projected middle and half-width at the chest, waist and hips. The torso is
 * read as an ellipse at each height; a point on its front, at lateral fraction `s` (-1 = his right side,
 * the one nearer the camera, 0 = the midline), lands at
 *   x = cx + a s cos30 + b sqrt(1 - s^2) sin30
 * where `a` is the half-width and `b` the half-depth. The half-depth is a ratio of the half-width that grows
 * with fat; it was checked against the navel on `l17-f09`, the one render where it shows (x 57.6, y 86.7).
 */
import type { RingSet, RingShape } from './renderRings';

export type DefGroup = 'pec' | 'cleft' | 'alba' | 'upper' | 'lower' | 'sides' | 'vline' | 'serratus' | 'navel' | 'belly' | 'handle';

/** 0 to 1, smooth: 1 at or below `full`, 0 at or above `none`. */
function fade(bf: number, full: number, none: number): number {
  const t = Math.min(1, Math.max(0, (bf - full) / (none - full)));
  return 1 - t * t * (3 - 2 * t);
}

/** 0 to 1, smooth: 0 at or below `from`, 1 at or above `to`. */
const rise = (bf: number, from: number, to: number) => 1 - fade(bf, from, to);

/** How strongly each group shows, 0 to 1, for a body fat % and a lean-mass index (FFMI). */
export function definitionOf(bodyFatPct: number, ffmi: number): Record<DefGroup, number> {
  const bf = Math.min(60, Math.max(3, bodyFatPct));
  // More muscle, deeper lines; a little less on a light frame.
  const m = Math.min(1.2, Math.max(0.65, 0.65 + (ffmi - 17) * 0.09));
  const r = (v: number) => Math.round(Math.min(1, v) * 100) / 100;
  return {
    pec: r(Math.max(fade(bf, 11, 26) * m, rise(bf, 24, 36) * 0.75)),
    cleft: r(fade(bf, 10, 24) * m),
    alba: r(fade(bf, 8, 21) * m),
    upper: r(fade(bf, 7, 19) * m),
    lower: r(fade(bf, 7, 15) * m),
    sides: r(fade(bf, 7, 17) * m),
    vline: r(fade(bf, 6.5, 14.5) * m),
    serratus: r(fade(bf, 6, 13) * m),
    // The navel shows at any body fat: a shallow mark when lean, deeper as the belly grows.
    navel: r(0.45 + rise(bf, 18, 34) * 0.45),
    belly: r(rise(bf, 20, 36)),
    handle: r(rise(bf, 17, 32)),
  };
}

const COS = Math.cos(Math.PI / 6);
const SIN = 0.5;
const PITCH = Math.sin((8 * Math.PI) / 180);

/** Projected middle and half-width of the torso at a height, between the three rings. */
function torsoAt(rings: RingSet, y: number): { cx: number; half: number } {
  const stops: RingShape[] = [rings.chest, rings.waist, rings.hips];
  const first = stops[0]!;
  const last = stops[stops.length - 1]!;
  if (y <= first[1]) return { cx: first[0], half: first[2] };
  if (y >= last[1]) return { cx: last[0], half: last[2] };
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i]!;
    const b = stops[i + 1]!;
    if (y <= b[1]) {
      const t = (y - a[1]) / (b[1] - a[1]);
      return { cx: a[0] + (b[0] - a[0]) * t, half: a[2] + (b[2] - a[2]) * t };
    }
  }
  return { cx: last[0], half: last[2] };
}

/** Front-to-back over side-to-side at a height: rounder with fat, flatter at the chest. */
function depthRatio(rings: RingSet, y: number, fmi: number): number {
  const f = Math.min(12, Math.max(1, fmi));
  const chest = 0.6 + (f - 2) * 0.012;
  const belly = 0.66 + (f - 2) * 0.02;
  const t = Math.min(1, Math.max(0, (y - rings.chest[1]) / (rings.waist[1] - rings.chest[1])));
  return chest + (belly - chest) * t;
}

/** Where a point on the front of the torso lands in the frame. */
export function frontPoint(rings: RingSet, fmi: number, s: number, y: number): [number, number] {
  const { cx, half } = torsoAt(rings, y);
  const k = depthRatio(rings, y, fmi);
  const a = half / Math.sqrt(COS * COS + SIN * SIN * k * k);
  const b = k * a;
  const c = Math.sqrt(Math.max(0, 1 - s * s));
  const toward = b * c * COS - a * s * SIN;
  return [cx + a * s * COS + b * c * SIN, y + toward * PITCH];
}

const f1 = (v: number) => Math.round(v * 10) / 10;

/** A smooth path through the points (Catmull-Rom as cubic Béziers). */
function smooth(p: readonly [number, number][]): string {
  if (p.length < 2) return '';
  let d = `M ${f1(p[0]![0])} ${f1(p[0]![1])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[Math.max(0, i - 1)]!;
    const p1 = p[i]!;
    const p2 = p[i + 1]!;
    const p3 = p[Math.min(p.length - 1, i + 2)]!;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${f1(c1[0]!)} ${f1(c1[1]!)}, ${f1(c2[0]!)} ${f1(c2[1]!)}, ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return d;
}

type Pt = readonly [s: number, y: number];
const mirror = (pts: readonly Pt[]): Pt[] => pts.map(([s, y]): Pt => [-s, y]);

/** One line: its points, whether it is mirrored to the far side, and how dark and wide it is drawn. */
interface Line {
  pts: readonly Pt[];
  both: boolean;
  /** Relative strength, 0 to 1 (default 1). */
  w?: number;
  /** Stroke width in frame units (default 1). */
  width?: number;
}

/** The lines, in torso coordinates (lateral fraction, height in frame units). */
const LINES: Readonly<Record<Exclude<DefGroup, 'navel'>, readonly Line[]>> = {
  pec: [{ pts: [[-0.72, 55.5], [-0.58, 59.5], [-0.4, 62.4], [-0.21, 62.9], [-0.06, 61.4]], both: true }],
  cleft: [{ pts: [[0, 53], [0, 57], [0, 61]], both: false, w: 0.8 }],
  alba: [{ pts: [[0, 64.2], [0, 72], [0, 79], [0, 84.3]], both: false }, { pts: [[0, 88.2], [0, 92.5], [0, 96]], both: false, w: 0.6 }],
  // Each crossing stops short of the outer edge, so the blocks read as rounded, not as a grid.
  upper: [
    { pts: [[-0.36, 70.9], [-0.22, 69.9], [-0.09, 69.7], [-0.02, 70.2]], both: true, w: 0.85, width: 0.9 },
    { pts: [[-0.38, 77.3], [-0.23, 76.3], [-0.09, 76.1], [-0.02, 76.6]], both: true, w: 0.85, width: 0.9 },
  ],
  lower: [{ pts: [[-0.36, 83.7], [-0.22, 82.8], [-0.09, 82.6], [-0.02, 83.1]], both: true, w: 0.8, width: 0.9 }],
  // The outer edge of the abs, curving in to the pubic bone.
  sides: [{ pts: [[-0.34, 64.6], [-0.41, 70], [-0.43, 76], [-0.4, 83], [-0.33, 90], [-0.22, 96], [-0.11, 99.5]], both: true, w: 0.85 }],
  vline: [
    { pts: [[-0.6, 88], [-0.48, 92.5], [-0.34, 97], [-0.21, 101]], both: true },
    // The near flank's oblique edge, running down into the V.
    { pts: [[-0.74, 74], [-0.7, 80], [-0.65, 85], [-0.6, 88]], both: false, w: 0.55, width: 1.3 },
  ],
  // The near flank only: the far one is turned away.
  serratus: [
    { pts: [[-0.78, 62.6], [-0.73, 63.5], [-0.69, 64.1]], both: false, w: 0.5, width: 1.2 },
    { pts: [[-0.79, 66.2], [-0.74, 67.1], [-0.7, 67.7]], both: false, w: 0.5, width: 1.2 },
    { pts: [[-0.79, 69.8], [-0.75, 70.6], [-0.71, 71.2]], both: false, w: 0.45, width: 1.2 },
  ],
  // Soft shadows rather than lines: a fold under the belly and a crease above the near hip.
  belly: [{ pts: [[-0.5, 97.2], [-0.28, 100.2], [0, 101.2], [0.28, 100.2], [0.5, 97.2]], both: false, w: 0.7, width: 2.2 }],
  handle: [{ pts: [[-0.92, 90.4], [-0.83, 92.6], [-0.73, 94]], both: false, w: 0.7, width: 2 }],
};

/** The soft light on each ab and pec, so they read as shapes rather than lines. */
const LIGHTS: readonly { group: DefGroup; s: number; y: number; rx: number; ry: number; w: number }[] = [
  ...[-0.18, 0.18].flatMap((s) => [
    { group: 'upper' as const, s: s * 1.08, y: 67, rx: 0.13, ry: 2.1, w: 0.6 },
    { group: 'upper' as const, s: s * 1.12, y: 73.4, rx: 0.14, ry: 2.2, w: 0.6 },
    { group: 'lower' as const, s: s * 1.1, y: 79.9, rx: 0.14, ry: 2.2, w: 0.6 },
    { group: 'lower' as const, s: s * 0.85, y: 90, rx: 0.1, ry: 3.2, w: 0.35 },
  ]),
  { group: 'pec', s: -0.36, y: 57.8, rx: 0.2, ry: 2.6, w: 0.25 },
  { group: 'pec', s: 0.36, y: 57.8, rx: 0.18, ry: 2.6, w: 0.25 },
  { group: 'belly', s: -0.1, y: 92, rx: 0.4, ry: 5.5, w: 0.35 },
  { group: 'handle', s: -0.86, y: 88.5, rx: 0.08, ry: 2.5, w: 0.3 },
];

export interface DefStroke {
  group: DefGroup;
  d: string;
  w: number;
  width: number;
}
export interface DefLight {
  group: DefGroup;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  w: number;
}

/** Every line and light for one render's rings and fat index. Opacity comes from `definitionOf`. */
export function definitionShapes(rings: RingSet, fmi: number): { strokes: DefStroke[]; lights: DefLight[]; navel: [number, number] } {
  const strokes: DefStroke[] = [];
  const at = (pts: readonly Pt[]) => pts.map(([s, y]) => frontPoint(rings, fmi, s, y));
  for (const [group, lines] of Object.entries(LINES) as [Exclude<DefGroup, 'navel'>, readonly Line[]][]) {
    for (const { pts, both, w = 1, width = 1 } of lines) {
      strokes.push({ group, d: smooth(at(pts)), w, width });
      if (both) strokes.push({ group, d: smooth(at(mirror(pts))), w, width });
    }
  }
  const lights = LIGHTS.map(({ group, s, y, rx, ry, w }) => {
    const [cx, cy] = frontPoint(rings, fmi, s, y);
    const [x0] = frontPoint(rings, fmi, s - rx, y);
    const [x1] = frontPoint(rings, fmi, s + rx, y);
    return { group, cx: f1(cx), cy: f1(cy), rx: f1(Math.abs(x1 - x0) / 2), ry, w };
  });
  const [nx, ny] = frontPoint(rings, fmi, 0, 85.2);
  return { strokes, lights, navel: [f1(nx), f1(ny)] };
}

/**
 * How the layer is drawn, shared by BodyFigure and the preview. The skin is a tone map over the grey clay:
 * each channel's table runs from shadow to highlight (SVG feComponentTransfer, in sRGB), so the renders'
 * own light and shade stay as they are. A light skin tone, as the owner asked (2027-01-02).
 */
export const DEF_DRAW = {
  skin: {
    r: '0.30 0.58 0.85 0.99 1',
    g: '0.17 0.38 0.64 0.86 0.95',
    b: '0.12 0.28 0.52 0.76 0.88',
  },
  /** The shadow colour of a groove: a deep warm brown, so it reads as shade on skin rather than as ink. */
  shade: 'rgb(112, 64, 46)',
  /** Opacity of a groove at full strength, and of a light. */
  shadeMax: 0.42,
  lightMax: 0.55,
  /** Stroke width and blur, in frame units. */
  width: 1.2,
  blur: 0.8,
  lightBlur: 1.3,
} as const;
