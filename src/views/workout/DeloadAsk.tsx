import { useState } from 'react';
import { DialogBar } from '../../components/DialogBar';
import { GymCharacter } from '../../components/GymCharacter';
import { useToast } from '../../components/Toast';
import { answerDeload, undoDeloadSkip } from '../../db/deloadRepo';
import { t, type StringKey } from '../../i18n';
import { t20 } from '../../i18n/s20';
import { fmtDate } from '../../lib/format';
import type { DeloadQuestion } from '../../lib/training/deload';
import { LIFTS, type LiftId } from '../../lib/training/program';

const LIFT_KEY: Record<LiftId, StringKey> = { squat: 'exercise.squat', bench: 'exercise.bench', rdl: 'exercise.rdl', ohp: 'exercise.ohp' };
const names = (l: readonly LiftId[]) => {
  const n = l.map((x) => t(LIFT_KEY[x]));
  return n.length > 1 ? `${n.slice(0, -1).join(', ')}${t20('deload.and')}${n.at(-1)}` : (n[0] ?? '');
};

/** What Skip does to the training maxes (PB-9.2). */
export function stepLine(up: readonly LiftId[]): string {
  if (up.length === LIFTS.length) return t20('deload.stepAll');
  if (up.length === 0) return t20('deload.stepNone');
  return t20('deload.stepSome', { up: names(up), same: names(LIFTS.filter((l) => !up.includes(l))) });
}

/**
 * Story 20 (D-043, PB-9.2): before the deload, after a break that already did its job. Skip (Philip's
 * pick) closes the deload and opens the next cycle's briefing; Keep leaves the plan as it is. 24 h Undo.
 */
export default function DeloadAsk({ q, cycle }: { q: DeloadQuestion; cycle: number }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const answer = async (choice: 'skip' | 'keep') => {
    if (busy) return;
    setBusy(true);
    const call = await answerDeload(choice).catch(() => null);
    setBusy(false);
    if (!call) {
      setError(t20('deload.failed'));
      return;
    }
    if (choice === 'skip') {
      toast(t20('deload.skipped'), { label: t20('deload.undo'), run: () => void undoDeloadSkip(cycle).then((ok) => ok && toast(t20('deload.undone'))) });
    } else toast(t20('deload.kept'));
  };
  return (
    <DialogBar speaker={t('coach.speaker')} portrait={<GymCharacter pose="point-up" framing="bust" scale={2} className="pm-dialog-portrait" />}>
      <span className="stack-sm" data-testid="deload-ask">
        <span>{t20('deload.ask', { date: fmtDate(q.deloadDate, 'short'), n: q.days, end: fmtDate(q.since, 'short') })}</span>
        <span className="small">{stepLine(q.stepLifts)}</span>
        <span className="stack-sm">
          <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => void answer('skip')}>
            {t20('deload.skip')} · {t20('deload.pick')}
          </button>
          <button type="button" className="btn btn-sm btn-ghost" disabled={busy} onClick={() => void answer('keep')}>
            {t20('deload.keep')}
          </button>
        </span>
        <span className="small muted">{t20('deload.basis')}</span>
        {error && (
          <span className="small" role="alert">
            {error}
          </span>
        )}
      </span>
    </DialogBar>
  );
}

/** On the cycle briefing right after a skip: Undo while the next cycle hasn't started (24 h). */
export function DeloadUndo({ cycle }: { cycle: number }) {
  const toast = useToast();
  return (
    <p className="small row-wrap" data-testid="deload-undo">
      <span>{t20('deload.undoLine')}</span>
      <button type="button" className="btn btn-sm btn-ghost" onClick={() => void undoDeloadSkip(cycle).then((ok) => ok && toast(t20('deload.undone')))}>
        {t20('deload.undo')}
      </button>
    </p>
  );
}
