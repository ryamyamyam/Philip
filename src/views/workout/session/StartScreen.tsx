/** Story 30 (D-053): the workout start screen (preview, outlook, first-time calibration), moved out of SessionView.tsx. */
import { useMemo, useState, type ReactNode } from 'react';
import { DialogBar } from '../../../components/DialogBar';
import { GymCharacter } from '../../../components/GymCharacter';
import { Icon } from '../../../components/Icon';
import { SwapMore } from '../SwapMore';
import { t19 } from '../../../i18n/s19';
import { activeReentry, applyReentry } from '../../../lib/training/breaks';
import { addTm, saveWorkoutSession, setSlotChoice } from '../../../db/repo';
import { useProfile, useWeightEntries } from '../../../hooks/useData';
import { sessionLoadCheck } from '../../../lib/playbook/loadContext';
import { newId } from '../../../db/db';
import type { CycleRecord, TmRecord, TrainingProgram, WorkoutSession } from '../../../db/types';
import { defaultGymId } from '../../../lib/training/machines';
import { t, type StringKey } from '../../../i18n';
import { todayYmd } from '../../../lib/date';
import { parseDecimal } from '../../../lib/numbers';
import { exerciseFor, menuSlot, slotKey, type ExerciseId, type Slot } from '../../../lib/training/exercises';
import { DAY_LIFT, DELOAD_WEEK, effortOf, epley, tmFromOneRm, type LiftId } from '../../../lib/training/program';
import { nextSessionRef, tmsForCycle } from '../../../lib/training/progress';
import { buildSession, liftOutlook, SESSION_BUDGET_MIN, type PlannedSession } from '../../../lib/training/session';
import { createSession, dropOffsFor, lastSessionIdFor, lastSetsFor, splitPairs } from '../../../lib/training/sessionLog';
import { applyOrder } from '../../../lib/training/order';
import { CARDIO_MINUTES, plannedCardio } from '../../../lib/training/cardio';
import { startingWeight } from '../../../lib/training/cycleGoal';
import { StrengthStrip } from '../StrengthStrip';
import { UnitSwitch } from '../SetupView';
import { fmtIn, fromDisplay } from '../units';
import '../../../i18n/lazyEn';
import { LIFT_KEY, type Props } from './shared';
import { fitPlan, type FitChoice } from '../../../features/workout-help/fit';
import { personalPace, realMinutes } from '../../../features/workout-help/pace';
import { TimeFitPicker } from '../../../features/workout-help/TimeFitPicker';
import { PreviewHelp } from '../../../features/workout-help/WorkoutHelp';
import { plannedMuscle } from '../../../lib/training/focus';
import type { Muscle } from '../../../lib/training/focusSlots';

export function planFor(
  program: TrainingProgram,
  cycle: CycleRecord,
  sessions: readonly WorkoutSession[],
  tmHistory: readonly TmRecord[],
  choices: Readonly<Record<string, ExerciseId>>,
  week: 1 | 2 | 3 | 4,
  day: 1 | 2 | 3 | 4,
  bodyWeightKg: number | null = null,
): { plan: PlannedSession | null; missing: LiftId | null } {
  const tms = tmsForCycle(tmHistory, cycle.index);
  const lift = DAY_LIFT[day];
  if (tms[lift] === null) return { plan: null, missing: lift };
  // Story 19 (PB-9.1): the first sessions back from time away run lighter and shorter.
  const reentry = activeReentry(cycle.breaks, sessions, todayYmd());
  const withReentry = (p: PlannedSession): PlannedSession => (reentry ? { ...applyReentry(p, reentry, program.weightUnit), reentry: true } : p);
  return {
    plan: withReentry(buildSession({
      cycle: cycle.index,
      week,
      day,
      phase: cycle.phase,
      effort: effortOf(cycle),
      tms: { squat: tms.squat ?? 0, bench: tms.bench ?? 0, rdl: tms.rdl ?? 0, ohp: tms.ohp ?? 0 },
      choices,
      lastSets: (id) => lastSetsFor(sessions, id),
      dropOffs: (id) => dropOffsFor(sessions, id),
      bar: program.bar,
      weightUnit: program.weightUnit,
      restBonusSec: cycle.restBonusSec ?? 0,
      bodyWeightKg,
      ...(program.availability ? { budgetMin: program.availability.strengthMin } : {}),
      // Story 16 (PB-8.4): every accessory load passes the plausibility check.
      loadCheck: sessionLoadCheck(tms, bodyWeightKg, sessions, program.weightUnit, program.bar),
      // Story 7: a next-time order from an applied report, until the exercise is logged again.
      override: (id) => {
        const o = program.nextOverrides?.find((x) => x.exerciseId === id);
        return o && lastSessionIdFor(sessions, id) === o.afterSessionId ? o : null;
      },
    })),
    missing: null,
  };
}

/** Body weight for bodyweight-anchored starting estimates (Story 6 §6): same source rule as the briefing. */
export function useBodyWeightKg(): number | null {
  const profile = useProfile();
  const weights = useWeightEntries();
  return useMemo(() => startingWeight(weights ?? [], todayYmd(), profile?.weightKg ?? null)?.kg ?? null, [weights, profile?.weightKg]);
}

export function StartScreen({ program, cycle, sessions, tmHistory, choices }: Omit<Props, 'open'>) {
  const bodyWeightKg = useBodyWeightKg();
  // Story 31 (D-054): the top-left kg/lb switch decides the unit shown before the workout too.
  const unit = useProfile()?.unitPrefs.weight ?? program.weightUnit;
  // Story 32 (PB-5.8): "How long do you have?" at his own pace.
  const [fit, setFit] = useState<FitChoice | null>(null);
  const pace = useMemo(() => personalPace(sessions), [sessions]);
  const ref = nextSessionRef(sessions, cycle.index, program);
  const { plan, missing } = ref ? planFor(program, cycle, sessions, tmHistory, choices, ref.week, ref.day, bodyWeightKg) : { plan: null, missing: null };
  if (!ref) return <p>{t('session.cycleDone')}</p>;
  if (missing) return <Calibration lift={missing} cycle={cycle.index} unit={unit} />;
  if (!plan) return null;
  const at = { cycle: plan.cycle, week: plan.week };
  const muscleOfEx = (e: { slot: string; exerciseId: string }): Muscle | null => (e.slot === 'main' ? null : plannedMuscle(plan.day, e.slot, e.exerciseId, plan.block, at));
  const fitted = fit ? fitPlan(plan, fit, pace, (e) => { const m = muscleOfEx(e); return (m && program.focus?.levels[m]) || 'grow'; }) : null;
  const today = fitted?.plan ?? plan;
  // Story 12: his cardio minutes are a ceiling for the planned walk.
  const cardioPlan = program.availability ? Math.min(cycle.cardioMin ?? CARDIO_MINUTES[cycle.phase], program.availability.cardioMin) : (cycle.cardioMin ?? null);
  const opts = { split: splitPairs(sessions, cycle.index), cardioMin: cardioPlan, order: program.dayOrder?.[String(plan.day)] ?? null, speedUnit: program.treadmill?.scale ?? (program.weightUnit === 'lb' ? ('mph' as const) : ('kmh' as const)) };
  // Story 23: a new workout starts at his last gym (the chip can change it).
  const gymAt = defaultGymId(program);
  const start = () =>
    void saveWorkoutSession({
      ...createSession(today, newId(), todayYmd(), Date.now(), opts),
      ...(gymAt ? { gymId: gymAt } : {}),
      ...(fit && fitted ? { fit: { minutes: fitted.minutes, ...(fit.low ? { low: true as const } : {}) } } : {}),
    });
  const skipDay = () => {
    const s = createSession(plan, newId(), todayYmd(), Date.now(), opts);
    void saveWorkoutSession({ ...s, status: 'skipped', finishedAt: Date.now() });
  };
  const deload = plan.week === DELOAD_WEEK;
  return (
    <div className="stack">
      <DialogBar speaker={t('coach.speaker')} portrait={<GymCharacter pose={deload ? 'cross-smug' : 'point-down-smirk'} framing="bust" scale={2} className="pm-dialog-portrait" />}>
        {plan.reentry
          ? t19('away.reentryLine', { pct: Math.round((activeReentry(cycle.breaks, sessions, todayYmd())?.loadPct ?? 1) * 100) })
          : t(deload ? 'session.startDeload' : 'session.startLine', { lift: t(LIFT_KEY[plan.lift]), min: program.availability?.strengthMin ?? SESSION_BUDGET_MIN })}
      </DialogBar>
      <section className="card stack-sm" aria-labelledby="start-h">
        <h2 id="start-h">{t('home.workout.dayTitle', { day: plan.day, lift: t(LIFT_KEY[plan.lift]) })}</h2>
        <p className="num">
          {t('home.workout.blockLine', { block: plan.block, week: plan.week })} · {t('home.workout.minutes', { n: realMinutes(today.estMinutes, pace) })}
        </p>
        <ul className="start-list">
          {applyOrder(today.exercises, opts.order).map((e) => (
            <PreviewRow key={e.slot} e={e} day={plan.day} block={plan.block} choices={choices} help={<PreviewHelp sessions={sessions} exerciseId={e.exerciseId} name={t(`exercise.${e.exerciseId}` as StringKey)} muscle={muscleOfEx(e)} main={e.slot === 'main'} />} strip={<StrengthStrip exerciseId={e.exerciseId} prescription={e.prescription} sessions={sessions} date={todayYmd()} unit={unit} bodyWeightKg={bodyWeightKg} />} />
          ))}
          <li className="num">{t('cardio.preview', { n: plannedCardio(plan.phase, 'mph', cardioPlan).planMin, min: program.availability?.strengthMin ?? SESSION_BUDGET_MIN })}</li>
        </ul>
        <p className="small muted">{t('session.checkHint')}</p>
      </section>
      <TimeFitPicker value={fit} onChange={setFit} estMinutes={plan.estMinutes} pace={pace} fitted={fitted} name={(id) => t(`exercise.${id}` as StringKey)} />
      <Outlook program={program} cycle={cycle} tmHistory={tmHistory} lift={plan.lift} week={plan.week} />
      <button type="button" className="btn btn-primary btn-block" onClick={start}>
        {t('session.start')}
      </button>
      <button type="button" className="btn btn-ghost btn-block" onClick={skipDay}>
        {t('session.skipDay')}
      </button>
    </div>
  );
}

/**
 * One line of the day's preview. Accessories open Philip's approved swaps on tap (owner: "let me click
 * the item I don't have during the checking phase and swap it"). The pick sticks for that slot.
 */
export function PreviewRow({
  e,
  day,
  block,
  choices,
  strip,
  help,
}: {
  e: PlannedSession['exercises'][number];
  day: PlannedSession['day'];
  block: PlannedSession['block'];
  choices: Readonly<Record<string, ExerciseId>>;
  /** Story 16 (PB-8.3): last week / this week under the row. */
  strip?: ReactNode;
  /** Story 32: last time's "Didn't feel it here" fix and the pain line. */
  help?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const sets = t('session.sets', { n: e.prescription.filter((p) => p.kind !== 'warmup').length });
  const name = t(`exercise.${e.exerciseId}` as StringKey);
  if (e.slot === 'main') {
    return (
      <li className="num">
        <span className="pm-pill pm-pill-quiet">{t('session.slot.main')}</span> {name} · {sets}
        {help}
        {strip}
      </li>
    );
  }
  const slot = e.slot as Slot;
  const m = menuSlot(day, slot, block);
  const current = exerciseFor(day, slot, block, choices);
  return (
    <li className="num preview-row">
      <button type="button" className="preview-btn" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="pm-pill pm-pill-quiet">{e.slot}</span> {name} · {sets}
        <span className="preview-swap small">{t('session.swap')}</span>
      </button>
      {help}
      {strip}
      {open && (
        <div className="ex-swap" role="radiogroup" aria-label={t('session.swapTitle')}>
          {[m.pick, ...m.swaps].map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={current === id}
              className="btn btn-sm btn-secondary menu-option"
              onClick={() => {
                setOpen(false);
                void setSlotChoice(slotKey(day, slot, block), id);
              }}
            >
              {current === id && <Icon name="check" />} {t(`exercise.${id}` as StringKey)}
              {id === m.pick ? ` · ${t('session.philipsPick')}` : ''}
            </button>
          ))}
          <SwapMore
            day={day}
            slot={slot}
            block={block}
            current={current}
            radio
            onPick={(id) => {
              setOpen(false);
              void setSlotChoice(slotKey(day, slot, block), id);
            }}
          />
        </div>
      )}
    </li>
  );
}

/**
 * This lift's 4 weeks at a glance, and next cycle's first week if the top sets are hit
 * (owner feedback, Nov 5: "so I can feel how much I'll grow").
 */
export function Outlook({
  program,
  cycle,
  tmHistory,
  lift,
  week,
}: {
  program: TrainingProgram;
  cycle: CycleRecord;
  tmHistory: readonly TmRecord[];
  lift: LiftId;
  week: number;
}) {
  const profileUnit = useProfile()?.unitPrefs.weight;
  const tm = tmsForCycle(tmHistory, cycle.index)[lift];
  if (tm === null) return null;
  const o = liftOutlook(lift, tm, cycle.index, cycle.phase, program.bar, effortOf(cycle));
  const unit = profileUnit ?? program.weightUnit;
  const line = (sets: { kg: number; reps: number; plus: boolean }[]) => {
    const first = sets[0];
    // Straight sets read shorter as "4 × 8 @ 199 lb".
    if (first && sets.every((x) => x.kg === first.kg && x.reps === first.reps && x.plus === first.plus)) {
      return `${sets.length} × ${first.reps}${first.plus ? '+' : ''} @ ${fmtIn(first.kg, unit)}`;
    }
    return sets.map((x) => `${fmtIn(x.kg, unit)} × ${x.reps}${x.plus ? '+' : ''}`).join(' · ');
  };
  return (
    <section className="card stack-sm" aria-labelledby="outlook-h">
      <h2 id="outlook-h">{t('outlook.title', { lift: t(LIFT_KEY[lift]) })}</h2>
      <ul className="plan-ex num outlook">
        {o.weeks.map((w) => (
          <li key={w.week} className={w.week === week ? 'is-now' : undefined} aria-current={w.week === week ? 'step' : undefined}>
            <strong>{w.week === DELOAD_WEEK ? t('home.deload') : t('plan.weekN', { n: w.week })}</strong> {line(w.sets)}
          </li>
        ))}
        <li className="outlook-next">
          <strong>{t('outlook.next', { block: o.next.block })}</strong> {line(o.next.sets)}
        </li>
      </ul>
      <p className="small muted">{t('outlook.note', { tm: fmtIn(tm, unit), next: fmtIn(o.next.tmKg, unit) })}</p>
    </section>
  );
}

export function Calibration({ lift, cycle, unit: defaultUnit }: { lift: LiftId; cycle: number; unit: 'kg' | 'lb' }) {
  const [unit, setUnit] = useState(defaultUnit);
  const [w, setW] = useState('');
  const [r, setR] = useState('');
  const kg = parseDecimal(w);
  const reps = parseDecimal(r);
  const ok = kg !== null && Number.isFinite(kg) && kg > 0 && reps !== null && Number.isInteger(reps) && reps >= 1 && reps <= 10;
  const tm = ok ? tmFromOneRm(epley(fromDisplay(kg, unit), reps)) : null;
  return (
    <div className="stack">
      <DialogBar speaker={t('coach.speaker')} portrait={<GymCharacter pose="cross-unimpressed" framing="bust" scale={2} className="pm-dialog-portrait" />}>
        {t('calib.line', { lift: t(LIFT_KEY[lift]) })}
      </DialogBar>
      <section className="card stack-sm" aria-labelledby="calib-h">
        <div className="setup-head">
          <h2 id="calib-h">{t('calib.title', { lift: t(LIFT_KEY[lift]) })}</h2>
          <UnitSwitch value={unit} onChange={setUnit} label={t('setup.entryUnit')} />
        </div>
        <p>{t('calib.how')}</p>
        <div className="setup-inputs">
          <label className="field">
            <span className="field-label">{t(unit === 'kg' ? 'setup.weightKg' : 'setup.weightLb')}</span>
            <input className="input num" inputMode="decimal" value={w} onChange={(e) => setW(e.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">{t('setup.reps')}</span>
            <input className="input num" inputMode="numeric" value={r} onChange={(e) => setR(e.target.value)} />
          </label>
        </div>
        {tm !== null && <p className="num">{t('calib.result', { tm: fmtIn(tm, unit) })}</p>}
      </section>
      <button type="button" className="btn btn-primary btn-block" disabled={tm === null} onClick={() => tm !== null && void addTm({ lift, tmKg: tm, effectiveCycle: cycle, reason: 'setup' })}>
        {t('calib.save')}
      </button>
    </div>
  );
}
