import { StatPanel } from '../components/StatPanel';
import { StatRow } from '../components/StatRow';
import { useCycles, useProfile, useTmHistory, useTrainingProgram, useWorkoutSessions } from '../hooks/useData';
import { t19 } from '../i18n/s19';
import { t21 } from '../i18n/s21';
import type { BreakRange } from '../lib/training/breaks';
import { useWidth } from '../hooks/useWidth';
import { t, type StringKey } from '../i18n';
import { fmtDate } from '../lib/format';
import { LIFTS, type LiftId } from '../lib/training/program';
import { datePosition, enteredPrPoints, weeklyE1rm, type PrPoint, type WeeklyE1rm } from '../lib/training/progress';
import { e1rmPoints } from '../lib/training/e1rmPoints';
import { liftOf } from '../lib/training/sessionLog';
import { fmtIn } from './workout/units';
import { StrengthGoal } from './StrengthGoal';
import { anchoredLine, linesFor, type PlannedLine } from '../lib/strength/e1rm';
import '../i18n/lazyEn';

const LIFT_KEY: Record<LiftId, StringKey> = { squat: 'exercise.squat', bench: 'exercise.bench', rdl: 'exercise.rdl', ohp: 'exercise.ohp' };

/**
 * Progress › Strength (Story 5 §7, T-014): per lift, the red PR line for the 1RM he entered and green
 * points for the best estimated 1RM of each week from his logged main-lift sets (OBS-1F8106, PB-8.1 with
 * RIR since Story 21), the planned line from his latest estimate (Story 21); training max by cycle,
 * sessions done per week, average session time. Inline SVG, no chart library.
 */
export function StrengthPanel() {
  const program = useTrainingProgram();
  const profile = useProfile();
  const sessions = useWorkoutSessions();
  const cycles = useCycles();
  const tmHistory = useTmHistory();
  if (program === undefined || !sessions || !cycles || !tmHistory) return null;
  if (!program) return <p className="subtle">{t('strength.noProgram')}</p>;
  // OBS-07FB96 (Story 19): the top-left kg ⇄ lb switch decides the unit here (display only).
  const unit = profile?.unitPrefs.weight ?? program.weightUnit;
  const breaks = cycles.flatMap((c) => c.breaks ?? []);
  const weekly = weeklyE1rm(e1rmPoints(sessions, liftOf));
  const prs = enteredPrPoints(tmHistory);
  const done = sessions.filter((s) => s.status === 'done' && s.finishedAt);
  const avgMin = done.length ? Math.round(done.reduce((sum, s) => sum + ((s.finishedAt ?? 0) - s.startedAt), 0) / done.length / 60000) : null;
  const current = program.currentCycle;

  // Story 16 (PB-8.2): the planned line per Big-4 lift from the current cycle.
  const cycle = current > 0 ? (cycles.find((c) => c.index === current) ?? null) : null;
  const lines = cycle ? linesFor(cycle) : null;
  return (
    <div className="stack">
      <StrengthGoal />
      {/* Story 19 (OBS-AC2F9A): one legend row for every chart below. */}
      <div className="strength-legend small" aria-hidden="true">
        <span><i className="strength-dot strength-dot-est" /> {t19('chart.legendEst')}</span>
        <span><i className="strength-dash strength-dash-pr" /> {t19('chart.legendPr')}</span>
        {lines && <span><i className="strength-dash" /> {t19('chart.legendPlan')}</span>}
        {breaks.length > 0 && <span><i className="strength-dot strength-dot-away" /> {t19('chart.legendAway')}</span>}
      </div>
      <details className="strength-how">
        <summary className="details-summary">{t('strength.howTitle')}</summary>
        <p className="small">{t('strength.how')}</p>
      </details>
      {LIFTS.map((lift) => (
        <LiftChart key={lift} lift={lift} weekly={weekly.filter((p) => p.lift === lift)} prs={prs.filter((p) => p.lift === lift)} unit={unit} plan={lines?.[lift] ?? null} breaks={breaks} />
      ))}
      <StatPanel title={t('strength.training')}>
        <dl className="pm-rows">
          {current > 0 &&
            ([1, 2, 3, 4] as const).map((w) => {
              const n = sessions.filter((s) => s.cycle === current && s.week === w && s.status === 'done').length;
              return <StatRow key={w} label={t('plan.weekN', { n: w })} value={t('strength.sessions', { n })} />;
            })}
          {avgMin !== null && <StatRow label={t('strength.avgTime')} value={t('summary.timeValue', { n: avgMin })} />}
        </dl>
      </StatPanel>
      {cycles.length > 0 && (
        <StatPanel title={t('strength.tmTitle')}>
          <ul className="plan-ex num">
            {cycles.map((c) => (
              <li key={c.index} className="small">
                <strong>{t('strength.cycleN', { n: c.index, block: c.block })}</strong>{' '}
                {LIFTS.map((l) => `${t(LIFT_KEY[l])} ${c.tms[l] ? fmtIn(c.tms[l], unit) : '–'}`).join(' · ')}
              </li>
            ))}
          </ul>
        </StatPanel>
      )}
    </div>
  );
}

const H = 120;
const PAD = { top: 8, right: 8, bottom: 8, left: 8 };
const DOT = 6;
/** Story 21: the PR label's text height (the pixel font at its smallest size). */
const LABEL = 15;

/** Story 21: room the PR label takes (about "PR 331 lb" in the pixel font). */
const LABEL_W = 84;

/**
 * Story 21: where the PR label sits: next to the PR's dot at the left (the planned line starts at his
 * latest estimate, far right), just above the red line; below it when that would leave the chart or sit
 * on a green point.
 */
export function prLabelY(prY: number, points: readonly { x: number; y: number }[], labelX: number): number {
  const above = prY - 4;
  const below = prY + LABEL;
  const hits = (top: number, bottom: number) => points.some((p) => p.x >= labelX - DOT && p.x <= labelX + LABEL_W && p.y >= top && p.y <= bottom);
  if (above - LABEL < PAD.top || hits(above - LABEL, above + 2)) return Math.min(below, H - PAD.bottom);
  return above;
}

/**
 * Story 19 (OBS-AC2F9A): one lift's chart with its scale (min and max on the left, first and last date
 * underneath), the estimated-1RM line, the entered PR as a red reference line (its dot sits on it), the
 * planned line, and time away shaded. The badge, the line's last point and the caption all read the
 * same latest estimate.
 */
function LiftChart({ lift, weekly, prs, unit, plan: rawPlan, breaks }: { lift: LiftId; weekly: WeeklyE1rm[]; prs: PrPoint[]; unit: 'kg' | 'lb'; plan: PlannedLine | null; breaks: readonly BreakRange[] }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const pr = prs[prs.length - 1];
  const est = weekly[weekly.length - 1];
  // Story 21 (PB-8.2): the planned line picks up where the green line ends (or at the PR before any sets).
  const plan = rawPlan ? anchoredLine(rawPlan, est ?? null, pr ?? null) : null;
  const values = [...weekly.map((p) => p.e1rmKg), ...(pr ? [pr.oneRmKg] : []), ...(plan ? [plan.start, plan.target] : [])];
  const dates = [...weekly.map((p) => p.date), ...(pr ? [pr.date] : []), ...(plan ? [plan.startDate, plan.targetDate] : [])].sort();
  const first = dates[0];
  const lastDate = dates[dates.length - 1];
  // Headroom: at least 5 % of the value, so a small change isn't blown up and a flat line sits mid-chart.
  const hi = values.length ? Math.max(...values) : 0;
  const lo = values.length ? Math.min(...values) : 0;
  const pad = Math.max((hi - lo) * 0.15, hi * 0.05, 2.5);
  const min = Math.max(0, lo - pad);
  const max = hi + pad;
  const span = Math.max(1, max - min);
  const innerW = Math.max(0, width - PAD.left - PAD.right);
  const x = (d: string) => PAD.left + (first && lastDate && first !== lastDate ? datePosition(d, first, lastDate) : 0.5) * innerW;
  const y = (v: number) => PAD.top + (1 - (v - min) / span) * (H - PAD.top - PAD.bottom);
  const name = t(LIFT_KEY[lift]);
  const away = first && lastDate ? breaks.filter((b) => b.end >= first && b.start <= lastDate) : [];
  const caption = [
    pr ? t19('chart.prLine', { lift: name, pr: fmtIn(pr.oneRmKg, unit), date: fmtDate(pr.date, 'short') }) : t('strength.noPr', { lift: name }),
    est ? t19(weekly.length > 1 ? 'chart.estLine' : 'chart.estLineOne', { est: fmtIn(est.e1rmKg, unit), date: fmtDate(est.date, 'short'), weeks: weekly.length }) : t('strength.noEst'),
    weekly.length === 1 ? t19('chart.oneWeek') : '',
  ]
    .filter(Boolean)
    .join(' ');
  const label = est || pr ? caption : t('strength.noData', { lift: name });
  return (
    <StatPanel title={name} aside={est ? <span className="pm-pill num" aria-label={t19('chart.estAria', { w: fmtIn(est.e1rmKg, unit) })}>{t19('chart.est', { w: fmtIn(est.e1rmKg, unit) })}</span> : undefined}>
      {values.length > 0 && first && lastDate && (
        <div className="strength-plot">
          <div className="strength-y small num" aria-hidden="true">
            <span>{fmtIn(max, unit)}</span>
            <span>{fmtIn(min, unit)}</span>
          </div>
          <div ref={ref} className="strength-chart">
            <svg width={width} height={H} role="img" aria-label={`${label} ${t19('chart.axis', { min: fmtIn(min, unit), max: fmtIn(max, unit), from: fmtDate(first, 'short'), to: fmtDate(lastDate, 'short') })}`} shapeRendering="crispEdges">
              <rect x={PAD.left} y={PAD.top} width={innerW} height={H - PAD.top - PAD.bottom} fill="none" stroke="var(--color-border-strong)" strokeWidth={1} />
              {away.map((b) => {
                const x1 = x(b.start < first ? first : b.start);
                const x2 = x(b.end > lastDate ? lastDate : b.end);
                return <rect key={b.start} data-band="away" x={x1} y={PAD.top} width={Math.max(2, x2 - x1)} height={H - PAD.top - PAD.bottom} fill="var(--color-text-2)" opacity={0.15} />;
              })}
              {plan && (
                <line data-line="plan" x1={x(plan.startDate)} y1={y(plan.start)} x2={x(plan.targetDate)} y2={y(plan.target)} stroke="var(--color-text-2)" strokeWidth={2} strokeDasharray="4 4" />
              )}
              {pr && (
                <>
                  <line data-line="pr" x1={PAD.left} y1={y(pr.oneRmKg)} x2={PAD.left + innerW} y2={y(pr.oneRmKg)} stroke="var(--color-notable)" strokeWidth={1} strokeDasharray="2 3" />
                  <rect data-dot="pr" x={x(pr.date) - DOT / 2} y={y(pr.oneRmKg) - DOT / 2} width={DOT} height={DOT} fill="var(--color-notable)" stroke="var(--color-ink)" strokeWidth={1} />
                  <text
                    data-label="pr"
                    className="strength-pr-label num"
                    x={Math.min(x(pr.date) + DOT, PAD.left + innerW - LABEL_W)}
                    y={prLabelY(y(pr.oneRmKg), weekly.map((p) => ({ x: x(p.date), y: y(p.e1rmKg) })), Math.min(x(pr.date) + DOT, PAD.left + innerW - LABEL_W))}
                  >
                    {t21('chart.prLabel', { pr: fmtIn(pr.oneRmKg, unit) })}
                  </text>
                </>
              )}
              {weekly.length > 1 && <polyline fill="none" stroke="var(--cat-leaf)" strokeWidth={2} points={weekly.map((p) => `${x(p.date)},${y(p.e1rmKg)}`).join(' ')} />}
              {weekly.map((p) => (
                <rect key={`e-${p.week}`} data-dot="est" x={x(p.date) - DOT / 2} y={y(p.e1rmKg) - DOT / 2} width={DOT} height={DOT} fill="var(--cat-leaf)" stroke="var(--color-ink)" strokeWidth={1} />
              ))}
            </svg>
            <div className="strength-x small num" aria-hidden="true">
              <span>{fmtDate(first, 'short')}</span>
              <span>{fmtDate(lastDate, 'short')}</span>
            </div>
          </div>
        </div>
      )}
      <p className="small">{label}</p>
    </StatPanel>
  );
}
