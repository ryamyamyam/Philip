import { useMemo, useState } from 'react';
import { useToast } from '../../components/Toast';
import { saveFocus } from '../../db/focusRepo';
import type { CycleRecord, TrainingProgram, WorkoutSession } from '../../db/types';
import { t } from '../../i18n';
import { t20, type S20Key } from '../../i18n/s20';
import { focusStart, planFocus, rangeStatus, settingFor, type FocusPlan } from '../../lib/training/focus';
import { allGrow, MUSCLES, type FocusLevel, type FocusLevels } from '../../lib/training/focusSlots';
import { blockForCycle, type Phase } from '../../lib/training/program';
import { SESSION_BUDGET_MIN } from '../../lib/training/session';
import type { ExerciseId } from '../../lib/training/exercises';
import { muscleName } from './focusCopy';

const LEVELS: FocusLevel[] = ['more', 'grow', 'maintain'];

/**
 * Story 20 (D-043, PB-4.9): Settings › Training › Focus. Each muscle group on Grow more / Grow / Maintain
 * (default Grow = the menu as it is). Preview shows each muscle's weekly sets before and after and any day
 * over the session budget; Yes, confirm saves it from the next program week (never silent).
 */
export default function FocusSettings({
  program,
  cycles,
  sessions,
  choices,
  onClose,
}: {
  program: TrainingProgram;
  cycles: readonly CycleRecord[];
  sessions: readonly WorkoutSession[];
  choices: Readonly<Record<string, ExerciseId>>;
  onClose: () => void;
}) {
  const toast = useToast();
  const [levels, setLevels] = useState<FocusLevels>(() => ({ ...(program.focus?.levels ?? {}) }));
  const [preview, setPreview] = useState<FocusPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cycle = cycles.find((c) => c.index === program.currentCycle) ?? null;
  const phase: Phase = cycle?.phase ?? 'maintain';
  const budget = program.availability?.strengthMin ?? SESSION_BUDGET_MIN;
  const from = useMemo(() => focusStart(sessions, program.currentCycle), [sessions, program.currentCycle]);
  const block = blockForCycle(from.cycle);

  const set = (m: (typeof MUSCLES)[number], l: FocusLevel) => {
    setLevels((x) => ({ ...x, [m]: l }));
    setPreview(null);
  };
  const run = () => setPreview(planFocus(levels, { phase, choices, budgetMin: budget }));

  const confirm = async () => {
    if (!preview || busy) return;
    setBusy(true);
    setError(null);
    const clear = allGrow(levels);
    try {
      await saveFocus(clear ? null : settingFor(preview, from, Date.now()));
      toast(clear ? t20('focus.cleared') : t20('focus.saved', { w: from.week, c: from.cycle }));
      onClose();
    } catch {
      setError(t20('focus.failed'));
    } finally {
      setBusy(false);
    }
  };

  const bp = preview?.blocks.find((b) => b.block === block) ?? null;
  const short = bp ? MUSCLES.filter((m) => (levels[m] ?? 'grow') === 'more' && rangeStatus('more', bp.after.sets[m], bp.after.days[m]) === 'short') : [];
  const over = bp ? ([1, 2, 3, 4] as const).filter((d) => bp.after.minutes[d] > budget) : [];

  return (
    <div className="stack-sm" data-testid="focus-settings">
      <p className="small">{t20('focus.hint')}</p>
      {MUSCLES.map((m) => (
        <fieldset key={m} className="stack-sm focus-row">
          <legend className="field-label">{muscleName(m)}</legend>
          <div className="segmented segmented-sm" role="radiogroup" aria-label={muscleName(m)}>
            {LEVELS.map((l) => (
              <button key={l} type="button" role="radio" aria-checked={(levels[m] ?? 'grow') === l} onClick={() => set(m, l)}>
                {t20(`focus.level.${l}` as S20Key)}
              </button>
            ))}
          </div>
        </fieldset>
      ))}
      {!preview && (
        <button type="button" className="btn btn-block" onClick={run} data-testid="focus-preview">
          {t20('focus.preview')}
        </button>
      )}
      {preview && bp && (
        <div className="stack-sm" data-testid="focus-table">
          {allGrow(levels) ? (
            <p className="small">{t20('focus.noChange')}</p>
          ) : (
            <>
              <p className="small">{t20('focus.week', { b: block })}</p>
              <div className="est-scroll" role="region" aria-label={t20('focus.title')} tabIndex={0}>
                <table className="est-table focus-table num">
                  <thead>
                    <tr>
                      <th scope="col">{t20('focus.col.muscle')}</th>
                      <th scope="col">{t20('focus.col.now')}</th>
                      <th scope="col">{t20('focus.col.after')}</th>
                      <th scope="col">{t20('focus.col.aim')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {MUSCLES.map((m) => {
                      const lv = levels[m] ?? 'grow';
                      const st = rangeStatus(lv, bp.after.sets[m], bp.after.days[m]);
                      return (
                        <tr key={m} data-muscle={m}>
                          <th scope="row" className="focus-muscle">{muscleName(m)}</th>
                          <td>{bp.before.sets[m]}</td>
                          <td>
                            {bp.after.sets[m]}
                            <span className="small muted"> · {t20('focus.days', { n: bp.after.days[m] })}</span>
                          </td>
                          <td className="focus-aim">
                            <span>{t20(`focus.aim.${lv}` as S20Key)}</span>
                            {st && <span className={`pm-pill focus-st-${st}`}>{t20(`focus.st.${st}` as S20Key)}</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {over.length ? (
                over.map((d) => (
                  <p key={d} className="small" role="alert">
                    {t20('focus.over', { d: t('plan.dayN', { n: d }), min: bp.after.minutes[d], budget })}
                  </p>
                ))
              ) : (
                <p className="small">{t20('focus.fits', { budget })}</p>
              )}
              {short.length > 0 && <p className="small">{t20('focus.short', { list: short.map(muscleName).join(', ') })}</p>}
              <p className="small">{t20('focus.from', { w: from.week, c: from.cycle })}</p>
              <p className="small muted">{t20('focus.rir')}</p>
              <p className="small muted">{t20('focus.swapsKept')}</p>
            </>
          )}
          {error && (
            <p className="small" role="alert">
              {error}
            </p>
          )}
          <div className="row-wrap">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void confirm()} data-testid="focus-confirm">
              {t20('focus.confirm')}
            </button>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              {t20('focus.cancel')}
            </button>
          </div>
        </div>
      )}
      {!preview && (
        <button type="button" className="btn btn-ghost btn-block" onClick={onClose}>
          {t20('focus.cancel')}
        </button>
      )}
    </div>
  );
}
