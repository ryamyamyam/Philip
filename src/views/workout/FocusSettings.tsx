import { useDeferredValue, useMemo, useState } from 'react';
import { Meter } from '../../components/Meter';
import { sessionRest } from '../../lib/training/restActual';
import { t37 } from '../../i18n/s37';
import { useToast } from '../../components/Toast';
import { applyAvailability } from '../../db/availabilityRepo';
import { saveFocus } from '../../db/focusRepo';
import type { CycleRecord, TrainingProgram, WorkoutSession } from '../../db/types';
import { t } from '../../i18n';
import { t20, type S20Key } from '../../i18n/s20';
import { t21 } from '../../i18n/s21';
import { PB_FOCUS } from '../../lib/playbook/rules';
import { focusStart, hardWeek, planFocus, rangeStatus, settingFor, suggestFor, weeklyShortfall, type BlockPlan, type Suggestion } from '../../lib/training/focus';
import { t24 } from '../../i18n/s24';
import { todayYmd } from '../../lib/date';
import { allGrow, FOCUS_PLANNER, MUSCLES, type FocusLevel, type FocusLevels, type Muscle } from '../../lib/training/focusSlots';
import { blockForCycle, type Day, type Phase } from '../../lib/training/program';
import { trainingDaysOrDefault } from '../../lib/training/schedule';
import { SESSION_BUDGET_MIN } from '../../lib/training/session';
import type { ExerciseId } from '../../lib/training/exercises';
import { useAvailabilityResult } from '../goal/YourTime';
import { muscleName } from './focusCopy';
import '../../i18n/lazyEn';

const LEVELS: FocusLevel[] = ['more', 'grow', 'maintain'];
const DAYS: readonly Day[] = [1, 2, 3, 4];

/** Weekly numbers: per rotation × rotations a week, to a whole set (frequency to half a day). */
const wkSets = (b: BlockPlan, n: number) => Math.round(n * b.factor);
const wkDays = (b: BlockPlan, n: number) => Math.round(n * b.factor * 2) / 2;

/**
 * Story 20 (D-043, PB-4.9) + Story 21 (D-044): Settings › Training › Focus. Each muscle group on Grow more /
 * Grow / Maintain (default Grow = the menu as it is). Live: every tap re-plans. A time meter shows the
 * week's lifting minutes against days × minutes; the table counts sets per calendar week at his days a
 * week. When a Grow more muscle stays short, Philip says why and offers changes worked out by re-running
 * the planner (10 more minutes, one more day, a Grow muscle on Maintain); a tap changes the draft only.
 * Yes, confirm saves the focus (from the next program week) and any days or minutes change (never silent).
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
  const curDays = trainingDaysOrDefault(program.trainingDays).length;
  const curMin = program.availability?.strengthMin ?? SESSION_BUDGET_MIN;
  const [levels, setLevels] = useState<FocusLevels>(() => ({ ...(program.focus?.levels ?? {}) }));
  const [days, setDays] = useState(curDays);
  const [minutes, setMinutes] = useState(curMin);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cycle = cycles.find((c) => c.index === program.currentCycle) ?? null;
  const phase: Phase = cycle?.phase ?? 'maintain';
  const from = useMemo(() => focusStart(sessions, program.currentCycle), [sessions, program.currentCycle]);
  const block = blockForCycle(from.cycle);
  const timeChanged = days !== curDays || minutes !== curMin;
  const { result: availability, phase: availPhase, today } = useAvailabilityResult(program, { days, strength: minutes });

  // Re-plan on every change (the planner is synchronous; deferred so taps stay instant).
  const draft = useDeferredValue({ levels, days, minutes });
  const ctx = useMemo(() => ({ phase, choices, budgetMin: draft.minutes, daysPerWeek: draft.days }), [phase, choices, draft.minutes, draft.days]);
  const plan = useMemo(() => planFocus(draft.levels, ctx), [draft.levels, ctx]);
  const bp = plan.blocks.find((b) => b.block === block) ?? null;
  const suggestions = useMemo(() => (bp ? suggestFor(draft.levels, ctx, block, bp) : []), [draft.levels, ctx, block, bp]);

  const set = (m: Muscle, l: FocusLevel) => setLevels((x) => ({ ...x, [m]: l }));
  const take = (s: Suggestion) => {
    if (s.kind === 'minutes') setMinutes(s.to);
    else if (s.kind === 'days') setDays(s.to);
    else set(s.muscle, 'maintain');
  };

  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const clear = allGrow(levels);
    try {
      // Days and minutes first: the same change "Your time" makes (training days, calories follow).
      if (timeChanged && availability) await applyAvailability(availability, today, availPhase);
      const final = planFocus(levels, { phase, choices, budgetMin: minutes, daysPerWeek: days });
      await saveFocus(clear ? null : settingFor(final, from, Date.now()));
      toast(clear ? t20('focus.cleared') : t20('focus.saved', { w: from.week, c: from.cycle }));
      onClose();
    } catch {
      setError(t20('focus.failed'));
    } finally {
      setBusy(false);
    }
  };

  const used = bp ? Math.round((DAYS.reduce((n, d) => n + bp.after.minutes[d], 0) / DAYS.length) * days) : 0;
  const total = days * minutes;
  const shortList = bp ? (Object.entries(bp.short) as [Muscle, 'time' | 'cap'][]).filter(([m]) => (levels[m] ?? 'grow') === 'more') : [];

  return (
    <div className="stack-sm" data-testid="focus-settings">
      <p className="small">{t20('focus.hint')}</p>
      {program.focus?.replan && (
        <p className="small ex-corrected" role="note" data-testid="focus-replan">
          {t24((program.focus.planner ?? 1) < FOCUS_PLANNER ? 'focus.replanCount' : 'focus.replan')}
        </p>
      )}
      <RealPace sessions={sessions} budgetMin={minutes} />
      <HardSets sessions={sessions} />

      {/* Story 21: the time this week, live. */}
      {bp && (
        <div className="stack-xs focus-meter" data-testid="focus-meter">
          <p className="num">{t21('focus.meter', { days, min: minutes, used, total, free: Math.max(0, total - used) })}</p>
          <Meter label={t21('focus.meterAria')} value={used} max={total} mode="fill" valueText={t21('focus.meterValue', { used, total })} />
          <ul className="focus-days small num">
            {DAYS.map((d) => (
              <li key={d} className={bp.after.minutes[d] >= minutes ? 'focus-day-full' : undefined}>
                {t21('focus.dayLine', { d: t('plan.dayN', { n: d }), n: bp.after.exercises[d], min: bp.after.minutes[d], budget: minutes })}
                {bp.after.minutes[d] >= minutes && <span className="pm-pill">{t21('focus.full')}</span>}
              </li>
            ))}
          </ul>
          {timeChanged && <p className="small">{t21('focus.timeDraft', { days, min: minutes })}</p>}
        </div>
      )}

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

      {bp && (
        <div className="stack-sm" data-testid="focus-table">
          {allGrow(levels) ? (
            <p className="small">{t20('focus.noChange')}</p>
          ) : (
            <>
              <p className="small">{t21('focus.week', { b: block, n: days })}</p>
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
                      const sets = wkSets(bp, bp.after.sets[m]);
                      let st: string | null = rangeStatus(lv, sets, wkDays(bp, bp.after.days[m]));
                      // Story 21: chest on Maintain is "over" only through incline work when upper chest grows.
                      if (m === 'chest' && st === 'over' && (levels.upperChest ?? 'grow') !== 'maintain' && wkSets(bp, bp.after.sets.chest - bp.after.sets.upperChest) <= PB_FOCUS.maintain.max) st = 'covered';
                      const why = lv === 'more' ? bp.short[m] : undefined;
                      return (
                        <tr key={m} data-muscle={m}>
                          <th scope="row" className="focus-muscle">{muscleName(m)}</th>
                          <td>{wkSets(bp, bp.before.sets[m])}</td>
                          <td>
                            {sets}
                            <span className="small muted"> · {t20('focus.days', { n: wkDays(bp, bp.after.days[m]) })}</span>
                          </td>
                          <td className="focus-aim">
                            <span>{t20(`focus.aim.${lv}` as S20Key)}</span>
                            {st && <span className={`pm-pill focus-st-${st === 'covered' ? 'ok' : st}`}>{st === 'covered' ? t21('focus.covered') : t20(`focus.st.${st}` as S20Key)}</span>}
                            {why && <span className="small muted">{t21(why === 'cap' ? 'focus.why.cap' : 'focus.why.time')}</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {shortList.length === 0 ? (
                <p className="small">{t21('focus.allFit', { budget: minutes })}</p>
              ) : (
                <div className="stack-xs" data-testid="focus-suggestions">
                  <p className="small">{t21('focus.shortLine', { list: shortList.map(([m]) => muscleName(m)).join(', ') })}</p>
                  {suggestions.map((s) => (
                    <button key={suggestionKey(s)} type="button" className="btn btn-block focus-suggestion" onClick={() => take(s)}>
                      {suggestionText(s, levels)}
                    </button>
                  ))}
                  {suggestions.length === 0 && <p className="small muted">{t21('focus.noSuggestion')}</p>}
                </div>
              )}
              <p className="small">{t20('focus.from', { w: from.week, c: from.cycle })}</p>
              <p className="small muted">{t21('focus.rule')}</p>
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
    </div>
  );
}

const suggestionKey = (s: Suggestion) => (s.kind === 'maintain' ? `m-${s.muscle}` : `${s.kind}-${s.to}`);

/** "+10 min a session (70): Upper chest 15, Shoulders 14. All on target." */
function suggestionText(s: Suggestion, levels: FocusLevels): string {
  const lv = s.kind === 'maintain' ? { ...levels, [s.muscle]: 'maintain' as const } : levels;
  const more = MUSCLES.filter((m) => lv[m] === 'more');
  const result = more.map((m) => `${muscleName(m)} ${wkSets(s.plan, s.plan.after.sets[m])}`).join(', ');
  const tail = weeklyShortfall(lv, s.plan) <= 0 ? t21('focus.sug.allOk') : '';
  const head =
    s.kind === 'minutes'
      ? t21('focus.sug.minutes', { to: s.to })
      : s.kind === 'days'
        ? t21('focus.sug.days', { to: s.to })
        : t21('focus.sug.maintain', { m: muscleName(s.muscle) });
  return [`${head}: ${result}.`, tail].filter(Boolean).join(' ');
}

/** Story 24 (PB-4.10): last 7 days, hard sets vs sets done, per muscle. */
function HardSets({ sessions }: { sessions: readonly WorkoutSession[] }) {
  const week = useMemo(() => hardWeek(sessions, todayYmd()), [sessions]);
  const rows = MUSCLES.filter((m) => week[m]);
  if (!rows.length) return null;
  return (
    <details className="stack-xs" data-testid="focus-hard">
      <summary className="small">{t24('focus.hardTitle')}</summary>
      <ul className="small num">
        {rows.map((m) => (
          <li key={m}>
            {muscleName(m)}: {t24('focus.hardLine', { hard: week[m]!.hard, done: week[m]!.done })}
          </li>
        ))}
      </ul>
      <p className="small muted">{t24('focus.hardNote')}</p>
    </details>
  );
}

/**
 * Story 37 (PB-5.9): what a day really takes, beside the budget he is setting. Read-only on purpose — the
 * menu is still sized for the ordered rest, and feeding his measured pace into the time model is its own
 * story. Saying nothing while his sessions run half as long again as the budget is what made the promise
 * ring hollow.
 */
function RealPace({ sessions, budgetMin }: { sessions: readonly WorkoutSession[]; budgetMin: number }) {
  const spans = sessions
    .filter((s) => s.status === 'done')
    .map((s) => sessionRest(s))
    .filter((r) => r.stamped > 1 && r.spanSec !== null)
    .map((r) => r.spanSec!);
  if (spans.length === 0) return null;
  const real = Math.round([...spans].sort((a, b) => a - b)[spans.length >> 1]! / 60);
  const over = Math.round(((real - budgetMin) / budgetMin) * 100);
  return (
    <section className="stack-xs" data-testid="real-pace">
      <p className="small num">{t37('pace.gap', { budget: budgetMin, n: spans.length, real: `${real} min` })}</p>
      <p className="small muted num">{over > 5 ? t37('pace.over', { pct: over, budget: budgetMin }) : t37('pace.under')}</p>
    </section>
  );
}
