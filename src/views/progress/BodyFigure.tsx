/**
 * Story 36 (OBS-8C73DF): the faceless figure, front and side, drawn from height, weight and body fat
 * (`lib/body/silhouette.ts`). No face, no features - a mannequin of the numbers. Drawn entirely with
 * SVG attributes so it adds nothing to the stylesheet budget. Lazy.
 */
import { StatPanel } from '../../components/StatPanel';
import { useProfile } from '../../hooks/useData';
import { useGoalState } from '../../hooks/useGoal';
import { fmtNum } from '../../lib/format';
import { t36 } from '../../i18n/s36';
import { silhouetteOf, type BodyNumbers } from '../../lib/body/silhouette';

const INK = 'var(--color-ink)';

/**
 * One figure: front and side. Every part is a filled path with an ink outline, so nothing reads as a
 * black slab, and the square shoulders sit with the handheld look (D-022). Drawn with SVG attributes
 * only - no stylesheet bytes.
 */
function Figure({ n, label, tone }: { n: BodyNumbers; label: string; tone: string }) {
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
    <figure style={{ margin: 0, flex: '1 1 0', minWidth: 0 }}>
      <svg viewBox="0 0 215 215" width="100%" height="auto" role="img" aria-label={label}>
        <g stroke={INK} strokeWidth={2} strokeLinejoin="round" fill={tone}>
          <g>
            <path d={leg(-1)} />
            <path d={leg(1)} />
            <path d={arm(-1)} />
            <path d={arm(1)} />
            <path d={`M ${c - 5.5} 30 L ${c - 5.5} 47 L ${c + 5.5} 47 L ${c + 5.5} 30 Z`} />
            <path d={torso} />
            <ellipse cx={c} cy={19} rx={9.5} ry={11.5} />
          </g>
          <g transform="translate(108 0)">
            <path d={sideLeg} />
            <path d={sideArm} />
            <path d={`M ${c - 5} 30 L ${c - 5} 47 L ${c + 6} 47 L ${c + 6} 30 Z`} />
            <path d={side} />
            <ellipse cx={c + 1} cy={19} rx={10} ry={11.5} />
          </g>
        </g>
      </svg>
      <figcaption className="small num" style={{ textAlign: 'center' }}>
        {label}
      </figcaption>
    </figure>
  );
}

export default function BodyFigure() {
  const profile = useProfile();
  const goalState = useGoalState();
  const g = goalState?.cycle?.goal ?? null;
  if (!profile?.heightCm || !profile.weightKg) return null;
  if (profile.bodyFatPct == null) {
    return (
      <StatPanel title={t36('fig.title')}>
        <p className="small muted">{t36('fig.need')}</p>
      </StatPanel>
    );
  }
  const now: BodyNumbers = { heightCm: profile.heightCm, weightKg: profile.weightKg, bodyFatPct: profile.bodyFatPct };
  const goal: BodyNumbers | null =
    g && g.bfLinePct != null ? { heightCm: profile.heightCm, weightKg: g.endWeightKg, bodyFatPct: g.bfLinePct } : null;
  return (
    <StatPanel title={t36('fig.title')}>
      <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'flex-end' }}>
        <Figure n={now} label={t36('fig.now', { kg: fmtNum(now.weightKg, 1), bf: fmtNum(now.bodyFatPct, 1) })} tone="var(--color-surface)" />
        {goal && (
          <Figure n={goal} label={t36('fig.goal', { kg: fmtNum(goal.weightKg, 1), bf: fmtNum(goal.bodyFatPct, 1) })} tone="var(--color-display-2, var(--color-surface))" />
        )}
      </div>
      <p className="small muted">{t36('fig.how')}</p>
    </StatPanel>
  );
}
