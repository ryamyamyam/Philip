import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { setMeta } from '../../db/repo';
import type { CycleRecord, WorkoutSession, YMD } from '../../db/types';
import { useMeta, useTmHistory } from '../../hooks/useData';
import { t, type StringKey } from '../../i18n';
import { t17, type S17Key } from '../../i18n/s17';
import { daysBetween } from '../../lib/date';
import { fmtDate, fmtNum } from '../../lib/format';
import { KG_PER_LB } from '../../lib/numbers';
import { chartWindow, goalSpan, liftRows, strengthDateFor, type LineStatus, type LiftRow } from '../../lib/goal/todayLine';
import type { LiftId } from '../../lib/training/program';
import { tmsForCycle } from '../../lib/training/progress';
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
  const tmHistory = useTmHistory();
  const mode: 'goal' | '4wk' = stored === '4wk' ? '4wk' : 'goal';

  const data = useMemo(() => {
    if (!cycle) return null;
    const win = chartWindow(goalSpan(cycle), today, mode);
    return {
      win,
      lifts: liftRows(cycle, cycles, sessions, today, win.from, win.to, tmHistory ? tmsForCycle(tmHistory, cycle.index) : null),
      strengthDate: strengthDateFor(cycle, cycles, sessions, today),
    };
  }, [cycle, cycles, sessions, today, mode, tmHistory]);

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
        <span className="tl-title">
          {t17('line.title')} <span className="tl-unit">{t17('line.unit', { unit })}</span>
        </span>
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

/*
 * Story 27: drawn at the size it shows. The old charts drew 320 units wide and were squeezed sideways
 * into ~90 px (preserveAspectRatio none): dots became slivers, the today mark went under a pixel and
 * the dashed plan broke into noise. Now the SVG's units are screen pixels (ResizeObserver), and the
 * owner chose smooth lines over pixel steps: faint plan line, bold actual line, one dot for the latest lift.
 */

interface Scale {
  x: (d: YMD) => number;
  y: (v: number) => number;
}

export function scale(win: { from: YMD; to: YMD }, lo: number, hi: number, w: number, h: number, pad = 3): Scale {
  const days = Math.max(1, daysBetween(win.from, win.to));
  const span = hi - lo || 1;
  return {
    x: (d) => (Math.min(days, Math.max(0, daysBetween(win.from, d))) / days) * (w - 2 * pad) + pad,
    y: (v) => h - pad - ((v - lo) / span) * (h - 2 * pad),
  };
}

const r1 = (n: number) => Math.round(n * 10) / 10;
export const path = (pts: readonly [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${r1(x)} ${r1(y)}`).join(' ');

/** Width of an element in CSS pixels, kept up to date (0 until measured). */
function useWidth(): [(el: HTMLElement | null) => void, number] {
  const [w, setW] = useState(0);
  const obs = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: HTMLElement | null) => {
    obs.current?.disconnect();
    if (!el) return;
    setW(Math.floor(el.getBoundingClientRect().width));
    if (typeof ResizeObserver === 'undefined') return;
    obs.current = new ResizeObserver((entries) => {
      const next = Math.floor(entries[0]?.contentRect.width ?? 0);
      setW((cur) => (cur === next ? cur : next));
    });
    obs.current.observe(el);
  }, []);
  useEffect(() => () => obs.current?.disconnect(), []);
  return [ref, w];
}

function Frame({ w, h, children, label }: { w: number; h: number; children: ReactNode; label: string }) {
  return (
    <svg className="tl-chart" viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={label}>
      {children}
    </svg>
  );
}

export function LiftChart({ row, win, today, w, h }: { row: LiftRow; win: { from: YMD; to: YMD }; today: YMD; w: number; h: number }) {
  const vals = [...row.plan.map((p) => p[1]), ...row.points.map((p) => p[1])];
  if (!vals.length || w < 24) return null;
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const padV = Math.max((hi - lo) * 0.12, hi * 0.01, 0.5);
  const s = scale(win, lo - padV, hi + padV, w, h, 4);
  const plan = row.plan.map(([d, v]) => [s.x(d), s.y(v)] as [number, number]);
  const pts = row.points.map(([d, v]) => [s.x(d), s.y(v)] as [number, number]);
  const last = pts[pts.length - 1];
  return (
    <Frame w={w} h={h} label={t(LIFT_KEY[row.lift])}>
      {today >= win.from && today <= win.to && <line className="tl-today" x1={r1(s.x(today))} x2={r1(s.x(today))} y1={0} y2={h} />}
      {plan.length > 1 && <path className="tl-plan" d={path(plan)} />}
      {pts.length > 1 && <path className="tl-actual" d={path(pts)} />}
      {last && <circle className="tl-actual-dot" cx={r1(last[0])} cy={r1(last[1])} r={3} />}
    </Frame>
  );
}

function LiftTile({ row, win, today, wl }: { row: LiftRow; win: { from: YMD; to: YMD }; today: YMD; wl: (kg: number) => string }) {
  const [ref, w] = useWidth();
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
        <span className="tl-chart-box" ref={ref}>
          <LiftChart row={row} win={win} today={today} w={w} h={32} />
        </span>
      </span>
    </span>
  );
}
