import { useState } from 'react';
import { useCloudPaired } from '../../hooks/useCoach';
import { useMeta } from '../../hooks/useData';
import { fmtDate, fmtNum } from '../../lib/format';
import { META } from '../../db/repo';
import { cloudUrl } from '../../services/coachCloud';
import { ts } from './internal/i18n';
import { pullScale, SCALE_SYNC_KEY, type ScaleStamp } from './pull';
import { savedText } from './ScaleWatcher';

type Note = { text: string; error?: boolean } | null;

/**
 * 0.42.6 (D-069): Settings › Your data › Scale from Apple Health. Shows what the iPhone Shortcut needs
 * (the address, and the pairing token, copied but never shown), the last reading that arrived, and a
 * button to look right now. The Shortcut itself is built on the phone (docs/SCALE_SHORTCUT.md).
 */
export default function ScaleSettings() {
  const paired = useCloudPaired();
  const stamp = useMeta<ScaleStamp>(SCALE_SYNC_KEY);
  // Read ahead of the tap: Safari only lets a copy through while the tap is still being handled.
  const token = useMeta<string>(META.coachCloudToken);
  const [note, setNote] = useState<Note>(null);
  const [busy, setBusy] = useState(false);
  const url = cloudUrl();
  const address = url ? `${url}/scale` : null;

  const copy = async (text: string | null) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setNote({ text: ts('copied') });
    } catch {
      setNote({ text: ts('copyFailed'), error: true });
    }
  };

  const check = async () => {
    setBusy(true);
    const r = await pullScale();
    setBusy(false);
    if (r.status === 'ok') setNote({ text: savedText(r.written) ?? ts('nothing') });
    else setNote({ text: ts(r.status === 'notPaired' ? 'needsCloud' : r.status === 'network' ? 'unreachable' : r.status), error: true });
  };

  return (
    <section className="stack-sm" aria-labelledby="scale-h" data-testid="scale-settings">
      <h4 id="scale-h">{ts('title')}</h4>
      <p className="small">{ts('hint')}</p>
      <p className="small muted">{ts('only')}</p>
      {!address ? (
        <p className="small muted">{ts('none')}</p>
      ) : !paired ? (
        <p className="small muted">{ts('needsCloud')}</p>
      ) : (
        <>
          <p className="small num" role="status">
            {stamp
              ? stamp.bodyFatPct != null
                ? ts('lastBf', { date: fmtDate(stamp.date), kg: fmtNum(stamp.weightKg), bf: fmtNum(stamp.bodyFatPct) })
                : ts('last', { date: fmtDate(stamp.date), kg: fmtNum(stamp.weightKg) })
              : ts('never')}
          </p>
          <p className="small">
            {ts('address')}: <span className="num">{address}</span>
          </p>
          <button type="button" className="btn btn-ghost btn-block" onClick={() => void copy(address)}>
            {ts('copyAddress')}
          </button>
          <button type="button" className="btn btn-ghost btn-block" onClick={() => void copy(typeof token === 'string' ? token.trim() : null)}>
            {ts('copyToken')}
          </button>
          <button type="button" className="btn btn-block" disabled={busy} onClick={() => void check()}>
            {busy ? ts('checking') : ts('check')}
          </button>
        </>
      )}
      {note && (
        <p className={note.error ? 'small field-error' : 'small'} role={note.error ? 'alert' : 'status'}>
          {note.text}
        </p>
      )}
    </section>
  );
}
