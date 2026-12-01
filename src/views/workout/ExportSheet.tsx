import { useMemo, useState } from 'react';
import { Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toast';
import { t18 } from '../../i18n/s18';
import { todayYmd } from '../../lib/date';
import { customDates, customFileName, EXPORT_MAX_AHEAD_WEEKS, exportDates, exportFileName, toCsv, workoutCsvRows, type ExportRange } from '../../lib/training/estimateTable';
import { useWorkoutSessions } from '../../hooks/useData';
import { t21 } from '../../i18n/s21';
import { addDays } from '../../lib/date';
import { fmtDate } from '../../lib/format';
import { useUI } from '../../ui';
import { csvLabels, csvNames, useProjection } from './projectionData';

export type ExportChoice = 'today' | 'week' | '4w' | 'custom';

/**
 * Story 18 (D-041): export workouts as CSV (UTF-8 with BOM, CRLF) through the share sheet, so iOS
 * offers Save to Files; a download link when file sharing isn't there. Lazy chunk.
 */
export default function ExportSheet({ range: initial = 'today' }: { range?: ExportChoice }) {
  const { closeSheet } = useUI();
  const toast = useToast();
  const today = todayYmd();
  const [choice, setChoice] = useState<ExportChoice>(initial);
  const [weekMode, setWeekMode] = useState<'weekFull' | 'weekRest'>('weekFull');
  const [error, setError] = useState<string | null>(null);
  // Story 21: Custom — any From/To, back to his first logged workout, up to 8 weeks ahead.
  const logged = useWorkoutSessions();
  const firstLogged = logged?.filter((s) => s.status === 'done').reduce<string | null>((m, s) => (m === null || s.date < m ? s.date : m), null) ?? null;
  const [customFrom, setCustomFrom] = useState(() => addDays(today, -28));
  const [customTo, setCustomTo] = useState(today);
  const range: ExportRange = choice === 'week' ? weekMode : choice === 'custom' ? '4w' : choice;
  const { from, to } = choice === 'custom' ? customDates(customFrom, customTo, today, firstLogged) : exportDates(range, today);
  const latest = addDays(today, EXPORT_MAX_AHEAD_WEEKS * 7);
  const state = useProjection(today, from, to);

  const rows = useMemo(
    () => (state.kind === 'ready' || state.kind === 'noCycle' ? workoutCsvRows(state.sessions, today, state.program, csvLabels(), csvNames, from) : null),
    [state, today, from],
  );
  const workouts = state.kind === 'ready' || state.kind === 'noCycle' ? state.sessions.filter((s) => s.exercises.length > 0 && s.status !== 'skipped').length : 0;
  const setRows = rows ? rows.length - 1 : 0;

  const save = async () => {
    if (!rows) return;
    setError(null);
    const name = choice === 'custom' ? customFileName(from, to) : exportFileName(range, today);
    const file = new File([toCsv(rows)], name, { type: 'text/csv' });
    let done = false;
    // Share right away, inside the tap: iOS refuses a share started after other async work.
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: t18('export.shareTitle') });
        done = true;
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return; // cancelled: say nothing
      }
    }
    if (!done) {
      try {
        const url = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      } catch {
        setError(t18('export.failed'));
        return;
      }
    }
    toast(t18('export.saved', { name }));
    closeSheet();
  };

  const choices: ExportChoice[] = ['today', 'week', '4w', 'custom'];
  return (
    <Sheet
      title={t18('export.title')}
      onClose={closeSheet}
      footer={
        <button type="button" className="btn btn-primary btn-block" disabled={!rows || setRows === 0} onClick={() => void save()}>
          {t18('export.save')}
        </button>
      }
    >
      <div className="stack export-sheet" data-testid="export-sheet">
        <div className="segmented" role="radiogroup" aria-label={t18('export.rangeLabel')}>
          {choices.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={choice === c} onClick={() => setChoice(c)}>
              {c === 'custom' ? t21('export.custom') : t18(c === 'today' ? 'export.today' : c === 'week' ? 'export.week' : 'export.4w')}
            </button>
          ))}
        </div>
        {choice === 'week' && (
          <div className="segmented" role="radiogroup" aria-label={t18('export.weekModeLabel')}>
            {(['weekFull', 'weekRest'] as const).map((m) => (
              <button key={m} type="button" role="radio" aria-checked={weekMode === m} onClick={() => setWeekMode(m)}>
                {t18(m === 'weekFull' ? 'export.weekFull' : 'export.weekRest')}
              </button>
            ))}
          </div>
        )}
        {choice === 'custom' && (
          <div className="stack-sm">
            <div className="time-inputs export-dates">
              <label className="field">
                <span className="field-label">{t21('export.from')}</span>
                <input
                  className="input num"
                  type="date"
                  data-testid="export-from"
                  value={customFrom}
                  {...(firstLogged ? { min: firstLogged } : {})}
                  max={latest}
                  onChange={(e) => e.target.value && setCustomFrom(e.target.value)}
                />
              </label>
              <label className="field">
                <span className="field-label">{t21('export.to')}</span>
                <input
                  className="input num"
                  type="date"
                  data-testid="export-to"
                  value={customTo}
                  {...(firstLogged ? { min: firstLogged } : {})}
                  max={latest}
                  onChange={(e) => e.target.value && setCustomTo(e.target.value)}
                />
              </label>
            </div>
            <p className="small num" data-testid="export-range">
              {t21('export.range', { from: fmtDate(from, 'short'), to: fmtDate(to, 'short') })}
            </p>
            <p className="small muted">{t21('export.customHint', { weeks: EXPORT_MAX_AHEAD_WEEKS })}</p>
          </div>
        )}
        <p className="num" role="status" data-testid="export-preview">
          {rows === null ? ' ' : setRows === 0 ? t18('export.none') : t18(workouts === 1 ? 'export.previewOne' : 'export.preview', { n: workouts, rows: setRows })}
        </p>
        <p className="small muted">{t18('export.format')}</p>
        {error && (
          <p className="banner banner-danger" role="alert">
            {error}
          </p>
        )}
      </div>
    </Sheet>
  );
}
