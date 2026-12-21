/**
 * Story 25 (PB-4.12): "How many more clean reps did you have?" on the last work set of an exercise.
 * Lazy: the workout chunk stays inside its budget.
 * Story 29 (D-052, item 1): also used at Finish and in the cycle briefing, with `label` naming the set.
 * Story 33 (OBS-31490F): the six chips are gone. Naming a number outright is the part he can't do ("it's
 * like asking me how much something weighs just by looking at it"), so the same answer is reached one
 * yes/no at a time: one more? and two more? The stored value is unchanged, so everything downstream
 * (e1RM, hard sets, the training-max step) reads exactly what it did before.
 */
import { useState } from 'react';
import { t25 } from '../../i18n/s25';
import { t31 } from '../../i18n/s31';
import { t33r } from '../../i18n/s33rir';
import { PB_STRENGTH } from '../../lib/playbook/rules';

/** The last rung: answering yes here logs "5 or more". */
const TOP = 5;

/**
 * Story 31 (OBS-7402B7): the answer is read back in a line saying what was logged. `ordered` = the set's
 * ordered RIR: a logged number `PB_STRENGTH.slipRirGap` or more harder reads as a possible slip and says so.
 */
export default function RirAsk({ rir, onPick, label, ordered, decides }: { rir: number | undefined | null; onPick: (rir: number) => void; label?: string; ordered?: number; decides?: boolean }) {
  const name = label ?? t25('rir.ask');
  const [step, setStep] = useState(1);
  const [redo, setRedo] = useState(false);
  const answered = typeof rir === 'number' && !redo;
  const question = step === 1 ? t33r('ladder.q1') : step >= TOP ? t33r('ladder.q5') : t33r('ladder.qn', { n: step });
  const answer = (v: number) => {
    setRedo(false);
    setStep(1);
    onPick(v);
  };
  return (
    <div className="set-rir" role="group" aria-label={name} data-testid="rir-ask">
      <span className="small">{name}</span>
      {/* Story 31.2: the rated set decides the next training max; say so, so it gets answered. */}
      {decides && typeof rir !== 'number' && <span className="small subtle">{t31('rir.decides')}</span>}
      {!answered && (
        <>
          <span className="small set-rir-q" data-testid="rir-question">
            {question}
          </span>
          <div className="checkin-flags">
            <button type="button" className="btn btn-sm btn-secondary set-rir-n" data-testid="rir-yes" onClick={() => (step >= TOP ? answer(TOP) : setStep(step + 1))}>
              {t33r('ladder.yes')}
            </button>
            <button type="button" className="btn btn-sm btn-secondary set-rir-n" data-testid="rir-no" onClick={() => answer(step - 1)}>
              {t33r('ladder.no')}
            </button>
          </div>
        </>
      )}
      {typeof rir === 'number' && !redo && (
        <span className="small set-rir-logged" role="status">
          {rir >= TOP ? t31('rir.loggedFive') : rir === 0 ? t31('rir.loggedNone') : t31('rir.logged', { n: rir })}
          {ordered !== undefined && ordered - rir >= PB_STRENGTH.slipRirGap ? ` ${t31('rir.slip')}` : ''}
        </span>
      )}
      {answered && (
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          data-testid="rir-change"
          onClick={() => {
            setStep(1);
            setRedo(true);
          }}
        >
          {t33r('ladder.change')}
        </button>
      )}
    </div>
  );
}
