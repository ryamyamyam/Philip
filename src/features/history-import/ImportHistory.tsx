/**
 * Story 32 (D-055): Settings › Backup › Import past training. Pick a CSV → preview (workouts, sets, dates,
 * tested 1RMs, names kept as they are) → Yes, import. Remove takes it all out again. Lazy chunk.
 */
import { useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Icon } from '../../components/Icon';
import { useToast } from '../../components/Toast';
import { fmtDate } from '../../lib/format';
import { fmtIn } from '../../views/workout/units';
import { t } from '../../i18n';
import { LIFT_KEY } from '../../views/workout/session/shared';
import type { ImportedHistory } from '../../db/types';
import { HistoryCsvError, parseHistoryCsv } from './parse';
import { removeHistory, saveHistory, useHistory } from './store';
import { summarize } from './summary';
import { th } from './internal/i18n';

export default function ImportHistory({ unit }: { unit: 'kg' | 'lb' }) {
  const current = useHistory();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ history: ImportedHistory; skipped: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  const onFile = async (file: File | undefined) => {
    setError(null);
    if (!file) return;
    try {
      const text = await file.text();
      setPending(parseHistoryCsv(text, file.name, Date.now()));
    } catch (e) {
      setError(e instanceof HistoryCsvError ? th(e.code === 'empty' ? 'errEmpty' : 'errHeader') : th('errRead'));
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  const cur = current ? summarize(current) : null;
  const sum = pending ? summarize(pending.history) : null;
  return (
    <div className="stack-sm" data-testid="history-import">
      <h4>{th('title')}</h4>
      <p className="small muted">{th('hint')}</p>
      {cur && cur.from && cur.to && (
        <p className="small num">{th('current', { sessions: cur.sessions, from: fmtDate(cur.from, 'short'), to: fmtDate(cur.to, 'short'), file: current?.source ?? '' })}</p>
      )}
      <label className="btn btn-secondary btn-block">
        <Icon name="upload" /> {th('pick')}
        <input ref={fileRef} type="file" accept="text/csv,.csv" className="visually-hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
      </label>
      {current && (
        <button type="button" className="btn btn-ghost btn-block" onClick={() => setAsking(true)}>
          {th('remove')}
        </button>
      )}
      {error && (
        <div className="banner banner-danger" role="alert">
          <Icon name="warning" />
          <span>{error}</span>
        </div>
      )}
      {pending && sum && (
        <ConfirmDialog
          title={th('previewTitle', { file: pending.history.source })}
          confirmLabel={th('confirm')}
          cancelLabel={th('cancel')}
          onCancel={() => setPending(null)}
          onConfirm={() =>
            void saveHistory(pending.history).then(() => {
              setPending(null);
              toast(th('saved'));
            })
          }
          body={
            <>
              <p className="num">{th('previewLine', { sessions: sum.sessions, sets: sum.sets, from: sum.from ? fmtDate(sum.from, 'short') : '-', to: sum.to ? fmtDate(sum.to, 'short') : '-' })}</p>
              {pending.history.prs.length > 0 && (
                <p className="num">{th('previewPrs', { list: pending.history.prs.map((p) => `${t(LIFT_KEY[p.lift])} ${fmtIn(p.kg, unit)} (${fmtDate(p.date, 'short')})`).join(', ') })}</p>
              )}
              {sum.unmapped.length > 0 && (
                <p>{th('previewUnmapped', { n: sum.unmapped.length, list: sum.unmapped.slice(0, 12).map((u) => u.name).join(', ') + (sum.unmapped.length > 12 ? ', …' : '') })}</p>
              )}
              {pending.skipped > 0 && <p>{th('previewSkipped', { n: pending.skipped })}</p>}
              {current && <p>{th('replaceNote')}</p>}
            </>
          }
        />
      )}
      {asking && (
        <ConfirmDialog
          title={th('remove')}
          body={<p>{th('removeAsk')}</p>}
          confirmLabel={th('removeYes')}
          destructive
          onCancel={() => setAsking(false)}
          onConfirm={() =>
            void removeHistory().then(() => {
              setAsking(false);
              toast(th('removed'));
            })
          }
        />
      )}
    </div>
  );
}
