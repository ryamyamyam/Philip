import { useMemo, useState } from 'react';
import { Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toast';
import { t18 } from '../../i18n/s18';
import { todayYmd } from '../../lib/date';
import { exportDates, exportFileName, toCsv, workoutCsvRows, type ExportRange } from '../../lib/training/estimateTable';
import { useUI } from '../../ui';
import { csvLabels, csvNames, useProjection } from './projectionData';

export type ExportChoice = 'today' | 'week' | '4w';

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
  const range: ExportRange = choice === 'week' ? weekMode : choice;
  const { from, to } = exportDates(range, today);
  const state = useProjection(today, from, to);

  const rows = useMemo(
    () => (state.kind === 'ready' || state.kind === 'noCycle' ? workoutCsvRows(state.sessions, today, state.program, csvLabels(), csvNames) : null),
    [state, today],
  );
  const workouts = state.kind === 'ready' || state.kind === 'noCycle' ? state.sessions.filter((s) => s.exercises.length > 0).length : 0;
  const setRows = rows ? rows.length - 1 : 0;

  const save = async () => {
    if (!rows) return;
    setError(null);
    const name = exportFileName(range, today);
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

  const choices: ExportChoice[] = ['today', 'week', '4w'];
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
              {t18(c === 'today' ? 'export.today' : c === 'week' ? 'export.week' : 'export.4w')}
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
