/**
 * Story 32 (PB-5.8, D-055): "How long do you have?" on the workout start screen. Full plan, 30/45/60/90
 * minutes at his pace, or "Low battery". The preview and Start use the fitted plan.
 */
import { PB_FIT } from '../../lib/playbook/rules';
import type { FitChoice, Fitted } from './fit';
import { realMinutes, type Pace } from './pace';
import { tf } from './internal/i18n';

export function TimeFitPicker({
  value,
  onChange,
  estMinutes,
  pace,
  fitted,
  name,
}: {
  value: FitChoice | null;
  onChange: (c: FitChoice | null) => void;
  /** Philip's estimate for the full plan (his model, before pace). */
  estMinutes: number;
  pace: Pace;
  fitted: Fitted | null;
  name: (exerciseId: string) => string;
}) {
  const full = realMinutes(estMinutes, pace);
  const key = (c: FitChoice | null) => (c === null ? 'full' : c.low ? 'low' : String(c.minutes));
  const current = key(value);
  // Only the lengths shorter than the full plan are worth offering.
  const options: (FitChoice | null)[] = [null, ...PB_FIT.choices.filter((m) => m < full).map((m) => ({ minutes: m })), { minutes: PB_FIT.lowBatteryMin, low: true }];
  return (
    <section className="card stack-sm" aria-labelledby="fit-h" data-testid="time-fit">
      <h2 id="fit-h">{tf('title')}</h2>
      <p className="small">{tf('nudge')}</p>
      <div className="segmented" role="radiogroup" aria-label={tf('title')}>
        {options.map((c) => (
          <button key={key(c)} type="button" role="radio" aria-checked={current === key(c)} onClick={() => onChange(c)}>
            {c === null ? tf('full') : c.low ? tf('low') : tf('minutes', { n: c.minutes })}
          </button>
        ))}
      </div>
      <p className="small num" data-testid="fit-line">
        {value === null
          ? pace.sessions
            ? tf('pace', { n: full, k: pace.sessions, pct: Math.round(pace.factor * 100) })
            : tf('paceNew', { n: full })
          : fitted?.over
            ? tf('over', { n: fitted.minutes })
            : value.low
              ? tf('lowLine', { n: fitted?.minutes ?? PB_FIT.lowBatteryMin })
              : tf('fits', { n: fitted?.minutes ?? value.minutes })}
      </p>
      {value !== null && fitted && fitted.dropped.length > 0 && <p className="small muted">{tf('dropped', { list: fitted.dropped.map(name).join(', ') })}</p>}
      {value !== null && fitted && fitted.cut.length > 0 && <p className="small muted">{tf('cut', { sets: PB_FIT.minAccSets, list: fitted.cut.map(name).join(', ') })}</p>}
    </section>
  );
}
