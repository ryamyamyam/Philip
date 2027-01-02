/**
 * 0.42.5 fix (D-068, owner 2027-01-02): muscle definition and fat softness drawn over the clay renders, so body fat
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
import { LIMB_Y, SIDE_Y, type Edges, type LimbSet } from './renderLimbs';

export type DefGroup = 'pec' | 'cleft' | 'alba' | 'upper' | 'lower' | 'sides' | 'vline' | 'serratus' | 'navel' | 'belly' | 'handle' | 'shoulder' | 'arm' | 'quad' | 'sartorius' | 'knee' | 'calf' | 'taper' | 'veins';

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
    // Limbs keep their lines to a higher body fat than the abs do.
    shoulder: r(fade(bf, 10, 24) * m),
    arm: r(fade(bf, 9, 21) * m),
    quad: r(fade(bf, 8, 18) * m),
    sartorius: r(fade(bf, 6.5, 13) * m),
    knee: r(fade(bf, 9, 20) * m),
    calf: r(fade(bf, 10, 24) * m),
    // Shade down both flanks, so the waist reads narrower as he leans out.
    taper: r(fade(bf, 8, 17) * m),
    // Faint veins on the forearms, biceps and lower abs: only at the very lean end.
    veins: r(fade(bf, 6.5, 10.5)),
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
type TorsoGroup = Exclude<DefGroup, 'navel' | LimbGroup>;
type LimbGroup = 'arm' | 'quad' | 'sartorius' | 'knee' | 'calf';
/** Groups that may sit on a limb. */
type OnLimb = LimbGroup | 'shoulder' | 'veins';

const LINES: Readonly<Record<TorsoGroup, readonly Line[]>> = {
  // The groove between the front of the shoulder and the chest, running down into the pec line.
  shoulder: [{ pts: [[-0.82, 47.5], [-0.77, 52], [-0.72, 55.5]], both: true, w: 0.7 }],
  pec: [
    { pts: [[-0.72, 55.5], [-0.58, 59.5], [-0.4, 62.4], [-0.21, 62.9], [-0.06, 61.4]], both: true },
    // A broad shadow under the line, so the chest reads as raised, not outlined.
    { pts: [[-0.66, 58.5], [-0.5, 61.9], [-0.3, 64], [-0.12, 63.6]], both: true, w: 0.4, width: 2.6 },
  ],
  taper: [
    { pts: [[-0.95, 63], [-0.97, 71], [-0.97, 79], [-0.93, 88]], both: false, w: 0.55, width: 3.2 },
    { pts: [[0.84, 64], [0.86, 72], [0.86, 80], [0.82, 88]], both: false, w: 0.4, width: 2.6 },
  ],
  veins: [
    { pts: [[-0.29, 91], [-0.36, 95], [-0.33, 98.5], [-0.24, 101]], both: true, w: 1, width: 0.55 },
    { pts: [[-0.2, 94], [-0.24, 97.5]], both: false, w: 0.7, width: 0.5 },
  ],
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

/**
 * Lines and lights on the arms and legs. A limb is read as a round cross-section turned with the body, so
 * a point `alpha` degrees around it from the front (positive = towards the inside, the body's midline)
 * lands at a fraction (1 + sin(phi + 30)) / 2 across the limb's projected width, where phi = alpha on the
 * near limbs and -alpha on the far ones. A point turned away from the camera is left out.
 */
interface LimbLine {
  group: OnLimb;
  pts: readonly Pt[];
  w?: number;
  width?: number;
}
interface LimbLight {
  group: OnLimb;
  alpha: number;
  y: number;
  /** Half-width as a fraction of the limb's width, and half-height in frame units. */
  rx: number;
  ry: number;
  w: number;
}
const LIMB_LINES: Readonly<Record<'arm' | 'leg', readonly LimbLine[]>> = {
  arm: [
    // The lower front edge of the deltoid, down to where it meets the outside of the arm.
    { group: 'shoulder', pts: [[10, 55.5], [-40, 61], [-80, 64]] },
    // Either side of the biceps.
    { group: 'arm', pts: [[-70, 65], [-65, 72], [-55, 80]], w: 0.85 },
    { group: 'arm', pts: [[55, 64], [50, 72], [40, 79]], w: 0.75 },
    // The forearm's outer muscle, from the elbow down.
    { group: 'arm', pts: [[-40, 85], [-10, 92], [10, 99]], w: 0.6, width: 0.9 },
    { group: 'veins', pts: [[15, 66], [8, 73], [18, 80]], w: 1, width: 0.55 },
    { group: 'veins', pts: [[-5, 86], [8, 91], [0, 95], [10, 100]], w: 1, width: 0.55 },
  ],
  leg: [
    // Where the outer quad meets the middle one.
    { group: 'quad', pts: [[-30, 118], [-38, 130], [-30, 142]], w: 0.85 },
    // The teardrop above the inner knee.
    { group: 'quad', pts: [[10, 136], [30, 141], [35, 146.5]], w: 0.9 },
    // The strap muscle from the outer hip to the inner knee: only when very lean.
    { group: 'sartorius', pts: [[-45, 117], [10, 128], [55, 140]], w: 0.5 },
    { group: 'knee', pts: [[-25, 151], [0, 153], [25, 151]], w: 0.5, width: 0.9 },
    // The inner calf, and the edge of the shin muscle.
    { group: 'calf', pts: [[60, 156], [75, 163], [60, 173]], w: 0.85 },
    { group: 'calf', pts: [[-20, 158], [-15, 170], [-10, 182]], w: 0.55, width: 0.9 },
  ],
};
const LIMB_LIGHTS: Readonly<Record<'arm' | 'leg', readonly LimbLight[]>> = {
  arm: [
    { group: 'shoulder', alpha: -20, y: 54.5, rx: 0.2, ry: 3, w: 0.35 },
    { group: 'arm', alpha: 0, y: 72, rx: 0.2, ry: 4, w: 0.55 },
  ],
  leg: [
    { group: 'quad', alpha: -5, y: 127, rx: 0.18, ry: 6, w: 0.45 },
    { group: 'quad', alpha: -60, y: 129, rx: 0.14, ry: 6, w: 0.35 },
    { group: 'quad', alpha: 25, y: 142, rx: 0.12, ry: 3, w: 0.45 },
    { group: 'calf', alpha: 55, y: 163, rx: 0.15, ry: 4, w: 0.4 },
  ],
};

const RAD = Math.PI / 180;

/** The fraction across a limb for a point `alpha` degrees around it, or null when it faces away. */
function limbFraction(alpha: number, far: boolean): number | null {
  const v = (far ? -alpha : alpha) + 30;
  return Math.abs(v) > 85 ? null : (1 + Math.sin(v * RAD)) / 2;
}

/** The limb's left and right edge at a height. */
function limbEdges(edges: Edges, ys: readonly number[], y: number): [number, number] {
  const first = ys[0]!;
  const last = ys[ys.length - 1]!;
  const yy = Math.min(last, Math.max(first, y));
  let i = 0;
  while (i < ys.length - 2 && yy > ys[i + 1]!) i++;
  const k = (yy - ys[i]!) / (ys[i + 1]! - ys[i]!);
  const a = edges[i]!;
  const b = edges[i + 1]!;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}

/**
 * The side view (owner, 2027-01-02): the profile renders face right, so each line is placed by its depth
 * fraction `d` in from the front edge (`front: true`) or the back edge of the silhouette at that height.
 */
interface SideLine {
  group: DefGroup;
  pts: readonly (readonly [d: number, y: number])[];
  front: boolean;
  w?: number;
  width?: number;
}
const SIDE_LINES: readonly SideLine[] = [
  { group: 'pec', pts: [[0.3, 57.5], [0.13, 61.8], [0.02, 63.4]], front: true },
  { group: 'pec', pts: [[0.24, 60.5], [0.1, 63.6], [0.02, 64.8]], front: true, w: 0.4, width: 2.4 },
  { group: 'upper', pts: [[0.11, 70.2], [0.01, 69.8]], front: true, w: 0.8, width: 0.9 },
  { group: 'upper', pts: [[0.11, 76.7], [0.01, 76.3]], front: true, w: 0.8, width: 0.9 },
  { group: 'lower', pts: [[0.1, 83.3], [0.01, 83]], front: true, w: 0.75, width: 0.9 },
  { group: 'vline', pts: [[0.32, 88], [0.2, 93], [0.1, 98]], front: true, w: 0.7 },
  { group: 'veins', pts: [[0.14, 91], [0.1, 95], [0.06, 99]], front: true, w: 0.9, width: 0.55 },
  { group: 'belly', pts: [[0.26, 96.8], [0.12, 99.6], [0.02, 100.6]], front: true, w: 0.7, width: 2.2 },
  { group: 'handle', pts: [[0.05, 91.5], [0.14, 94], [0.22, 95]], front: false, w: 0.7, width: 2 },
  { group: 'shoulder', pts: [[0.42, 59.5], [0.55, 63.5], [0.68, 60]], front: false, w: 0.6 },
  { group: 'quad', pts: [[0.16, 120], [0.19, 132], [0.13, 143]], front: true, w: 0.8 },
  { group: 'knee', pts: [[0.2, 150], [0.08, 152.5]], front: true, w: 0.5, width: 0.9 },
  { group: 'calf', pts: [[0.16, 154], [0.22, 163], [0.14, 172]], front: false, w: 0.85 },
  { group: 'calf', pts: [[0.16, 158], [0.13, 170], [0.12, 181]], front: true, w: 0.55, width: 0.9 },
];
const SIDE_LIGHTS: readonly { group: DefGroup; d: number; y: number; rx: number; ry: number; w: number }[] = [
  { group: 'pec', d: 0.14, y: 57.5, rx: 2.4, ry: 3, w: 0.3 },
  { group: 'upper', d: 0.06, y: 67, rx: 1.2, ry: 2.2, w: 0.5 },
  { group: 'upper', d: 0.06, y: 73.4, rx: 1.2, ry: 2.2, w: 0.5 },
  { group: 'lower', d: 0.06, y: 79.9, rx: 1.2, ry: 2.2, w: 0.5 },
  { group: 'quad', d: 0.2, y: 128, rx: 2.2, ry: 6, w: 0.4 },
  { group: 'calf', d: 0.2, y: 162, rx: 1.8, ry: 4, w: 0.4 },
];

/** Two profiles mixed, the same way the renders are. */
export function blendSide(a: Edges, b: Edges | undefined, t: number): Edges {
  return a.map((e, i) => [e[0] + ((b?.[i]?.[0] ?? e[0]) - e[0]) * t, e[1] + ((b?.[i]?.[1] ?? e[1]) - e[1]) * t] as const);
}

/** Every line and light for one profile render. There is no navel in profile. */
export function sideShapes(side: Edges): { strokes: DefStroke[]; lights: DefLight[]; navel: null } {
  const at = (d: number, y: number, front: boolean): [number, number] => {
    const [back, fore] = limbEdges(side, SIDE_Y, y);
    return [front ? fore - (fore - back) * d : back + (fore - back) * d, y];
  };
  const strokes = SIDE_LINES.map(({ group, pts, front, w = 1, width = 1 }) => ({ group, d: smooth(pts.map(([d, y]) => at(d, y, front))), w, width }));
  const lights = SIDE_LIGHTS.map(({ group, d, y, rx, ry, w }) => {
    const [cx] = at(d, y, true);
    return { group, cx: f1(cx), cy: y, rx, ry, w };
  });
  return { strokes, lights, navel: null };
}

/** Two renders' limbs mixed, the same way their rings are. */
export function blendLimbs(a: LimbSet, b: LimbSet | undefined, t: number): LimbSet {
  const mix = (k: keyof LimbSet): Edges => a[k].map((e, i) => [e[0] + ((b?.[k][i]?.[0] ?? e[0]) - e[0]) * t, e[1] + ((b?.[k][i]?.[1] ?? e[1]) - e[1]) * t] as const);
  return { nearArm: mix('nearArm'), farArm: mix('farArm'), nearLeg: mix('nearLeg'), farLeg: mix('farLeg') };
}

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
export function definitionShapes(rings: RingSet, fmi: number, limbs?: LimbSet): { strokes: DefStroke[]; lights: DefLight[]; navel: [number, number] } {
  const strokes: DefStroke[] = [];
  const at = (pts: readonly Pt[]) => pts.map(([s, y]) => frontPoint(rings, fmi, s, y));
  for (const [group, lines] of Object.entries(LINES) as [TorsoGroup, readonly Line[]][]) {
    for (const { pts, both, w = 1, width = 1 } of lines) {
      strokes.push({ group, d: smooth(at(pts)), w, width });
      if (both) strokes.push({ group, d: smooth(at(mirror(pts))), w, width });
    }
  }
  const limbLights: DefLight[] = [];
  if (limbs) {
    const sets = [
      { edges: limbs.nearArm, ys: LIMB_Y.arm, kind: 'arm' as const, far: false },
      { edges: limbs.farArm, ys: LIMB_Y.arm, kind: 'arm' as const, far: true },
      { edges: limbs.nearLeg, ys: LIMB_Y.leg, kind: 'leg' as const, far: false },
      { edges: limbs.farLeg, ys: LIMB_Y.leg, kind: 'leg' as const, far: true },
    ];
    for (const { edges, ys, kind, far } of sets) {
      for (const { group, pts, w = 1, width = 1 } of LIMB_LINES[kind]) {
        // Only the part of a line that faces the camera; a line mostly turned away is left out.
        const seen = pts.flatMap(([alpha, y]): [number, number][] => {
          const t = limbFraction(alpha, far);
          if (t === null) return [];
          const [lo, hi] = limbEdges(edges, ys, y);
          return [[lo + (hi - lo) * t, y]];
        });
        if (seen.length >= 2) strokes.push({ group, d: smooth(seen), w, width });
      }
      for (const { group, alpha, y, rx, ry, w } of LIMB_LIGHTS[kind]) {
        const t = limbFraction(alpha, far);
        if (t === null) continue;
        const [lo, hi] = limbEdges(edges, ys, y);
        limbLights.push({ group, cx: f1(lo + (hi - lo) * t), cy: y, rx: f1((hi - lo) * rx), ry, w });
      }
    }
  }
  const lights = LIGHTS.map(({ group, s, y, rx, ry, w }) => {
    const [cx, cy] = frontPoint(rings, fmi, s, y);
    const [x0] = frontPoint(rings, fmi, s - rx, y);
    const [x1] = frontPoint(rings, fmi, s + rx, y);
    return { group, cx: f1(cx), cy: f1(cy), rx: f1(Math.abs(x1 - x0) / 2), ry, w };
  });
  const [nx, ny] = frontPoint(rings, fmi, 0, 85.2);
  return { strokes, lights: [...lights, ...limbLights], navel: [f1(nx), f1(ny)] };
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
  /** Veins: a cool blue-grey, thin and faint. */
  vein: 'rgb(82, 102, 128)',
  /** Opacity of a groove at full strength, and of a light. */
  shadeMax: 0.42,
  lightMax: 0.7,
  /** Stroke width and blur, in frame units. */
  width: 1.2,
  blur: 0.8,
  lightBlur: 1.3,
} as const;
