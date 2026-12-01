import { useMemo, useState } from 'react';
import { DialogBar } from '../../components/DialogBar';
import { GymCharacter } from '../../components/GymCharacter';
import { t } from '../../i18n';
import { t18 } from '../../i18n/s18';
import { addDays, startOfWeek, todayYmd } from '../../lib/date';
import { fmtDate } from '../../lib/format';
import { buildEstimateTable, ESTIMATE_WEEKS, unitFor, weightIn, type EstimateCell, type EstimateMode } from '../../lib/training/estimateTable';
import { t21 } from '../../i18n/s21';
import { usePlannedFor } from './plannedFor';
import { useUI } from '../../ui';
import { exerciseName, useProjection } from '../workout/projectionData';

/**
 * Story 18 (D-041): Progress › Progress estimation. Every exercise for the next four calendar weeks as
 * weight × reps × sets (warm-ups marked *, deload weeks say "deload"), from the same read-only
 * projection the CSV export uses. The table may scroll sideways inside its own box (sticky first column).
 */
export default function ProgressEstimation() {
  const { openSheet } = useUI();
  const today = todayYmd();
  const from = startOfWeek(today);
  const to = addDays(from, ESTIMATE_WEEKS * 7 - 1);
  const state = useProjection(today, from, to);
  const [mode, setModeState] = useState<EstimateMode>(readMode);
  const setMode = (m: EstimateMode) => {
    setModeState(m);
    saveMode(m);
  };
  const plannedFor = usePlannedFor();
  const table = useMemo(
    () => (state.kind === 'ready' && plannedFor ? buildEstimateTable(state.sessions, today, state.program, mode, { plannedFor }) : null),
    [state, today, mode, plannedFor],
  );

  if (state.kind === 'loading' || (state.kind === 'ready' && !plannedFor)) return <div className="est-placeholder" aria-hidden="true" />;
  if (state.kind !== 'ready' || !table) {
    return (
      <DialogBar speaker={t('coach.speaker')} portrait={<GymCharacter pose="phone" framing="bust" scale={2} className="pm-dialog-portrait" />}>
        {t18(state.kind === 'noProgram' ? 'est.noProgram' : 'est.noCycle')}
      </DialogBar>
    );
  }

  const bar = state.program.bar.plateUnit;
  const acc = state.program.weightUnit;
  return (
    <div className="est stack-sm" data-testid="progress-estimate">
      {/* Story 21: Sets (Philip's menu) or each exercise's estimated 1RM, week by week. */}
      <div className="segmented segmented-sm" role="radiogroup" aria-label={t21('est.viewAria')}>
        {(['sets', 'e1rm'] as const).map((m) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)}>
            {t21(m === 'sets' ? 'est.viewSets' : 'est.viewE1rm')}
          </button>
        ))}
      </div>
      <p className="small">{mode === 'sets' ? t18('est.intro') : t21('est.introE1rm')}</p>
      <div className="est-scroll" role="region" aria-label={t18('progress.estimate')} tabIndex={0}>
        <table className="est-table">
          <thead>
            <tr>
              <th scope="col" className="est-ex">
                {t18('est.exercise')}
              </th>
              {table.weeks.map((w) => (
                <th key={w.n} scope="col" aria-label={t18('est.weekAria', { n: w.n, from: fmtDate(w.from, 'short'), to: fmtDate(w.to, 'short') })}>
                  <span className="est-wk">{t18('est.week', { n: w.n })}</span>
                  <span className="est-dates num">{fmtDate(w.from, 'short')}</span>
                  {w.projected && <span className="pm-pill est-tag">{t18('est.projected')}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((r) => (
              <tr key={r.exerciseId} className={r.main ? 'est-main' : undefined}>
                <th scope="row" className="est-ex">
                  {exerciseName(r.exerciseId)}
                </th>
                {r.cells.map((c, i) => (
                  <td key={i} className={`num${c.kind === 'deload' ? ' est-deload' : ''}${(c.kind === 'sets' || c.kind === 'e1rm') && c.done ? ' est-done' : ''}${c.kind === 'skipped' ? ' est-skipped' : ''}`}>
                    <Cell cell={c} unit={unitFor(r.main ? 'main' : 'acc', state.program)} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">{mode === 'sets' ? t18('est.legend') : t21('est.legendE1rm')}</p>
      <p className="small muted">{bar === acc ? t18('est.unitsOne', { unit: bar }) : t18('est.unitsMixed', { bar, acc })}</p>
      {table.weeks.some((w) => w.projected) && <p className="small muted">{t18('est.projectedNote')}</p>}
      <button type="button" className="btn btn-secondary btn-block" onClick={() => openSheet({ kind: 'exportWorkout', range: '4w' })}>
        {t18('export.button')}
      </button>
    </div>
  );
}

function Cell({ cell, unit }: { cell: EstimateCell; unit: 'kg' | 'lb' }) {
  switch (cell.kind) {
    case 'empty':
      return <span>{t18('est.empty')}</span>;
    case 'deload':
      return <span>{t18('est.deload')}</span>;
    case 'needsTm':
      return <span className="small">{t18('est.needsTm')}</span>;
    case 'skipped':
      return <span>{t21('est.skipped')}</span>;
    case 'sets':
      return (
        <>
          {cell.lines.map((l, i) => (
            <span key={i} className="est-line">
              {l}
            </span>
          ))}
          {cell.skipped && <span className="est-line est-note">{t21('est.skippedOne')}</span>}
          {cell.done && <span className="est-line est-note">{t18('est.done')}</span>}
        </>
      );
    case 'e1rm':
      return (
        <>
          <span className="est-line">{cell.kg === null ? t18('est.empty') : weightIn(cell.kg, unit)}</span>
          {cell.delta !== null && cell.delta !== 0 && (
            <span className="est-line est-delta small">{t21(cell.delta > 0 ? 'est.deltaUp' : 'est.deltaDown', { d: weightIn(Math.abs(cell.delta), unit) })}</span>
          )}
          {cell.skipped && <span className="est-line est-note">{t21('est.skippedOne')}</span>}
          {cell.done ? <span className="est-line est-note">{t18('est.done')}</span> : cell.kg !== null && <span className="est-line est-note">{t21('est.plan')}</span>}
        </>
      );
  }
}

const MODE_KEY = 'philip.estimateView';
let lastMode: EstimateMode | null = null;

/** Story 21: the last view he picked (kept while the app runs, and across launches where the browser allows). */
function readMode(): EstimateMode {
  if (lastMode) return lastMode;
  try {
    const v = window.localStorage.getItem(MODE_KEY);
    if (v === 'sets' || v === 'e1rm') lastMode = v;
  } catch {
    // Storage unavailable: the default.
  }
  return lastMode ?? 'sets';
}

function saveMode(m: EstimateMode): void {
  lastMode = m;
  try {
    window.localStorage.setItem(MODE_KEY, m);
  } catch {
    // Storage unavailable: kept for this run only.
  }
}
