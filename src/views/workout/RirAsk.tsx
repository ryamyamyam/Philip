/**
 * Story 25 (PB-4.12): "How many more clean reps did you have?" on the last work set of an exercise. One
 * tap logs his RIR (0–5, 5 = five or more); tapping another number changes it (Story 29: a second tap no
 * longer clears it, so a stray tap can't undo a rating). Lazy: the workout chunk stays inside its budget.
 * Story 29 (D-052, item 1): also used at Finish and in the cycle briefing, with `label` naming the set.
 */
import { t25 } from '../../i18n/s25';

export default function RirAsk({ rir, onPick, label }: { rir: number | undefined | null; onPick: (rir: number) => void; label?: string }) {
  const name = label ?? t25('rir.ask');
  return (
    <div className="set-rir" role="radiogroup" aria-label={name} data-testid="rir-ask">
      <span className="small">{name}</span>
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
    </div>
  );
}
