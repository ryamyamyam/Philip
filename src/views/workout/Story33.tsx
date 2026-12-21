/**
 * Story 33 panels that only appear once something has happened, kept in their own lazy chunk so the
 * workout screen stays inside its budget (D-030), the way Story 24's lines are:
 * - OBS-098875: a logged weight that isn't the ordered one, offered to the sets still to come.
 * - OBS-31490F: what the PB-4.14 calibration set measured about his reps-in-reserve gauge.
 */
import type { WorkoutSession } from '../../db/types';
import type { LiftId } from '../../lib/training/program';
import { t, type StringKey } from '../../i18n';
import { t33 } from '../../i18n/s33';
import { biasVerdict, testGap, testedExercise } from '../../lib/training/rirGap';

export function CarryAsk({ kg, ordered, onYes, onNo }: { kg: string; ordered: string; onYes: () => void; onNo: () => void }) {
  return (
    <div className="ex-corrected" role="note" data-testid="carry-ask">
      <p className="small">{t33('carry.ask', { w: kg, ordered })}</p>
      <div className="ex-actions">
        <button type="button" className="btn btn-sm btn-secondary" onClick={onYes}>
          {t33('carry.yes', { w: kg })}
        </button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={onNo}>
          {t33('carry.no')}
        </button>
      </div>
    </div>
  );
}

/**
 * PB-4.14: he can't picture how many clean reps he has left, so this is the one place he is told, from
 * his own test set rather than a rule of thumb. Computed locally; no AI needed to read two numbers.
 */
export function RirBiasLine({ session, lift, liftKey }: { session: WorkoutSession; lift: LiftId; liftKey: Readonly<Record<LiftId, StringKey>> }) {
  const ex = testedExercise(session);
  const gap = ex ? testGap(ex) : null;
  if (!gap) return null;
  const verdict = biasVerdict(gap);
  const key = liftKey[lift];
  const name = key ? t(key) : '';
  return (
    <p className="small" data-testid="rir-bias">
      {verdict === 'close' ? t33('bias.close', { lift: name }) : t33(verdict === 'under' ? 'bias.under' : 'bias.over', { lift: name, n: Math.abs(gap.diff) })}
    </p>
  );
}
