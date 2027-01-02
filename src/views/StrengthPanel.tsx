import { StatPanel } from '../components/StatPanel';
import { StatRow } from '../components/StatRow';
import { goalBodyRow } from '../lib/strength/goalBody';
import { t36 } from '../i18n/s36';
import { useCycles, useProfile, useTmHistory, useTrainingProgram, useWorkoutSessions } from '../hooks/useData';
import { t19 } from '../i18n/s19';
import { t21 } from '../i18n/s21';
import type { BreakRange } from '../lib/training/breaks';
import { useWidth } from '../hooks/useWidth';
import { t, type StringKey } from '../i18n';
import { todayYmd } from '../lib/date';
import { fmtDate } from '../lib/format';
import { LIFTS, type LiftId } from '../lib/training/program';
import { datePosition, tmsForCycle } from '../lib/training/progress';
import { combinedRecordDate, recordDate, recordLines, type RecordDate, type RecordPoint } from '../lib/training/recordLine';
import { t31 } from '../i18n/s31';
import { LogPr } from './progress/LogPr';
import { liftOf } from '../lib/training/sessionLog';
import { fmtIn, toDisplay } from './workout/units';
import { anchoredLine, linesFor, type PlannedLine } from '../lib/strength/e1rm';
import '../i18n/lazyEn';
import { allTimeBests, useHistory } from '../features/history-import/store';
import { bestCaption, bestLabel, bestLegend } from '../features/history-import/labels';
import { PastTraining } from '../features/history-import/PastTraining';
import { loggedMinutes } from '../lib/training/machines';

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
  // Story 32 (D-055): tested 1RMs from before Philip, as a faint "all-time best" line per lift.
  const bests = allTimeBests(useHistory());
  if (program === undefined || !sessions || !cycles || !tmHistory) return null;
  if (!program) return <p className="subtle">{t('strength.noProgram')}</p>;
  // OBS-07FB96 (Story 19): the top-left kg ⇄ lb switch decides the unit here (display only).
  const unit = profile?.unitPrefs.weight ?? program.weightUnit;
  const breaks = cycles.flatMap((c) => c.breaks ?? []);
  // Story 31.2: one record line per lift (PRs, earned TM steps, the research rate, hard sets).
  const records = recordLines({ sessions, tmHistory, program, profile: profile ?? null, liftOf });
  // D-066: a log whose timer was left running (no set stamps, past 2.5 h) can't say how long it took; left out.
  const mins = sessions.filter((s) => s.status === 'done').map(loggedMinutes).filter((m): m is number => m !== null);
  const avgMin = mins.length ? Math.round(mins.reduce((a, b) => a + b, 0) / mins.length) : null;
  const current = program.currentCycle;

  // Story 16 (PB-8.2): the planned line per Big-4 lift from the current cycle.
  const cycle = current > 0 ? (cycles.find((c) => c.index === current) ?? null) : null;
  // Story 37 (addition 5): the target follows deliberate plan revisions, as the record line already does.
  const lines = cycle ? linesFor(cycle, tmsForCycle(tmHistory, cycle.index)) : null;
  // Story 31.2: the strength date comes from the same record lines (the separate Strength goal card is gone).
  const dates = Object.fromEntries(LIFTS.map((l) => [l, recordDate(records[l].at(-1) ?? null, anchorFor(lines?.[l] ?? null, records[l]))])) as Record<LiftId, RecordDate>;
  const all = lines ? combinedRecordDate(LIFTS.filter((l) => lines[l]).map((l) => dates[l])) : null;
  // Story 36 (OBS-8C73DF): how long until each lift reaches what the goal body lifts.
  const goalBody = LIFTS.map((lift) => ({
    lift,
    row: goalBodyRow({
      nowKg: records[lift].at(-1)?.kg ?? null,
      nowWeightKg: profile?.weightKg ?? null,
      nowBodyFatPct: profile?.bodyFatPct ?? null,
      goalWeightKg: cycle?.goal.endWeightKg ?? null,
      goalBodyFatPct: cycle?.goal.bfLinePct ?? null,
      line: lines?.[lift] ?? null,
      today: todayYmd(),
    }),
  }));
  return (
    <div className="stack">
      {all && all.kind !== 'none' && (
        <p className="small" data-testid="strength-goal-date">
          <strong>{all.kind === 'date' ? t31('rec.allBy', { date: fmtDate(all.date, 'medium') }) : all.kind === 'reached' ? t31('rec.allReached') : t31('rec.allOff')}</strong>
        </p>
      )}
      {/* Story 19 (OBS-AC2F9A): one legend row for every chart below. */}
      {/* Story 31 (PB-8.7): every point is a record: red = entered PR, green = logged PR, grey = Philip's estimate. */}
      <div className="strength-legend small" aria-hidden="true">
        <span><i className="strength-dot strength-dot-pr" /> {t31('rec.legendStart')}</span>
        <span><i className="strength-dot strength-dot-est" /> {t31('rec.legendLogged')}</span>
        <span><i className="strength-dot strength-dot-model" /> {t31('rec.legendModel')}</span>
        {lines && <span><i className="strength-dash" /> {t19('chart.legendPlan')}</span>}
        {breaks.length > 0 && <span><i className="strength-dot strength-dot-away" /> {t19('chart.legendAway')}</span>}
        {Object.keys(bests).length > 0 && <span><i className="strength-dash strength-dash-best" /> {bestLegend()}</span>}
      </div>
      <details className="strength-how">
        <summary className="details-summary">{t31('rec.howTitle')}</summary>
        <p className="small">{t31('rec.how')}</p>
      </details>
      {goalBody.some((g) => g.row) && (
        <details className="strength-how" data-testid="goal-body">
          <summary className="details-summary">{t36('gb.title')}</summary>
          <p className="small">{t36('gb.how')}</p>
          <dl className="pm-rows">
            {goalBody.map(({ lift, row }) =>
              row === null ? null : (
                <StatRow
                  key={lift}
                  label={t(LIFT_KEY[lift])}
                  value={
                    row.eta.kind === 'date'
                      ? t36('gb.row', { w: fmtIn(row.target, unit), days: row.eta.days, date: fmtDate(row.eta.date, 'medium') })
                      : t36(row.eta.kind === 'reached' ? 'gb.reached' : 'gb.flat', { w: fmtIn(row.target, unit) })
                  }
                />
              ),
            )}
          </dl>
        </details>
      )}
      {LIFTS.map((lift) => (
        <LiftChart
          key={lift}
          lift={lift}
          points={records[lift]}
          date={dates[lift]}
          unit={unit}
          plan={lines?.[lift] ?? null}
          breaks={breaks}
          best={bests[lift] ?? null}
        />
      ))}
      <LogPr program={program} unit={unit} />
      <PastTraining unit={unit} />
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

/** Story 31: true when a kg change shows as zero in his unit (0.1 kg, whole lb). */
const showsZero = (kg: number, unit: 'kg' | 'lb'): boolean => {
  const v = Math.abs(toDisplay(kg, unit));
  return unit === 'kg' ? Math.round(v * 10) === 0 : Math.round(v) === 0;
};

/** Story 31: the last point's reason, in his words. */
function whyLine(p: RecordPoint, unit: 'kg' | 'lb'): string {
  const set = (kg: number, reps: number) => `${fmtIn(kg, unit)} × ${reps}`;
  switch (p.why.kind) {
    case 'start':
      return t31('rec.why.start');
    case 'logged':
      return t31('rec.why.logged', { set: set(p.why.kg, p.why.reps) });
    case 'model':
      return showsZero(p.why.stepKg, unit)
        ? t31('rec.why.modelSmall', { done: p.why.done, planned: p.why.planned })
        : t31('rec.why.model', { step: fmtIn(p.why.stepKg, unit), done: p.why.done, planned: p.why.planned });
    case 'hard':
      return t31('rec.why.hard', { set: set(p.why.kg, p.why.reps) });
    case 'low':
      return t31('rec.why.low', { w: fmtIn(p.why.kg, unit) });
    case 'away':
      return t31('rec.why.away', { days: p.why.days });
    case 'tm':
      return t31('rec.why.tm', { tm: fmtIn(p.why.tmKg, unit) });
  }
}

const DOT_FILL: Record<RecordPoint['source'], string> = { start: 'var(--color-notable)', logged: 'var(--cat-leaf)', model: 'var(--color-text-2)' };

/**
 * Story 19 (OBS-AC2F9A) + Story 31 (PB-8.7): one lift's record chart with its scale (min and max on the left,
 * first and last date underneath): the record line from the entered PR, a dot per point (red start, green
 * logged, grey estimate), the start PR as a red reference line, the planned line from the latest record, and
 * time away shaded. The pill, the line's last point and the caption read the same record.
 */
function LiftChart({ lift, points, date, unit, plan: rawPlan, breaks, best: rawBest = null }: { lift: LiftId; points: RecordPoint[]; date: RecordDate; unit: 'kg' | 'lb'; plan: PlannedLine | null; breaks: readonly BreakRange[]; best?: { kg: number; date: string } | null }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const startPt = points[0] ?? null;
  const last = points[points.length - 1] ?? null;
  const pr = startPt ? { date: startPt.date, oneRmKg: startPt.kg } : null;
  // Story 21 (PB-8.2) / Story 31: the planned line picks up at the latest record.
  const plan = rawPlan ? anchoredLine(rawPlan, last ? { date: last.date, e1rmKg: last.kg } : null, pr) : null;
  // Story 32: the all-time best shows only while the record is still below it (then they are the same line).
  const best = rawBest && (!last || rawBest.kg > last.kg) ? rawBest : null;
  const values = [...points.map((p) => p.kg), ...(plan ? [plan.start, plan.target] : []), ...(best ? [best.kg] : [])];
  const dates = [...points.map((p) => p.date), ...(plan ? [plan.startDate, plan.targetDate] : [])].sort();
  const first = dates[0];
  const lastDate = dates[dates.length - 1];
  // Story 31.2: zoomed to his own range, so a 2.5 kg step reads clearly (was at least 5 % of the value as headroom).
  const hi = values.length ? Math.max(...values) : 0;
  const lo = values.length ? Math.min(...values) : 0;
  const pad = Math.max((hi - lo) * 0.12, 1);
  const min = Math.max(0, lo - pad);
  const max = hi + pad;
  const span = Math.max(1, max - min);
  const innerW = Math.max(0, width - PAD.left - PAD.right);
  const x = (d: string) => PAD.left + (first && lastDate && first !== lastDate ? datePosition(d, first, lastDate) : 0.5) * innerW;
  const y = (v: number) => PAD.top + (1 - (v - min) / span) * (H - PAD.top - PAD.bottom);
  const name = t(LIFT_KEY[lift]);
  const away = first && lastDate ? breaks.filter((b) => b.end >= first && b.start <= lastDate) : [];
  const delta = last && pr ? last.kg - pr.oneRmKg : 0;
  const caption = !last || !pr
    ? t31('rec.noPr', { lift: name })
    : [
        showsZero(delta, unit)
          ? t31('rec.captionFlat', { lift: name, w: fmtIn(last.kg, unit), prDate: fmtDate(pr.date, 'short') })
          : t31('rec.caption', { lift: name, w: fmtIn(last.kg, unit), date: fmtDate(last.date, 'short'), delta: `${delta > 0 ? '+' : '-'}${fmtIn(Math.abs(delta), unit)}`, pr: fmtIn(pr.oneRmKg, unit), prDate: fmtDate(pr.date, 'short') }),
        points.length > 1 ? whyLine(last, unit) : '',
        best ? bestCaption(fmtIn(best.kg, unit), fmtDate(best.date, 'short')) : '',
        plan && date.kind === 'date' ? t31('rec.liftBy', { w: fmtIn(plan.target, unit), date: fmtDate(date.date, 'short') }) : plan && date.kind === 'reached' ? t31('rec.liftReached', { w: fmtIn(plan.target, unit) }) : '',
      ]
        .filter(Boolean)
        .join(' ');
  return (
    <StatPanel title={name} aside={last ? <RecordPill point={last} unit={unit} /> : undefined}>
      {values.length > 0 && first && lastDate && (
        <div className="strength-plot">
          <div className="strength-y small num" aria-hidden="true">
            <span>{fmtIn(max, unit)}</span>
            <span>{fmtIn(min, unit)}</span>
          </div>
          <div ref={ref} className="strength-chart">
            <svg width={width} height={H} role="img" aria-label={`${caption} ${t19('chart.axis', { min: fmtIn(min, unit), max: fmtIn(max, unit), from: fmtDate(first, 'short'), to: fmtDate(lastDate, 'short') })}`} shapeRendering="crispEdges">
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
                  <text
                    data-label="pr"
                    className="strength-pr-label num"
                    x={Math.min(x(pr.date) + DOT, PAD.left + innerW - LABEL_W)}
                    y={prLabelY(y(pr.oneRmKg), points.slice(1).map((p) => ({ x: x(p.date), y: y(p.kg) })), Math.min(x(pr.date) + DOT, PAD.left + innerW - LABEL_W))}
                  >
                    {t21('chart.prLabel', { pr: fmtIn(pr.oneRmKg, unit) })}
                  </text>
                </>
              )}
              {best && (
                <>
                  <line data-line="best" x1={PAD.left} y1={y(best.kg)} x2={PAD.left + innerW} y2={y(best.kg)} stroke="var(--color-text-2)" strokeWidth={1} strokeDasharray="6 4" opacity={0.6} />
                  <text data-label="best" className="strength-pr-label num" style={{ fill: 'var(--color-text-2)' }} x={PAD.left + innerW - LABEL_W} y={y(best.kg) - 3}>
                    {bestLabel(fmtIn(best.kg, unit))}
                  </text>
                </>
              )}
              {points.length > 1 && <polyline data-line="record" fill="none" stroke="var(--cat-leaf)" strokeWidth={2} points={points.map((p) => `${x(p.date)},${y(p.kg)}`).join(' ')} />}
              {points.map((p, i) => (
                <rect key={`${p.date}-${i}`} data-dot={p.source === 'start' ? 'pr' : p.source} x={x(p.date) - DOT / 2} y={y(p.kg) - DOT / 2} width={DOT} height={DOT} fill={DOT_FILL[p.source]} stroke="var(--color-ink)" strokeWidth={1} />
              ))}
            </svg>
            <div className="strength-x small num" aria-hidden="true">
              <span>{fmtDate(first, 'short')}</span>
              <span>{fmtDate(lastDate, 'short')}</span>
            </div>
          </div>
        </div>
      )}
      <p className="small">{caption}</p>
    </StatPanel>
  );
}

/** Story 31.2: the planned line's target and pace, anchored at the latest record. */
function anchorFor(line: PlannedLine | null, pts: readonly RecordPoint[]): { target: number; perWeek: number } | null {
  if (!line) return null;
  const last = pts.at(-1);
  return last ? { target: line.target, perWeek: line.perWeek } : null;
}

/**
 * Story 39 (G-B14): the number on the chart is usually Philip's estimate between re-tests, and calling it
 * a "Record" made it look like a lift he had actually done. An estimate says so; a logged or entered PR
 * keeps the word Record and carries the set it came from -- its date, weight and reps.
 */
function RecordPill({ point, unit }: { point: RecordPoint; unit: 'kg' | 'lb' }) {
  const w = fmtIn(point.kg, unit);
  if (point.source === 'model') {
    return (
      <span className="pm-pill num" aria-label={t31('rec.estimateAria', { w })}>
        {t31('rec.estimate', { w })}
      </span>
    );
  }
  const set = point.why.kind === 'logged' || point.why.kind === 'hard' ? t31('rec.pillSet', { w: fmtIn(point.why.kg, unit), reps: point.why.reps }) : '';
  const date = fmtDate(point.date, 'short');
  return (
    <span className="pm-pill num" aria-label={t31('rec.pillAria', { w })} title={set ? `${date} · ${set}` : date}>
      {t31('rec.pill', { w })}
    </span>
  );
}
