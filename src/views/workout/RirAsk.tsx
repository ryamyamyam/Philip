/**
 * Story 25 (PB-4.12): "How many more clean reps did you have?" on the last work set of an exercise. One
 * tap logs his RIR (0–5, 5 = five or more); a second tap on the same number clears it. Lazy: the workout
 * chunk stays inside its budget.
 */
import { t25 } from '../../i18n/s25';

export default function RirAsk({ rir, onPick }: { rir: number | undefined; onPick: (rir: number | undefined) => void }) {
  return (
    <div className="set-rir" role="radiogroup" aria-label={t25('rir.ask')} data-testid="rir-ask">
      <span className="small">{t25('rir.ask')}</span>
      <div className="checkin-flags">
        {[0, 1, 2, 3, 4, 5].map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={rir === v}
            aria-label={v === 5 ? t25('rir.five') : t25('rir.n', { n: v })}
            className="btn btn-sm btn-secondary num set-rir-n"
            onClick={() => onPick(rir === v ? undefined : v)}
          >
            {v === 5 ? '5+' : v}
          </button>
        ))}
      </div>
    </div>
  );
}
