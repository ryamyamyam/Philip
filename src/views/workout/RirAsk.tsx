/**
 * Story 25 (PB-4.12): "How many more clean reps did you have?" on the last work set of an exercise. One
 * tap logs his RIR (0–5, 5 = five or more); tapping another number changes it (Story 29: a second tap no
 * longer clears it, so a stray tap can't undo a rating). Lazy: the workout chunk stays inside its budget.
 * Story 29 (D-052, item 1): also used at Finish and in the cycle briefing, with `label` naming the set.
 */
import { t25 } from '../../i18n/s25';
import { t31 } from '../../i18n/s31';
import { PB_STRENGTH } from '../../lib/playbook/rules';

/**
 * Story 31 (OBS-7402B7): the tapped number now looks tapped (the chips share the one slate face, so the old
 * selected style was invisible), with a line saying what was logged. `ordered` = the set's ordered RIR: a logged
 * number `PB_STRENGTH.slipRirGap` or more harder reads as a possible slip and says so.
 */
export default function RirAsk({ rir, onPick, label, ordered, decides }: { rir: number | undefined | null; onPick: (rir: number) => void; label?: string; ordered?: number; decides?: boolean }) {
  const name = label ?? t25('rir.ask');
  return (
    <div className="set-rir" role="radiogroup" aria-label={name} data-testid="rir-ask">
      <span className="small">{name}</span>
      {/* Story 31.2: the rated set decides the next training max; say so, so it gets answered. */}
      {decides && typeof rir !== 'number' && <span className="small subtle">{t31('rir.decides')}</span>}
      <div className="checkin-flags">
        {[0, 1, 2, 3, 4, 5].map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={rir === v}
            aria-label={v === 5 ? t25('rir.five') : t25('rir.n', { n: v })}
            className="btn btn-sm btn-secondary num set-rir-n"
            onClick={() => onPick(v)}
          >
            {v === 5 ? '5+' : v}
          </button>
        ))}
      </div>
      {typeof rir === 'number' && (
        <span className="small set-rir-logged" role="status">
          {rir >= 5 ? t31('rir.loggedFive') : rir === 0 ? t31('rir.loggedNone') : t31('rir.logged', { n: rir })}
          {ordered !== undefined && ordered - rir >= PB_STRENGTH.slipRirGap ? ` ${t31('rir.slip')}` : ''}
        </span>
      )}
    </div>
  );
}
