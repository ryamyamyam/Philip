/**
 * Story 36 (OBS-8C73DF): the faceless figure, from height, weight and body fat (`lib/body/silhouette.ts`).
 *
 * Story 36.5: one SVG frame, back to front: dotted backdrop and ground shadow, then the figure, then the
 * dashed measurement rings. The figure is a pre-rendered mannequin when its file is checked in
 * (public/body, `renderPick`) and has loaded; until then, or when it is missing or fails, it is the 0.36.4
 * schematic. SVG attributes only, so nothing is added to the stylesheet budget. Lazy.
 *
 * 0.42.5 fix (D-067, owner 2027-01-02): the clay is tone-mapped to a light skin, and `Definition` draws abs, muscle
 * lines and fat folds over the render from the body fat % itself (`lib/body/definition.ts`), so two body
 * fat levels that pick the same render still read apart.
 */
import { useCallback, useEffect, useId, useState } from 'react';
import { StatPanel } from '../../components/StatPanel';
import { useProfile, useWeightEntries } from '../../hooks/useData';
import type { WeightEntry } from '../../db/types';
import { useGoalState } from '../../hooks/useGoal';
import { fmtNum } from '../../lib/format';
import { t36 } from '../../i18n/s36';
import { renderPick, silhouetteOf, type BodyNumbers, type BodyReadings } from '../../lib/body/silhouette';
import { RENDER_RINGS, type RingSet, type RingShape } from '../../lib/body/renderRings';
import { blendLimbs, blendSide, DEF_DRAW, definitionOf, definitionShapes, sideShapes } from '../../lib/body/definition';
import { RENDER_LIMBS, RENDER_SIDE, type Edges, type LimbSet } from '../../lib/body/renderLimbs';
import { bodyFatRange, snap, values, weightRange, type ExploreRange } from '../../lib/body/explore';
import { bodyIndexes, FFMI_BUCKETS, FMI_BUCKETS } from '../../lib/body/silhouette';
import { fmtIn } from '../workout/units';
import type { PlateUnit } from '../../lib/training/plates';
import { useUI } from '../../ui';
import { useToast } from '../../components/Toast';

const INK = 'var(--color-ink)';

/**
 * The frame every render must match: 215 x 215 units (645 px square at 3x), transparent background, the
 * mannequin's middle at x 50, feet at y 204, crown at y 8. `scripts/body-renders.py` renders to it.
 */
const FRAME = 215;
/**
 * Story 37 (owner, 2026-12-25): the renders put the body's middle at x 50 and leave the rest of the frame
 * for the ring callouts (leaders at x 104-112, labels at x 116). With the rings off that space is empty and
 * the body reads as stuck to the left. So once a render has loaded and the rings are off, the SVG window
 * narrows to the 100 units around x 50 — dead centre, and about twice the size. The schematic fallback keeps
 * the full frame, because it draws the side view beside the front.
 */
const NARROW = 100;
type Ring = keyof RingSet;
const RINGS: readonly Ring[] = ['chest', 'waist', 'hips'];

/** Where the rings go on the schematic. The renders carry their own, measured on each body. */
function schematicRings(n: BodyNumbers): RingSet {
  const s = silhouetteOf(n);
  return { chest: [50, 62, s.chest / 2, 4], waist: [50, 94, s.waist / 2, 4], hips: [50, 110, s.hip / 2, 4] };
}

/** The rings for the render on screen: the nearest bucket's, moved towards the neighbour's by the blend. */
function blendRings(a: RingSet, b: RingSet | undefined, t: number): RingSet {
  const mix = (k: Ring) => a[k].map((v, i) => v + ((b?.[k][i] ?? v) - v) * t) as unknown as RingShape;
  return { chest: mix('chest'), waist: mix('waist'), hips: mix('hips') };
}

/** The 0.36.4 schematic: the front, and the side beside it unless the callouts need that room. */
function Schematic({ n, tone, side: withSide }: { n: BodyNumbers; tone: string; side: boolean }) {
  const s = silhouetteOf(n);
  const c = 50;
  const h = (w: number) => w / 2;
  const sh = h(s.shoulder);
  const ch = h(s.chest);
  const wa = h(s.waist);
  const hp = h(s.hip);
  const cd = h(s.chestDepth);
  const wd = h(s.waistDepth);
  const aw = s.arm;
  const th = s.thigh;
  const torso = `M ${c - sh} 46 C ${c - ch - 1} 58, ${c - wa - 1} 78, ${c - wa} 96 C ${c - wa} 104, ${c - hp} 106, ${c - hp} 114 L ${c + hp} 114 C ${c + hp} 106, ${c + wa} 104, ${c + wa} 96 C ${c + wa + 1} 78, ${c + ch + 1} 58, ${c + sh} 46 Z`;
  const arm = (sign: 1 | -1) => {
    const x = c + sign * (sh - 1);
    return `M ${x - sign * aw * 0.15} 47 C ${x + sign * aw * 0.85} 54, ${x + sign * aw * 0.8} 86, ${x + sign * aw * 0.55} 124 L ${x - sign * aw * 0.25} 126 C ${x - sign * aw * 0.1} 88, ${x - sign * aw * 0.35} 58, ${x - sign * aw * 0.55} 47 Z`;
  };
  const leg = (sign: 1 | -1) => {
    const x = c + sign * (hp - th * 0.52);
    return `M ${x - sign * th * 0.5} 112 C ${x - sign * th * 0.55} 150, ${x - sign * th * 0.34} 180, ${x - sign * th * 0.3} 204 L ${x + sign * th * 0.32} 204 C ${x + sign * th * 0.36} 180, ${x + sign * th * 0.5} 150, ${x + sign * th * 0.5} 112 Z`;
  };
  // Side: chest forward, the middle set by the fat index, glutes back.
  const side = `M ${c - cd * 0.75} 48 C ${c - cd * 1.1} 62, ${c - wd} 80, ${c - wd * 0.95} 96 C ${c - wd * 0.9} 106, ${c - wd * 0.75} 108, ${c - wd * 0.7} 114 L ${c + wd * 0.95} 114 C ${c + wd * 1.15} 104, ${c + wd * 0.95} 86, ${c + cd * 0.8} 62 C ${c + cd * 0.6} 54, ${c + cd * 0.3} 48, ${c - cd * 0.75} 48 Z`;
  const sideArm = `M ${c - aw * 0.2} 48 C ${c + aw * 0.45} 70, ${c + aw * 0.5} 100, ${c + aw * 0.35} 126 L ${c - aw * 0.45} 126 C ${c - aw * 0.3} 100, ${c - aw * 0.45} 70, ${c - aw * 0.6} 48 Z`;
  const sideLeg = `M ${c - th * 0.45} 112 C ${c - th * 0.5} 150, ${c - th * 0.3} 180, ${c - th * 0.26} 204 L ${c + th * 0.36} 204 C ${c + th * 0.4} 180, ${c + th * 0.5} 150, ${c + th * 0.48} 112 Z`;
  return (
    <g stroke={INK} strokeWidth={2} strokeLinejoin="round" fill={tone} data-testid="body-schematic">
      <path d={leg(-1)} />
      <path d={leg(1)} />
      <path d={arm(-1)} />
      <path d={arm(1)} />
      <path d={`M ${c - 5.5} 30 L ${c - 5.5} 47 L ${c + 5.5} 47 L ${c + 5.5} 30 Z`} />
      <path d={torso} />
      <ellipse cx={c} cy={19} rx={9.5} ry={11.5} />
      {withSide && (
        <g transform="translate(108 0)">
          <path d={sideLeg} />
          <path d={sideArm} />
          <path d={`M ${c - 5} 30 L ${c - 5} 47 L ${c + 6} 47 L ${c + 6} 30 Z`} />
          <path d={side} />
          <ellipse cx={c + 1} cy={19} rx={10} ry={11.5} />
        </g>
      )}
    </g>
  );
}

/** Filter ids for one figure, so two figures on screen never share one. */
interface Fx {
  skin: string;
  soft: string;
  glow: string;
  /** Turns a render into a white silhouette, and the mask made from it, so no line or light spills off the body. */
  white: string;
  mask: string;
}

/**
 * D-067: the lines and lights over a loaded render, each group as strong as the body fat % says. Drawn
 * only over a render: the schematic has no anatomy to sit on.
 */
function Definition({ n, r, shape, limbs, profile, fx }: { n: BodyNumbers; r: BodyReadings; shape: RingSet; limbs: LimbSet | undefined; profile: Edges | null; fx: Fx }) {
  const ix = bodyIndexes(n, r);
  const op = definitionOf(n.bodyFatPct, ix.ffmi);
  const { strokes, lights, navel } = profile ? sideShapes(profile) : definitionShapes(shape, ix.fmi, limbs);
  const o = (v: number) => Math.round(v * 100) / 100;
  return (
    <g data-testid="body-definition" pointerEvents="none" mask={`url(#${fx.mask})`}>
      <g filter={`url(#${fx.glow})`} fill="#fff">
        {lights.map((l, i) => (op[l.group] * l.w > 0.01 ? <ellipse key={i} cx={l.cx} cy={l.cy} rx={l.rx} ry={l.ry} opacity={o(op[l.group] * l.w * DEF_DRAW.lightMax)} /> : null))}
      </g>
      <g filter={`url(#${fx.soft})`} fill="none" stroke={DEF_DRAW.shade} strokeLinecap="round">
        {strokes.map((k, i) => (op[k.group] * k.w > 0.01 ? <path key={i} d={k.d} stroke={k.group === 'veins' ? DEF_DRAW.vein : undefined} strokeWidth={DEF_DRAW.width * k.width} opacity={o(op[k.group] * k.w * DEF_DRAW.shadeMax)} /> : null))}
        {navel && <ellipse cx={navel[0]} cy={navel[1]} rx={0.8} ry={o(0.5 + op.belly * 0.5)} fill={DEF_DRAW.shade} stroke="none" opacity={o(op.navel * 0.8)} />}
      </g>
    </g>
  );
}

type Loaded = Record<string, 'ok' | 'failed'>;

/**
 * The mannequin: the nearest render solid, its neighbour faded over it. Files not checked in are never
 * requested. The schematic stays until the nearest one has loaded; a missing neighbour only drops the blend.
 */
function Mannequin({ n, r, tone, rings, side, cm, fx, onReady }: { n: BodyNumbers; r: BodyReadings; tone: string; rings: boolean; side: boolean; cm: Cm; fx: Fx; onReady?: (v: boolean) => void }) {
  const [loaded, setLoaded] = useState<Loaded>({});
  const front = renderPick(n, r);
  // D-067: the side view uses the profile render of the same build (body-side-...).
  const view = (f: string) => (side ? f.replace(/^body-/, 'body-side-') : f);
  const base = view(front.base);
  const blend = front.blend ? { ...front.blend, file: view(front.blend.file) } : null;
  const has = (f: string) => __BODY_RENDERS__.includes(f) && loaded[f] !== 'failed';
  const ready = has(base) && loaded[base] === 'ok';
  const blended = ready && blend && loaded[blend.file] === 'ok' ? blend : null;
  // Tell the frame when a render is up, so it can centre on the body (never during render).
  useEffect(() => {
    onReady?.(ready);
  }, [ready, onReady]);
  const key = (f: string) => f.replace(/^body-(side-)?/, '').slice(0, 7);
  const own = RENDER_RINGS[key(base)];
  const shape = ready && own ? blendRings(own, blended ? RENDER_RINGS[key(blended.file)] : undefined, blended?.opacity ?? 0) : schematicRings(n);
  const ownLimbs = RENDER_LIMBS[key(base)];
  const limbs = ownLimbs ? blendLimbs(ownLimbs, blended ? RENDER_LIMBS[key(blended.file)] : undefined, blended?.opacity ?? 0) : undefined;
  const ownSide = RENDER_SIDE[key(base)];
  const profile = side && ownSide ? blendSide(ownSide, blended ? RENDER_SIDE[key(blended.file)] : undefined, blended?.opacity ?? 0) : null;
  const layer = (file: string, opacity: number) => (
    <image
      key={file}
      href={`${import.meta.env.BASE_URL}body/${file}`}
      width={FRAME}
      height={FRAME}
      opacity={ready && loaded[file] === 'ok' ? opacity : 0}
      filter={`url(#${fx.skin})`}
      onLoad={() => setLoaded((cur) => ({ ...cur, [file]: 'ok' }))}
      onError={() => setLoaded((cur) => ({ ...cur, [file]: 'failed' }))}
    />
  );
  return (
    <>
      {!ready && <Schematic n={n} tone={tone} side={!rings} />}
      {has(base) && layer(base, 1)}
      {has(base) && blend && has(blend.file) && layer(blend.file, blend.opacity)}
      {ready && (
        <>
          <defs>
            <mask id={fx.mask} maskUnits="userSpaceOnUse" x={0} y={0} width={FRAME} height={FRAME}>
              <image href={`${import.meta.env.BASE_URL}body/${base}`} width={FRAME} height={FRAME} filter={`url(#${fx.white})`} />
            </mask>
          </defs>
          <Definition n={n} r={r} shape={shape} limbs={limbs} profile={profile} fx={fx} />
        </>
      )}
      {rings && !side && <Rings shape={shape} cm={cm} />}
    </>
  );
}

type Cm = Partial<Record<Ring, number>>;
const RING_LABEL: Record<Ring, () => string> = { chest: () => t36('fig.chest'), waist: () => t36('fig.waist'), hips: () => t36('fig.hips') };
/** Callout baselines, spread out so two-line labels never meet. */
const CALLOUT_Y: Record<Ring, number> = { chest: 48, waist: 96, hips: 144 };

/** Dashed rings and their callouts. A callout shows a number only when he measured one. */
function Rings({ shape, cm }: { shape: RingSet; cm: Cm }) {
  return (
    <g data-testid="body-rings">
      {RINGS.map((k) => {
        const [cx, cy, half, ry] = shape[k];
        const rx = half + 2;
        const y = CALLOUT_Y[k];
        const v = cm[k];
        return (
          <g key={k}>
            <ellipse cx={cx} cy={cy} rx={rx} ry={ry + 1} fill="none" stroke={INK} strokeWidth={1.8} strokeDasharray="4 3" />
            <path d={`M ${cx + rx} ${cy} L 104 ${y - 6} L 112 ${y - 6}`} fill="none" stroke={INK} strokeWidth={1.2} />
            <circle cx={cx + rx} cy={cy} r={2.4} fill={INK} />
            <text x={116} y={y} fontSize={20} fill="var(--color-text)" fontFamily="var(--font-display)">
              {RING_LABEL[k]()}
              {v != null && (
                <tspan x={116} dy={20}>
                  {t36('fig.cm', { n: fmtNum(v, 1) })}
                </tspan>
              )}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function Figure({ n, r, label, tone, rings, side = false, cm = {} }: { n: BodyNumbers; r: BodyReadings; label: string; tone: string; rings: boolean; side?: boolean; cm?: Cm }) {
  const id = useId();
  const [ready, setReady] = useState(false);
  const onReady = useCallback((v: boolean) => setReady(v), []);
  // Centred on the body once a render is up and the callouts are not needed.
  const w = ready && (!rings || side) ? NARROW : FRAME;
  const fx: Fx = { skin: `${id}s`, soft: `${id}l`, glow: `${id}h`, white: `${id}w`, mask: `${id}m` };
  return (
    <figure style={{ margin: 0, flex: '1 1 0', minWidth: 0 }}>
      <svg viewBox={`0 0 ${w} ${FRAME}`} style={{ display: 'block', width: '100%' }} role="img" aria-label={label}>
        <defs>
          <pattern id={`${id}d`} width={12} height={12} patternUnits="userSpaceOnUse">
            <circle cx={6} cy={6} r={1} fill="var(--color-border-strong)" />
          </pattern>
          <filter id={fx.skin} colorInterpolationFilters="sRGB">
            <feComponentTransfer>
              <feFuncR type="table" tableValues={DEF_DRAW.skin.r} />
              <feFuncG type="table" tableValues={DEF_DRAW.skin.g} />
              <feFuncB type="table" tableValues={DEF_DRAW.skin.b} />
            </feComponentTransfer>
          </filter>
          <filter id={fx.white} colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0" />
          </filter>
          <filter id={fx.soft} x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation={DEF_DRAW.blur} />
          </filter>
          <filter id={fx.glow} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation={DEF_DRAW.lightBlur} />
          </filter>
          <radialGradient id={`${id}g`}>
            <stop offset="0" stopColor={INK} stopOpacity={0.35} />
            <stop offset="1" stopColor={INK} stopOpacity={0} />
          </radialGradient>
        </defs>
        <rect width={w} height={FRAME} fill="var(--color-surface-2)" />
        <rect width={w} height={FRAME} fill={`url(#${id}d)`} />
        <ellipse cx={50} cy={205} rx={36} ry={6} fill={`url(#${id}g)`} />
        <Mannequin n={n} r={r} tone={tone} rings={rings && !side} side={side} cm={cm} fx={fx} onReady={onReady} />
      </svg>
      <figcaption className="small num" style={{ textAlign: 'center' }}>
        {label}
      </figcaption>
    </figure>
  );
}

/** The newest weigh-in value of one kind, or null. */
const newest = (entries: readonly WeightEntry[], k: 'chestCm' | 'waistCm') => [...entries].reverse().find((e) => e[k] != null)?.[k] ?? null;

/**
 * Story 37 (0.37.4, owner approved 2026-12-25): two scroll pickers over weight and body fat, feeding the
 * same `renderPick` the panel already uses, so the mannequin changes as he scrolls. The scrolls are CSS
 * scroll-snap on inline styles only — nothing is added to the stylesheet, which has 100-odd bytes spare.
 * Read-only until he taps "Use these as my goal", which hands the numbers to Update goals.
 */
function Explorer({ heightCm, startKg, startBf, readings, unit, onUse }: { heightCm: number; startKg: number; startBf: number; readings: BodyReadings; unit: PlateUnit; onUse: (kg: number, bf: number) => void }) {
  const wRange = weightRange(heightCm);
  const bRange = bodyFatRange();
  const [kg, setKg] = useState(() => snap(startKg, wRange));
  const [bf, setBf] = useState(() => snap(startBf, bRange));
  // Story 38: where he actually is, marked on both scrolls -- but only when his own numbers fall inside
  // the scroll. `snap` clamps, and a mark sitting on the end of the travel would point at a number that
  // is not his.
  const inRange = (v: number, r: ExploreRange) => v >= r.min - 1e-9 && v <= r.max + 1e-9;
  const atKg = inRange(startKg, wRange) ? snap(startKg, wRange) : null;
  const atBf = inRange(startBf, bRange) ? snap(startBf, bRange) : null;
  const here = atKg !== null && atBf !== null && kg === atKg && bf === atBf;
  const n: BodyNumbers = { heightCm, weightKg: kg, bodyFatPct: bf };
  const ix = bodyIndexes(n, readings);
  const span = (b: readonly number[]): [number, number] => [b[0] ?? 0, b[b.length - 1] ?? 0];
  const [lMin, lMax] = span(FFMI_BUCKETS);
  const [fMin, fMax] = span(FMI_BUCKETS);
  const clamped = ix.ffmi < lMin || ix.ffmi > lMax || ix.fmi < fMin || ix.fmi > fMax;
  const lean = Math.round(kg * (1 - bf / 100) * 10) / 10;
  return (
    <div className="stack-sm">
      <p className="small muted" data-testid="explore-guide">
        {t36('ex.guide')}
      </p>
      <Figure
        n={n}
        r={readings}
        rings={false}
        label={t36(here ? 'ex.atNow' : 'ex.trying', { kg: fmtNum(kg, 1), bf: fmtNum(bf, 1) })}
        tone="var(--color-surface)"
      />
      <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
        <Scroll label={t36('ex.weight')} value={kg} range={wRange} onChange={setKg} format={(v) => fmtIn(v, unit)} markAt={atKg} testid="explore-weight" />
        <Scroll label={t36('ex.bf')} value={bf} range={bRange} onChange={setBf} format={(v) => `${fmtNum(v, 1)} %`} markAt={atBf} testid="explore-bf" />
      </div>
      <p className="small num">{t36('ex.lean', { kg: fmtIn(lean, unit), fat: fmtIn(Math.round((kg - lean) * 10) / 10, unit) })}</p>
      {!here && atKg !== null && atBf !== null && (
        <p className="small num muted" data-testid="explore-yours">
          {t36('ex.yours', { kg: fmtIn(atKg, unit), bf: fmtNum(atBf, 1) })}
        </p>
      )}
      {clamped && <p className="small muted">{t36('ex.clamped')}</p>}
      <button type="button" className="btn btn-sm" data-testid="explore-use" onClick={() => onUse(kg, bf)}>
        {t36('ex.use')}
      </button>
      <p className="small muted">{t36('ex.how')}</p>
    </div>
  );
}

/** A snap scroll of numbers. Inline styles only: the stylesheet is at its budget. */
function Scroll({ label, value, range, onChange, format, markAt, testid }: { label: string; value: number; range: ExploreRange; onChange: (v: number) => void; format: (v: number) => string; markAt?: number | null; testid: string }) {
  const id = useId();
  const all = values(range);
  return (
    <div style={{ flex: '1 1 0', minWidth: 0 }}>
      <p className="small muted" id={id}>
        {label}
      </p>
      <select
        className="num"
        aria-labelledby={id}
        data-testid={testid}
        value={String(value)}
        onChange={(e) => onChange(Number(e.target.value))}
        size={5}
        style={{ width: '100%', minHeight: 44, scrollSnapType: 'y mandatory', fontFamily: 'var(--font-display)' }}
      >
        {all.map((v) => (
          <option key={v} value={String(v)} style={{ scrollSnapAlign: 'center', minHeight: 44 }}>
            {v === markAt ? `${format(v)}${t36('ex.mark')}` : format(v)}
          </option>
        ))}
      </select>
    </div>
  );
}

export default function BodyFigure() {
  const profile = useProfile();
  const goalState = useGoalState();
  const entries = useWeightEntries();
  const [rings, setRings] = useState(false);
  // D-067: 0 is where he is now, 100 is the goal; in between, the Now figure morphs along the way.
  const [toward, setToward] = useState(0);
  const [side, setSide] = useState(false);
  const [exploring, setExploring] = useState(false);
  const { openSheet } = useUI();
  const toast = useToast();
  const g = goalState?.cycle?.goal ?? null;
  if (!profile?.heightCm || !profile.weightKg || !entries) return null;
  if (profile.bodyFatPct == null) {
    return (
      <StatPanel title={t36('fig.title')}>
        <p className="small muted">{t36('fig.need')}</p>
      </StatPanel>
    );
  }
  const unit: PlateUnit = profile.unitPrefs.weight === 'lb' ? 'lb' : 'kg';
  const now: BodyNumbers = { heightCm: profile.heightCm, weightKg: profile.weightKg, bodyFatPct: profile.bodyFatPct };
  const goal: BodyNumbers | null =
    g && g.bfLinePct != null ? { heightCm: profile.heightCm, weightKg: g.endWeightKg, bodyFatPct: g.bfLinePct } : null;
  // The scale's readings belong to the weigh-in the current numbers come from; an older one says nothing about today.
  const last = entries.at(-1);
  const readings: BodyReadings = { musclePct: last?.musclePct, visceralLevel: last?.visceralLevel };
  const chest = newest(entries, 'chestCm');
  const waist = newest(entries, 'waistCm');
  const k = goal ? toward / 100 : 0;
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const shown: BodyNumbers = goal && k > 0 ? { heightCm: now.heightCm, weightKg: r1(now.weightKg + (goal.weightKg - now.weightKg) * k), bodyFatPct: r1(now.bodyFatPct + (goal.bodyFatPct - now.bodyFatPct) * k) } : now;
  const shownKey = k === 0 ? 'fig.now' : k === 1 ? 'fig.atGoal' : 'fig.between';
  return (
    <StatPanel title={t36('fig.title')}>
      <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'flex-end' }}>
        <Figure
          n={shown}
          r={k === 0 ? readings : {}}
          rings={rings}
          side={side}
          cm={k === 0 ? { ...(chest != null ? { chest } : {}), ...(waist != null ? { waist } : {}) } : {}}
          label={t36(shownKey, { kg: fmtNum(shown.weightKg, 1), bf: fmtNum(shown.bodyFatPct, 1) })}
          tone="var(--color-surface)"
        />
        {goal && (
          <Figure n={goal} r={{}} rings={rings} side={side} label={t36('fig.goal', { kg: fmtNum(goal.weightKg, 1), bf: fmtNum(goal.bodyFatPct, 1) })} tone="var(--color-display-2, var(--color-surface))" />
        )}
      </div>
      {goal && (
        <label className="stack-sm" style={{ display: 'block' }}>
          <span className="small muted">{t36('fig.slide')}</span>
          <input type="range" min={0} max={100} step={1} value={toward} onChange={(e) => setToward(Number(e.target.value))} data-testid="fig-slide" style={{ display: 'block', width: '100%', minHeight: 44 }} />
        </label>
      )}
      <label className="review-item">
        <input type="checkbox" checked={side} data-testid="fig-side" onChange={(e) => setSide(e.target.checked)} />
        <span>{t36('fig.side')}</span>
      </label>
      {!side && (
        <label className="review-item">
          <input type="checkbox" checked={rings} onChange={(e) => setRings(e.target.checked)} />
          <span>{t36('fig.rings')}</span>
        </label>
      )}
      <button type="button" className="btn btn-sm" data-testid="explore-open" onClick={() => setExploring((v) => !v)}>
        {t36(exploring ? 'ex.close' : 'ex.open')}
      </button>
      {exploring && (
        <>
          <h3 className="small">{t36('ex.title')}</h3>
          <Explorer
            heightCm={profile.heightCm}
            startKg={now.weightKg}
            startBf={now.bodyFatPct}
            readings={readings}
            unit={unit}
            onUse={(kg, bf) => {
              setExploring(false);
              toast(t36('ex.used', { kg: fmtIn(kg, unit), bf: fmtNum(bf, 1) }));
              openSheet({ kind: 'goal', manual: true });
            }}
          />
        </>
      )}
      <p className="small muted">{t36('fig.how')}</p>
    </StatPanel>
  );
}
