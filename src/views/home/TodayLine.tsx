import { useMemo, type ReactNode } from 'react';
import { setMeta } from '../../db/repo';
import type { CycleRecord, WorkoutSession, YMD } from '../../db/types';
import { useMeta } from '../../hooks/useData';
import { t, type StringKey } from '../../i18n';
import { t17, type S17Key } from '../../i18n/s17';
import { daysBetween } from '../../lib/date';
import { fmtDate, fmtNum } from '../../lib/format';
import { KG_PER_LB } from '../../lib/numbers';
import { chartWindow, goalSpan, liftRows, strengthDateFor, type LineStatus, type LiftRow } from '../../lib/goal/todayLine';
import type { LiftId } from '../../lib/training/program';
import { useUI } from '../../ui';
import { openSettingsGroup } from '../../lib/settingsGroups';

/** Meta key: the chart window he picked (remembered). */
export const TODAY_LINE_WINDOW = 'todayLineWindow';

const STATUS: Record<LineStatus, S17Key> = {
  onTrack: 'line.status.onTrack',
  ahead: 'line.status.ahead',
  aheadFast: 'line.status.aheadFast',
  behind: 'line.status.behind',
  above: 'line.status.above',
  holding: 'line.status.holding',
  dropping: 'line.status.dropping',
  weighBf: 'line.status.weighBf',
  noData: 'line.status.noData',
};
/** Status tone: the word always carries the meaning; the pill color only repeats it. */
const TONE: Record<LineStatus, 'good' | 'warn' | 'none'> = {
  onTrack: 'good',
  ahead: 'good',
  holding: 'good',
  aheadFast: 'warn',
  behind: 'warn',
  above: 'warn',
  dropping: 'warn',
  weighBf: 'warn',
  noData: 'none',
};
const LIFT_KEY: Record<LiftId, StringKey> = { squat: 'exercise.squat', bench: 'exercise.bench', rdl: 'exercise.rdl', ohp: 'exercise.ohp' };

export interface TodayLineProps {
  today: YMD;
  cycle: CycleRecord | null;
  cycles: readonly CycleRecord[];
  sessions: readonly WorkoutSession[];
  unit: 'kg' | 'lb';
}

/**
 * Story 17 (N-3) "Today's line" on Home, above the Meal log. Story 18 (D-041): only the STRENGTH card
 * stays (the Big 4 as small multiples); weight and body fat against the plan live in Progress › Body.
 * Each chart puts the dashed plan line and his real e1RMs on the same axes, with today marked; the
 * status is always a word. See lib/goal/todayLine.ts for the math.
 */
export default function TodayLine({ today, cycle, cycles, sessions, unit }: TodayLineProps) {
  const { navigate, openSheet } = useUI();
  const stored = useMeta<'goal' | '4wk'>(TODAY_LINE_WINDOW);
  const mode: 'goal' | '4wk' = stored === '4wk' ? '4wk' : 'goal';

  const data = useMemo(() => {
    if (!cycle) return null;
    const win = chartWindow(goalSpan(cycle), today, mode);
    return {
      win,
      lifts: liftRows(cycle, cycles, sessions, today, win.from, win.to),
      strengthDate: strengthDateFor(cycle, cycles, sessions, today),
    };
  }, [cycle, cycles, sessions, today, mode]);

  if (!data) {
    return (
      <section className="tl tl-empty pm-cart pm-cat-leaf" aria-label={t17('line.title')}>
        <span className="pm-cart-label">{t17('line.title')}</span>
        <span className="pm-cart-sub">{t17('line.noGoal')}</span>
        <button type="button" className="btn btn-sm btn-secondary" onClick={() => openSheet({ kind: 'goal', manual: true })}>
          {t17('line.setGoal')}
        </button>
      </section>
    );
  }

  const wl = (kg: number) => (unit === 'kg' ? `${fmtNum(kg, 0)}` : `${fmtNum(kg / KG_PER_LB, 0)}`);

  return (
    <section className="tl" aria-label={t17('line.title')} data-testid="today-line" data-tour="home-goal">
      <div className="tl-foot">
        <span className="tl-title">{t17('line.title')}</span>
        <div className="segmented tl-window" role="radiogroup" aria-label={t17('line.windowLabel')}>
          {(['goal', '4wk'] as const).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => void setMeta(TODAY_LINE_WINDOW, m)}>
              {t17(m === 'goal' ? 'line.window.goal' : 'line.window.4wk')}
            </button>
          ))}
        </div>
      </div>
      <button type="button" className="tl-card pm-cart pm-cat-leaf" aria-label={strengthAria(data.lifts, wl)} onClick={() => {
          openSettingsGroup('progress-strength');
          navigate('progress');
        }}
        data-testid="tl-strength">
        <span className="tl-grid">
          {data.lifts.map((l) => (
            <LiftTile key={l.lift} row={l} win={data.win} today={today} wl={wl} />
          ))}
        </span>
        <span className="tl-row num tl-combined">{data.strengthDate ? t17('line.combined', { date: fmtDate(data.strengthDate, 'short') }) : t17('line.combinedNone')}</span>
      </button>
    </section>
  );
}

function Pill({ status }: { status: LineStatus }) {
  return <span className={`pm-pill tl-pill tone-${TONE[status]}`}>{t17(STATUS[status])}</span>;
}

function strengthAria(rows: readonly LiftRow[], wl: (kg: number) => string): string {
  return [t17('line.strength'), ...rows.map((r) => t17('line.aria.lift', { lift: t(LIFT_KEY[r.lift]), exp: r.expected !== null ? wl(r.expected) : '–', now: r.actual !== null ? wl(r.actual) : '–', status: t17(STATUS[r.status]) }))].join(' ');
}

/* ---------------- Charts (inline SVG, design tokens, no library) ---------------- */

const W = 320;

interface Scale {
  x: (d: YMD) => number;
  y: (v: number) => number;
}

function scale(win: { from: YMD; to: YMD }, lo: number, hi: number, h: number, pad = 3): Scale {
  const days = Math.max(1, daysBetween(win.from, win.to));
  const span = hi - lo || 1;
  return {
    x: (d) => Math.round((Math.min(days, Math.max(0, daysBetween(win.from, d))) / days) * (W - 2 * pad) + pad),
    y: (v) => Math.round(h - pad - ((v - lo) / span) * (h - 2 * pad)),
  };
}

const path = (pts: readonly [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');

function Frame({ h, children, label }: { h: number; children: ReactNode; label: string }) {
  return (
    <svg className="tl-chart" viewBox={`0 0 ${W} ${h}`} width="100%" height={h} role="img" aria-label={label} preserveAspectRatio="none">
      {children}
    </svg>
  );
}

function TodayMark({ x, h }: { x: number; h: number }) {
  return <rect className="tl-today" x={x} y={0} width={2} height={h} shapeRendering="crispEdges" />;
}

function LiftTile({ row, win, today, wl }: { row: LiftRow; win: { from: YMD; to: YMD }; today: YMD; wl: (kg: number) => string }) {
  const h = 30;
  const vals = [...row.plan.map((p) => p[1]), ...row.points.map((p) => p[1])];
  const lo = vals.length ? Math.min(...vals) * 0.97 : 0;
  const hi = vals.length ? Math.max(...vals) * 1.03 : 1;
  const s = scale(win, lo, hi, h, 2);
  // Weekly steps: horizontal to the next week, then up.
  const steps: [number, number][] = [];
  row.plan.forEach(([d, v], i) => {
    const x = s.x(d);
    if (i > 0) steps.push([x, steps[steps.length - 1]?.[1] ?? s.y(v)]);
    steps.push([x, s.y(v)]);
  });
  return (
    <span className="tl-tile">
      <span className="tl-tile-head">
        <span className="tl-tile-name">{t17(`line.lift.${row.lift}`)}</span>
        <Pill status={row.status} />
      </span>
      <span className="tl-chart-wrap">
      <span className="tl-tile-nums num small" aria-hidden="true">
        {t17('line.tileNums', { exp: row.expected !== null ? wl(row.expected) : '–', now: row.actual !== null ? wl(row.actual) : '–' })}
      </span>
      {vals.length > 0 && (
        <Frame h={h} label={t(LIFT_KEY[row.lift])}>
          {steps.length > 1 && <path className="tl-plan" d={path(steps)} vectorEffect="non-scaling-stroke" />}
          {row.points.map(([d, v]) => <rect key={d} className="tl-actual-dot" x={s.x(d) - 2} y={s.y(v) - 2} width={5} height={5} shapeRendering="crispEdges" />)}
          {row.points.length > 1 && <path className="tl-actual" d={path(row.points.map(([d, v]) => [s.x(d), s.y(v)]))} vectorEffect="non-scaling-stroke" />}
          {today >= win.from && today <= win.to && <TodayMark x={s.x(today)} h={h} />}
        </Frame>
      )}
      </span>
    </span>
  );
}
