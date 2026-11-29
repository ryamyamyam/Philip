import { useMemo } from 'react';
import { DialogBar } from '../../components/DialogBar';
import { GymCharacter } from '../../components/GymCharacter';
import { t } from '../../i18n';
import { t18 } from '../../i18n/s18';
import { addDays, startOfWeek, todayYmd } from '../../lib/date';
import { fmtDate } from '../../lib/format';
import { buildEstimateTable, ESTIMATE_WEEKS, type EstimateCell } from '../../lib/training/estimateTable';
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
  const table = useMemo(() => (state.kind === 'ready' ? buildEstimateTable(state.sessions, today, state.program) : null), [state, today]);

  if (state.kind === 'loading') return <div className="est-placeholder" aria-hidden="true" />;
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
      <p className="small">{t18('est.intro')}</p>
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
                  <td key={i} className={`num${c.kind === 'deload' ? ' est-deload' : ''}${c.kind === 'sets' && c.done ? ' est-done' : ''}`}>
                    <Cell cell={c} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">{t18('est.legend')}</p>
      <p className="small muted">{bar === acc ? t18('est.unitsOne', { unit: bar }) : t18('est.unitsMixed', { bar, acc })}</p>
      {table.weeks.some((w) => w.projected) && <p className="small muted">{t18('est.projectedNote')}</p>}
      <button type="button" className="btn btn-secondary btn-block" onClick={() => openSheet({ kind: 'exportWorkout', range: '4w' })}>
        {t18('export.button')}
      </button>
    </div>
  );
}

function Cell({ cell }: { cell: EstimateCell }) {
  switch (cell.kind) {
    case 'empty':
      return <span>{t18('est.empty')}</span>;
    case 'deload':
      return <span>{t18('est.deload')}</span>;
    case 'needsTm':
      return <span className="small">{t18('est.needsTm')}</span>;
    case 'sets':
      return (
        <>
          {cell.lines.map((l, i) => (
            <span key={i} className="est-line">
              {l}
            </span>
          ))}
          {cell.done && <span className="est-line est-note">{t18('est.done')}</span>}
        </>
      );
  }
}
