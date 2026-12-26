/**
 * Story 36 (OBS-1F810A): Settings › Your data › Import past body data. Paste the readings, read them,
 * look at what was found, then import. They become real weigh-ins. Lazy chunk.
 */
import { useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../components/Toast';
import { fmtDate, fmtNum } from '../../lib/format';
import { todayYmd } from '../../lib/date';
import { parseBodyText, type BodyParse } from './parseBody';
import { clashingDates, importRows, removeImport, useBodyImport } from './store';
import { tb } from './internal/i18n';

export default function ImportBody() {
  const stamp = useBodyImport();
  const toast = useToast();
  const [text, setText] = useState('');
  const [found, setFound] = useState<BodyParse | null>(null);
  const [clash, setClash] = useState<string[]>([]);
  const [replace, setReplace] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  const read = async () => {
    setError(null);
    if (text.trim() === '') return setError(tb('errEmpty'));
    const parsed = parseBodyText(text, todayYmd());
    if (parsed.rows.length === 0) return setError(tb('errNone'));
    setClash(await clashingDates(parsed.rows));
    setReplace(false);
    setFound(parsed);
  };

  const run = async () => {
    if (!found) return;
    setBusy(true);
    try {
      const n = await importRows(found.rows, replace);
      setFound(null);
      setText('');
      toast(tb('saved', { n }));
    } finally {
      setBusy(false);
    }
  };

  const first = stamp?.dates[0];
  const last = stamp?.dates[stamp.dates.length - 1];
  const assumed = found?.rows.filter((r) => r.assumed) ?? [];

  return (
    <div className="stack-sm" data-testid="body-import">
      <h4>{tb('title')}</h4>
      <p className="small muted">{tb('hint')}</p>
      {stamp && first && last && (
        <p className="small num">{tb('current', { n: stamp.dates.length, from: fmtDate(first, 'short'), to: fmtDate(last, 'short') })}</p>
      )}
      <label className="field">
        <span className="field-label">{tb('paste')}</span>
        <textarea className="textarea" rows={6} value={text} onChange={(e) => setText(e.target.value)} data-testid="body-paste" />
      </label>
      <button type="button" className="btn btn-secondary btn-block" disabled={text.trim() === ''} onClick={() => void read()}>
        {tb('read')}
      </button>
      {stamp && (
        <button type="button" className="btn btn-ghost btn-block" onClick={() => setAsking(true)}>
          {tb('remove')}
        </button>
      )}
      {error && (
        <p className="small" role="alert">
          {error}
        </p>
      )}
      {found && (
        <ConfirmDialog
          title={tb('previewTitle')}
          confirmLabel={tb('confirm')}
          cancelLabel={tb('cancel')}
          onCancel={() => setFound(null)}
          onConfirm={() => void run()}
          confirmDisabled={busy}
          body={
            <>
              <p className="num">
                {tb('previewLine', {
                  rows: found.rows.length,
                  from: fmtDate(found.rows[0]!.date, 'short'),
                  to: fmtDate(found.rows[found.rows.length - 1]!.date, 'short'),
                })}
              </p>
              <p className="num">
                {tb('previewHas', {
                  bf: found.rows.filter((r) => r.bodyFatPct != null).length,
                  muscle: found.rows.filter((r) => r.musclePct != null).length,
                })}
              </p>
              {clash.length > 0 && !replace && <p className="num">{tb('previewClash', { n: clash.length })}</p>}
              {clash.length > 0 && (
                <label className="review-item">
                  <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
                  <span>{tb('previewReplace')}</span>
                </label>
              )}
              {assumed.length > 0 && (
                <p className="num">{tb('previewAssumed', { n: assumed.length, dates: assumed.map((r) => fmtDate(r.date, 'short')).join(', ') })}</p>
              )}
              {/* Story 39 (S-B3): the weight range and any repeated date, before anything is written. */}
              {found.lowKg != null && found.highKg != null && (
                <p className="num">{tb('previewRange', { low: fmtNum(found.lowKg), high: fmtNum(found.highKg) })}</p>
              )}
              {found.duplicates.length > 0 && (
                <p className="num">{tb('previewDuplicates', { n: found.duplicates.length, dates: found.duplicates.map((d) => fmtDate(d, 'short')).join(', ') })}</p>
              )}
              {found.skipped > 0 && <p className="num">{tb('previewSkipped', { n: found.skipped })}</p>}
            </>
          }
        />
      )}
      {asking && (
        <ConfirmDialog
          title={tb('remove')}
          body={<p>{tb('removeAsk', { n: stamp?.dates.length ?? 0 })}</p>}
          confirmLabel={tb('removeYes')}
          cancelLabel={tb('cancel')}
          destructive
          onCancel={() => setAsking(false)}
          onConfirm={() =>
            void removeImport().then(() => {
              setAsking(false);
              toast(tb('removed'));
            })
          }
        />
      )}
    </div>
  );
}
