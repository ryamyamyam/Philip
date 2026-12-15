import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useExtras } from '../../features/extras/flags';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { DialogBar } from '../../components/DialogBar';
import { GymCharacter } from '../../components/GymCharacter';
import { Icon } from '../../components/Icon';
import { SwapMore } from './SwapMore';
import { t19 } from '../../i18n/s19';
import { activeReentry, applyReentry } from '../../lib/training/breaks';
import { StatRow } from '../../components/StatRow';
import { addTm, allCoachNotes, applyCheckin, applyReview, deleteWorkoutSession, isPastCycleLog, META, sameSessionExercise, saveWorkoutSession, setDayOrder, setNextLoad, setSlotChoice, updateTrainingProgram, updateWorkoutSession, type ReviewChange } from '../../db/repo';
import { exerciseHistory } from '../../lib/coach/brief';
import { useCycles, useMeta, useProfile, useWeightEntries, useWorkoutSessions } from '../../hooks/useData';
import { historyFor, loadProfileFrom, roundingFor, sessionLoadCheck, traitsOf } from '../../lib/playbook/loadContext';
import { pushback } from '../../lib/playbook/loads';
import { beep, cancelRestAlert, pushConfig, type StoredSubscription } from '../../features/notifications/restPush';
import { IPHONE_TIMER_KEY, startIphoneTimer } from '../../features/notifications/iphoneTimer';
import { newId } from '../../db/db';
import type { ActualSet, CycleRecord, SessionExercise, TmRecord, TrainingProgram, WorkoutSession } from '../../db/types';
import { incrementKg, roundToStep } from '../../lib/training/plates';
import { barAt, defaultGymId, LEAVE_ASK_MIN, memoryKey, shouldAskLeave } from '../../lib/training/machines';
import { t, type StringKey } from '../../i18n';
import { tp, type PlaybookKey } from '../../i18n/playbook';
import { todayYmd } from '../../lib/date';
import { parseDecimal } from '../../lib/numbers';
import { exerciseFor, menuSlot, slotKey, type ExerciseId, type Slot } from '../../lib/training/exercises';
import { DAY_LIFT, DELOAD_WEEK, effortOf, epley, tmFromOneRm, type LiftId } from '../../lib/training/program';
import { nextSessionRef, tmsForCycle } from '../../lib/training/progress';
import { buildSession, liftOutlook, SESSION_BUDGET_MIN, type PlannedSession } from '../../lib/training/session';
import { createSession, dropOffsFor, infoFor, lastSessionIdFor, lastSetsFor, pairUp, partnerOf, splitPairs, summarize, swapInSession, type SessionSummary } from '../../lib/training/sessionLog';
import { fmtDate } from '../../lib/format';
import { applyOrder, orderOf } from '../../lib/training/order';
// Story 22: lazy, so the workout chunk has room (D-030 budgets).
const ReorderList = lazyRetry(() => import('./ReorderList'));
// Story 29 (item 1): the reps-left ask at Finish (same chunk as the set row's).
const RirAsk = lazyRetry(() => import('./RirAsk'));
// Story 23 (D-046 addendum): reminders service (meals, workout still open, the 10 s rest alert).
const reminders = () => import('../../features/notifications/reminders');
// Story 23 (D-046): gym chip, "When did you leave?", end time, machine picker and calibration line.
const S23 = () => import('./SessionParts');
const PairLine = lazyRetry(() => import('./PairLine'));
const GymChip = lazyRetry(() => S23().then((m) => ({ default: m.GymChip })));
const LeaveAsk = lazyRetry(() => S23().then((m) => ({ default: m.LeaveAsk })));
const FinishTime = lazyRetry(() => S23().then((m) => ({ default: m.FinishTime })));
const MachinePicker = lazyRetry(() => S23().then((m) => ({ default: m.MachinePicker })));
const MachineLine = lazyRetry(() => S23().then((m) => ({ default: m.MachineLine })));
import { CARDIO_MINUTES, plannedCardio } from '../../lib/training/cardio';
import { cardioValue } from './cardioValue';
// Story 27 (D-050): the cardio card loads on its own (workout chunk budget); it sits below the exercises.
const CardioCard = lazyRetry(() => import('./CardioCard').then((m) => ({ default: m.CardioCard })));
import { CoachReport } from './CoachReportLazy';
import { startingWeight } from '../../lib/training/cycleGoal';
import { useUI } from '../../ui';
import { ExerciseCard, NoteField, type CheckinProposal } from './ExerciseCard';
import { StrengthStrip } from './StrengthStrip';
import { lighterThanPlanned, strengthDateShift } from '../../lib/strength/e1rm';
import { reviewDay } from '../../lib/playbook/notes';
import {
  adjustedTm,
  applyTodayChange,
  checkinPrompt,
  parseCoachReply,
  remainingWork,
  type ReviewContext,
  addLaterRest,
  checkinOptions,
  loadDirection,
  isNoChange,
  mergeOptions,
  repsShort,
  noteIntent,
  NO_CHANGE,
  type CheckinOption,
  type CheckinFlag,
  type ReviewItem,
} from '../../lib/training/checkin';
import { UnitSwitch } from './SetupView';
import { fmtBoth, fmtIn, fromDisplay, fmtRest } from './units';
import { useCoachReady } from '../../hooks/useCoach';
import { t22 } from '../../i18n/s22';
import { useCheckinChunk } from './useCheckinChunk';
import { useWakeLock } from '../../hooks/useWakeLock';
import { t25 } from '../../i18n/s25';
import { ratedKey, ratedSets, unratedSets } from '../../lib/training/ratedSets';
import { lazyRetry } from '../../lib/lazyRetry';
import '../../i18n/lazyEn';

const LIFT_KEY: Record<LiftId, StringKey> = { squat: 'exercise.squat', bench: 'exercise.bench', rdl: 'exercise.rdl', ohp: 'exercise.ohp' };

interface Props {
  program: TrainingProgram;
  cycle: CycleRecord;
  sessions: readonly WorkoutSession[];
  tmHistory: readonly TmRecord[];
  choices: Readonly<Record<string, ExerciseId>>;
  open: WorkoutSession | null;
  /** Back to the calendar (Story 6): `finished` plays today's stamp press. */
  onBack?: (finished: boolean) => void;
}

/** Today's session (Story 5 §5, T-013): start screen, live log, finish summary. */
export function SessionView({ program, cycle, sessions, tmHistory, choices, open, onBack }: Props) {
  const [summary, setSummary] = useState<{ s: SessionSummary; lift: LiftId; session: WorkoutSession } | null>(null);
  if (summary) {
    // The live row, so Philip's report and chat update as they're saved.
    const live = sessions.find((s) => s.id === summary.session.id) ?? summary.session;
    return (
      <Summary summary={summary.s} lift={summary.lift} unit={program.weightUnit} session={live} cycle={cycle} tmHistory={tmHistory} program={program} choices={choices} onBack={onBack} />
    );
  }
  if (open) return <LiveSession program={program} session={open} sessions={sessions} choices={choices} cycle={cycle} tmHistory={tmHistory} onFinished={setSummary} onDiscarded={() => onBack?.(false)} />;
  return <StartScreen program={program} cycle={cycle} sessions={sessions} tmHistory={tmHistory} choices={choices} />;
}

function planFor(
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
function useBodyWeightKg(): number | null {
  const profile = useProfile();
  const weights = useWeightEntries();
  return useMemo(() => startingWeight(weights ?? [], todayYmd(), profile?.weightKg ?? null)?.kg ?? null, [weights, profile?.weightKg]);
}

function StartScreen({ program, cycle, sessions, tmHistory, choices }: Omit<Props, 'open'>) {
  const bodyWeightKg = useBodyWeightKg();
  const ref = nextSessionRef(sessions, cycle.index, program);
  const { plan, missing } = ref ? planFor(program, cycle, sessions, tmHistory, choices, ref.week, ref.day, bodyWeightKg) : { plan: null, missing: null };
  if (!ref) return <p>{t('session.cycleDone')}</p>;
  if (missing) return <Calibration lift={missing} cycle={cycle.index} unit={program.weightUnit} />;
  if (!plan) return null;
  // Story 12: his cardio minutes are a ceiling for the planned walk.
  const cardioPlan = program.availability ? Math.min(cycle.cardioMin ?? CARDIO_MINUTES[cycle.phase], program.availability.cardioMin) : (cycle.cardioMin ?? null);
  const opts = { split: splitPairs(sessions, cycle.index), cardioMin: cardioPlan, order: program.dayOrder?.[String(plan.day)] ?? null, speedUnit: program.treadmill?.scale ?? (program.weightUnit === 'lb' ? ('mph' as const) : ('kmh' as const)) };
  // Story 23: a new workout starts at his last gym (the chip can change it).
  const gymAt = defaultGymId(program);
  const start = () => void saveWorkoutSession({ ...createSession(plan, newId(), todayYmd(), Date.now(), opts), ...(gymAt ? { gymId: gymAt } : {}) });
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
          {t('home.workout.blockLine', { block: plan.block, week: plan.week })} · {t('home.workout.minutes', { n: plan.estMinutes })}
        </p>
        <ul className="start-list">
          {applyOrder(plan.exercises, opts.order).map((e) => (
            <PreviewRow key={e.slot} e={e} day={plan.day} block={plan.block} choices={choices} strip={<StrengthStrip exerciseId={e.exerciseId} prescription={e.prescription} sessions={sessions} date={todayYmd()} unit={program.weightUnit} bodyWeightKg={bodyWeightKg} />} />
          ))}
          <li className="num">{t('cardio.preview', { n: plannedCardio(plan.phase, 'mph', cardioPlan).planMin, min: program.availability?.strengthMin ?? SESSION_BUDGET_MIN })}</li>
        </ul>
        <p className="small muted">{t('session.checkHint')}</p>
      </section>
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
function PreviewRow({
  e,
  day,
  block,
  choices,
  strip,
}: {
  e: PlannedSession['exercises'][number];
  day: PlannedSession['day'];
  block: PlannedSession['block'];
  choices: Readonly<Record<string, ExerciseId>>;
  /** Story 16 (PB-8.3): last week / this week under the row. */
  strip?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const sets = t('session.sets', { n: e.prescription.filter((p) => p.kind !== 'warmup').length });
  const name = t(`exercise.${e.exerciseId}` as StringKey);
  if (e.slot === 'main') {
    return (
      <li className="num">
        <span className="pm-pill pm-pill-quiet">{t('session.slot.main')}</span> {name} · {sets}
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
function Outlook({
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
  const tm = tmsForCycle(tmHistory, cycle.index)[lift];
  if (tm === null) return null;
  const o = liftOutlook(lift, tm, cycle.index, cycle.phase, program.bar, effortOf(cycle));
  const unit = program.weightUnit;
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

function Calibration({ lift, cycle, unit: defaultUnit }: { lift: LiftId; cycle: number; unit: 'kg' | 'lb' }) {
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

/**
 * Story 8 (battery): a clock that ticks every `ms`, only while the page is visible, and catches up
 * at once when it becomes visible again. Keep it in the smallest component that shows the time,
 * so a tick never re-renders the whole session.
 */
function useNow(ms: number): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let id: number | undefined;
    const tick = () => setNow(Date.now());
    const start = () => {
      window.clearInterval(id);
      id = undefined;
      if (document.visibilityState === 'hidden') return;
      tick();
      id = window.setInterval(tick, ms);
    };
    start();
    document.addEventListener('visibilitychange', start);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', start);
    };
  }, [ms]);
  return now;
}

/** Runs `fn` once at `at` (ms epoch), or right away if that's past; re-checked when the page shows again. */
function useAt(at: number | null, fn: () => void): void {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (at === null) return;
    let fired = false;
    const fire = () => {
      if (fired) return;
      fired = true;
      ref.current();
    };
    const id = window.setTimeout(fire, Math.max(0, at - Date.now()));
    const onShow = () => {
      if (document.visibilityState === 'visible' && Date.now() >= at) fire();
    };
    document.addEventListener('visibilitychange', onShow);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener('visibilitychange', onShow);
    };
  }, [at]);
}

/** The ticking rest countdown. Owns its 1 s clock so the session cards don't re-render each second. */
function RestBar({ ends, dur, onSkip }: { ends: number; dur: number; onSkip: () => void }) {
  const now = useNow(1000);
  const left = Math.min(dur, Math.ceil((ends - now) / 1000));
  if (left <= 0) return null;
  return (
    <div className="rest-bar" role="timer" aria-label={t('session.restLabel')}>
      <span className="pm-display num">{t('session.restLeft', { t: fmtRest(left) })}</span>
      <button type="button" className="btn btn-sm" onClick={onSkip}>
        {t('session.restSkip')}
      </button>
    </div>
  );
}

function LiveSession({
  program,
  session,
  sessions,
  choices,
  cycle,
  tmHistory,
  onFinished,
  onDiscarded,
}: {
  program: TrainingProgram;
  session: WorkoutSession;
  sessions: readonly WorkoutSession[];
  choices: Readonly<Record<string, ExerciseId>>;
  cycle: CycleRecord;
  tmHistory: readonly TmRecord[];
  onFinished: (s: { s: SessionSummary; lift: LiftId; session: WorkoutSession }) => void;
  onDiscarded: () => void;
}) {
  const [discarding, setDiscarding] = useState(false);
  const [unit, setUnit] = useState(program.weightUnit);
  const profile = useProfile();
  // Story 29 (D-052, item 12): the phone stays awake through the rests (Settings › Training).
  useWakeLock(program.keepScreenOn !== false && !session.editing);
  const ready = useCoachReady();
  const canThink = ready === 'cloud' || ready === 'device';
  const bodyWeightKg = useBodyWeightKg();
  const [pending, setPending] = useState<{ index: number; order: number; proposal: CheckinProposal } | null>(null);
  const [thinking, setThinking] = useState<number | null>(null);
  /** Story 22 (OBS-E46BD9): the exercise whose note named another machine (its swap list opens). */
  const [swapNudge, setSwapNudge] = useState<number | null>(null);
  /** Story 27 (OBS-62FA80): Philip's line after a first-time estimate was re-set from the first set. */
  const [calNote, setCalNote] = useState<{ index: number; text: string } | null>(null);
  // Story 27 (D-050): its fixes load with the session (own lazy chunk); null only for the first moment.
  const s27 = useCheckinChunk();
  const [restEnds, setRestEnds] = useState<number | null>(null);
  // Story 8: the header only shows whole minutes, so the session itself ticks once a minute.
  const now = useNow(60_000);
  const elapsedMin = Math.floor((now - session.startedAt) / 60000);
  const [restDur, setRestDur] = useState(0);
  const lift = DAY_LIFT[session.day];
  const over = !session.editing && elapsedMin >= (program.availability?.strengthMin ?? SESSION_BUDGET_MIN);
  // Story 23: today's gym sets the plates (its own unit) and which machines show first.
  const gymId = session.gymId ?? null;
  const bar = barAt(program.bar, program.gyms?.find((g) => g.id === gymId));
  const [machineOpen, setMachineOpen] = useState<number | null>(null);
  const [calibrated, setCalibrated] = useState<number | null>(null);
  /** Story 23 (PB-8.6): his numbers on a machine are rounded like the exercise's usual load. */
  const roundFor = (id: string) => roundingFor(id, program.weightUnit, bar).round;
  // Story 29 (D-052, item 4): every edit is a change applied to the stored session in one transaction,
  // matched by exercise (slot + exercise + continues), not by position; the day can be reordered.
  const update = (change: (s: WorkoutSession) => WorkoutSession) => updateWorkoutSession(session.id, change);
  const updateEx = (ref: SessionExercise | undefined, change: (e: SessionExercise) => SessionExercise) => {
    if (!ref) return Promise.resolve(null);
    return update((s) => ({ ...s, exercises: s.exercises.map((e) => (sameSessionExercise(e, ref) ? change(e) : e)) }));
  };
  const editExercise = (i: number, next: SessionExercise, apply: (fresh: SessionExercise) => SessionExercise) => {
    void updateEx(session.exercises[i], apply);
    // Story 23: a newly ticked set pushes "workout still open" back to 30 min from now.
    const was = session.exercises[i];
    if (!session.editing && next.actual.some((a) => a.done && !was?.actual.find((x) => x.order === a.order)?.done)) void reminders().then((m) => m.workoutPing(Date.now()));
    // PB-8.6: the first done set on an uncalibrated machine is the feeler set; it sets the rest and is remembered.
    const mid = next.machineId;
    if (!mid || next.machineRatio !== undefined || !next.actual.some((a) => a.done)) return;
    void S23().then((m) => {
      const r = m.feelerFrom(next);
      if (r === null) return;
      void updateEx(next, (e) => m.onMachine(e, mid, r, roundFor(e.exerciseId)));
      void m.setMachineRatio(mid, next.exerciseId, r);
      setCalibrated(i);
    });
  };
  const pickMachine = (i: number, machineId: string | null, ratio: number | null) => {
    const ex = session.exercises[i];
    if (!ex) return;
    setMachineOpen(null);
    setCalibrated(null);
    void S23().then((m) => updateEx(ex, (e) => (machineId ? m.onMachine(e, machineId, ratio, roundFor(e.exerciseId)) : m.offMachine(e))));
  };
  const lastMachine = (ex: SessionExercise) => {
    if (!gymId || ex.machineId || ex.slot === 'main' || ex.actual.some((a) => a.done)) return null;
    const id = program.machineLast?.[memoryKey(gymId, ex.exerciseId)];
    return id ? (program.machines?.find((m) => m.id === id) ?? null) : null;
  };
  const [leftAt, setLeftAt] = useState<number | null>(null);

  // Story 6 §8: rest end → "Time's up" banner (8 s), a beep, and a push alert scheduled at rest start.
  const soundOff = useMeta<boolean>(META.restSound) === false;
  const alertSub = useMeta<StoredSubscription>(META.restAlertSub) ?? null;
  // Story 28 (D-051): the optional iPhone timer (a Shortcut), started inside the tap that starts the rest.
  const iphoneTimer = useMeta<{ on: boolean }>(IPHONE_TIMER_KEY)?.on === true;
  // Story 28: gyms, machine photos and treadmill conversion are an extra (off by default).
  const extras = useExtras();
  const push = pushConfig();
  const [timesUp, setTimesUp] = useState<{ endedAt: number; shownAt: number } | null>(null);
  const alertPending = useRef(false);
  const cancelAlert = () => {
    if (alertPending.current && push && alertSub) void cancelRestAlert(push, alertSub);
    alertPending.current = false;
  };
  useAt(restEnds, () => {
    if (restEnds === null) return;
    const shownAt = Date.now();
    setTimesUp({ endedAt: restEnds, shownAt });
    alertPending.current = false; // the Worker already sent (or will send) it
    if (!soundOff && document.visibilityState === 'visible' && shownAt - restEnds < 3000) {
      beep();
      // Story 23: a buzz too, where the phone allows it.
      navigator.vibrate?.([80, 60, 80]);
    }
    setRestEnds(null);
  });
  useAt(timesUp ? timesUp.shownAt + 15000 : null, () => setTimesUp(null));
  // Leaving the session (finish, discard, back) cancels a pending alert.
  const cancelRef = useRef(cancelAlert);
  cancelRef.current = cancelAlert;
  useEffect(() => () => cancelRef.current(), []);

  const next = nextSetLabel(session);
  const startRest = (sec: number) => {
    const ends = Date.now() + sec * 1000;
    setRestDur(sec);
    setRestEnds(ends);
    setTimesUp(null);
    if (iphoneTimer) startIphoneTimer(sec);
    if (push && alertSub) {
      const body = next ? t('session.timesUpNextBody', { name: next.name, n: next.n }) : '';
      alertPending.current = true;
      // Story 23: the push comes 10 s before the end (reminders chunk, loaded on demand).
      void reminders().then((m) => m.scheduleRest(push, alertSub, ends, next, t('session.timesUp'), body));
    }
  };
  const stopRest = () => {
    setRestEnds(null);
    cancelAlert();
  };

  // Story 24 (PB-5.7): supersets. The first of a pair goes straight to its partner; the round's rest
  // (the longer of the two) runs after the second. Split pairs stay apart for the rest of the cycle.
  const split = splitPairs(sessions, session.cycle);
  // Story 27 (OBS-5A88D2): which exercise's rest is running, for "I need more time".
  const restOf = useRef<number | null>(null);
  const moreTime = () => {
    setTimesUp(null);
    const i = restOf.current;
    const ex = i === null ? undefined : session.exercises[i];
    if (i === null || !ex || !s27) return;
    void updateEx(ex, (e) => s27.needMoreTime(e, bar, program.weightUnit));
    setCalNote({ index: i, text: s27.t27w('rest.more') });
  };
  const restAfter = (i: number, sec: number) => {
    restOf.current = i;
    const p = partnerOf(session, i);
    const other = p ? session.exercises[p.j] : undefined;
    const open = !!other && !other.skipped && remainingWork(other).length > 0;
    if (p?.first && open) return stopRest();
    startRest(p && other ? Math.max(sec, other.prescription.find((x) => x.kind !== 'warmup')?.restSec ?? sec) : sec);
  };
  const splitPair = (i: number) => {
    const p = partnerOf(session, i);
    if (!p) return;
    const a = session.exercises[i];
    const b = session.exercises[p.j];
    const single = (e: SessionExercise) => ((a && sameSessionExercise(e, a)) || (b && sameSessionExercise(e, b)) ? { ...e, single: true } : e);
    void update((s) => ({ ...s, exercises: pairUp(s.exercises.map(single), split) }));
  };
  const pairLine = (i: number, ex: SessionExercise) => {
    const p = partnerOf(session, i);
    const drop = ex.prescription.find((x) => x.dropOff)?.dropOff;
    if (!p && !drop) return null;
    return (
      <Suspense fallback={null}>
        <PairLine drop={drop} partner={p ? exName(session.exercises[p.j]!.exerciseId) : null} first={!!p?.first} onSplit={() => splitPair(i)} />
      </Suspense>
    );
  };
  // Story 6 §7: `keep` writes the sticky slot choice; otherwise the swap is for today only.
  /** First-set weight Philip would order for a swap option (shown in the swap list). */
  const swapPreview = (index: number, to: ExerciseId): number | null => {
    const ex = session.exercises[index];
    if (!ex || ex.slot === 'main') return null;
    const slot = ex.slot as Slot;
    const { plan } = planFor(program, cycle, sessions, tmHistory, { ...choices, [slotKey(session.day, slot, session.block)]: to }, session.week, session.day, bodyWeightKg);
    return plan?.exercises.find((e) => e.slot === slot)?.prescription[0]?.kg ?? null;
  };
  const swap = (index: number, to: ExerciseId, keep = false) => {
    const ex = session.exercises[index];
    if (!ex || ex.slot === 'main') return;
    const slot = ex.slot as Slot;
    const nextChoices = { ...choices, [slotKey(session.day, slot, session.block)]: to };
    const { plan } = planFor(program, cycle, sessions, tmHistory, nextChoices, session.week, session.day, bodyWeightKg);
    const fresh = plan?.exercises.find((e) => e.slot === slot);
    if (!fresh) return;
    if (!swapInSession(session, index, fresh)) return;
    setSwapNudge(null);
    setPending(null);
    if (keep) void setSlotChoice(slotKey(session.day, slot, session.block), to);
    void update((s) => {
      const next = swapInSession(s, s.exercises.findIndex((e) => sameSessionExercise(e, ex)), fresh);
      return next ? { ...next, exercises: pairUp(next.exercises, split) } : s;
    });
  };
  // Owner tells Philip how a set went (Nov 5). OBS-097D6D: a flag tap answers at once with Philip's
  // options (rules, no network); a typed note can also go to Gemini, whose read is added as one more option.
  const unitStep = incrementKg(program.weightUnit);
  const laterCount = (index: number) => session.exercises.filter((e, i) => i > index && !e.skipped && remainingWork(e).length > 0).length;
  const offer = (index: number, order: number, ex: SessionExercise, flag: CheckinFlag, message: string) => {
    let options = usefulOptions(checkinOptions(flag, ex, order, laterCount(index), unitStep).map((o) => withPreview(o, ex)), ex);
    // Story 27 (OBS-03B5D8): already on the lightest weight: keep it, trim the reps, or swap.
    const nowKg = remainingWork(ex)[0]?.kg ?? undefined;
    const lightest = (flag === 'heavy' && s27 ? s27.lightestOptions(ex, options) : []).map((o) => (o.id === 'holdLight' && nowKg !== null ? { ...o, previewKg: nowKg } : o));
    if (lightest.length) {
      options = [...lightest, ...options];
      if (message === t('checkin.miss', { n: repsShort(ex, order) }) || message === t('checkin.rule.heavy') || message === t('checkin.rule.heavyMain')) message = s27 ? s27.t27w('miss.light') : message;
    }
    setPending(options.length ? { index, order, proposal: { message, options, source: 'rules' } } : null);
  };
  const withPreview = (o: CheckinOption, ex: SessionExercise): CheckinOption & { previewKg?: number } => {
    if (loadDirection(o.change) === 0) return o;
    const after = applyTodayChange(ex, o.change, bar, program.weightUnit);
    const kg = remainingWork(after)[0]?.kg;
    return kg !== null && kg !== undefined ? { ...o, previewKg: kg } : o;
  };
  // A load option that rounds back to today's weight (or to another option's weight) isn't a choice.
  // Story 27 (OBS-6CDF91): compared as he reads them (45.0 and 45.4 kg are both "100 lb").
  const usefulOptions = (opts: (CheckinOption & { previewKg?: number })[], ex: SessionExercise) => {
    const now = remainingWork(ex)[0]?.kg ?? null;
    if (s27) return s27.usefulLoadOptions(opts, now, (kg) => fmtIn(kg, unit));
    return opts.filter((o) => o.previewKg === undefined || o.id === 'ai' || o.previewKg !== now);
  };
  const checkin = async (index: number, order: number, flag: CheckinFlag | null, note: string, ask: boolean, reps?: number) => {
    const ex = session.exercises[index];
    if (!ex) return;
    // Story 27 (OBS-03B5D8): "Too heavy" brings the reps he got; the set's weight is the order's unless he typed one.
    const ordered = ex.prescription.find((x) => x.order === order);
    const withReps = (a: ActualSet): ActualSet => (reps === undefined ? a : { ...a, reps, kg: a.kg ?? ordered?.kg ?? null });
    const logSet = (e: SessionExercise) => ({ ...e, actual: e.actual.map((a) => (a.order === order ? { ...withReps(a), flag: flag ?? undefined, note: note || undefined, pain: a.pain || flag === 'pain' } : a)) });
    const updated = logSet(ex);
    const logged = updated.actual;
    void updateEx(ex, logSet);
    if (flag === 'pain') {
      setPending(null);
      return; // Hurts: the exercise stops with plain text, no proposal.
    }
    if (flag) {
      const shortBy = flag === 'heavy' && reps !== undefined ? repsShort(updated, order) : 0;
      offer(index, order, updated, flag, flag === 'stop' ? t22(updated.slot === 'main' ? 'rule.stopMain' : 'rule.stop') : shortBy >= 2 ? t('checkin.miss', { n: shortBy }) : t(`checkin.rule.${flag}${updated.slot === 'main' ? 'Main' : ''}` as StringKey));
    }
    // Story 22: a typed note is read on the phone first. "No more sets" ends the exercise as Philip's pick
    // (OBS-C76DE3); "I'm on another machine" opens the swap list (OBS-E46BD9). Neither waits for Gemini.
    const intent = !flag && note ? noteIntent(note) : null;
    if (intent === 'stop') {
      offer(index, order, updated, 'stop', t22(updated.slot === 'main' ? 'rule.stopMain' : 'rule.stop'));
      return;
    }
    if (intent === 'machine' && updated.slot !== 'main') {
      setPending(null);
      setSwapNudge(index);
      return;
    }
    // Story 27 (OBS-42E6EF): a note that names the weight he really used ("each side 5 lb", "2*5lb") gets
    // that weight as Philip's pick, on this set's log and the sets left. Answered on the phone, at once.
    const said = !flag && note && s27 ? s27.noteLoad(note, unit) : null;
    const info = infoFor(updated.exerciseId);
    const loaded = !info.noLoad && updated.prescription.some((x) => x.kind !== 'warmup' && x.kg !== null && x.kg > 0 && !x.assist);
    if (said && loaded && (!said.perHand || info.pair || updated.prescription.some((x) => x.perSide))) {
      const setKg = info.barbell ? said.kg : roundToStep(said.kg, program.weightUnit) || said.kg;
      setPending({
        index,
        order,
        proposal: { message: s27!.t27w('note.load', { w: fmtIn(setKg, unit) }), options: [{ id: 'noteLoad', group: 'load', scope: 'exercise', change: { ...NO_CHANGE, setKg }, previewKg: setKg }], source: 'rules' },
      });
      return;
    }
    // Every note gets an answer right away: Gemini's when it is set up, otherwise Philip says when he answers.
    if (ask && note && !flag && !canThink && s27) {
      setPending({ index, order, proposal: { message: s27.t27w('note.heard'), options: [], source: 'rules' } });
      return;
    }
    if (!(ask && note && canThink)) return;
    setThinking(index);
    try {
      const { coachJson } = await import('../../services/coachAi');
      const p = updated.prescription.find((x) => x.order === order);
      const a = logged.find((x) => x.order === order);
      const { raw } = await coachJson(
        checkinPrompt({
          exercise: t(`exercise.${updated.exerciseId}` as StringKey),
          slot: updated.slot,
          setNumber: order + 1,
          ordered: p ? `${p.kg ?? '?'} kg x ${p.targetReps ?? p.repMax}` : '?',
          logged: a ? `${a.kg ?? '?'} kg x ${a.reps ?? '?'}` : 'nothing yet',
          flag,
          note,
          remaining: String(remainingWork(updated).length),
          phase: cycle.phase,
          // Story 9: this exercise's history and Philip's notes, so the check-in isn't blind.
          history: [
            exerciseHistory(sessions, updated.exerciseId, session.id),
            ...(await allCoachNotes()).slice(-10).map((n, k) => (k === 0 ? 'Your notes about the lifter: ' : '') + n.text),
          ].join('\n'),
        }),
        { apiKey: profile?.geminiKey ?? null, model: profile?.geminiModel ?? null },
      );
      const reply = parseCoachReply(raw);
      if (reply?.stop) {
        void updateEx(ex, (e) => ({ ...e, actual: e.actual.map((x) => (x.order === order ? { ...x, pain: true } : x)) }));
        setPending(null);
      } else if (reply?.change.endAll) {
        offer(index, order, updated, 'stop', reply.message || t22(updated.slot === 'main' ? 'rule.stopMain' : 'rule.stop'));
      } else if (reply) {
        const rules = flag ? checkinOptions(flag, updated, order, laterCount(index), unitStep) : [];
        const ai: CheckinOption = { id: 'ai', group: 'ai', scope: 'exercise', change: reply.change };
        const options = usefulOptions((isNoChange(reply.change) ? rules : [ai, ...rules]).map((o) => withPreview(o, updated)), updated);
        setPending(options.length || reply.message ? { index, order, proposal: { message: reply.message || t('checkin.geminiFallbackLine'), options, source: 'gemini' } } : null);
      }
    } catch {
      // No connection or a bad reply: Philip's rule options (if any) stay up; a plain note still gets an answer.
      if (!flag && s27) setPending({ index, order, proposal: { message: s27.t27w('note.offline'), options: [], source: 'rules' } });
    } finally {
      setThinking(null);
    }
  };
  // OBS-2C086C: a set logged 2+ reps under the order gets Philip's fixes straight away, unasked.
  const missed = (index: number, order: number, ex: SessionExercise) => {
    // Story 27 (OBS-62FA80): the first set on a first-time estimate is a reading, not a miss. Philip re-sets
    // the sets left from it (heavier or lighter); a new machine calibrates itself (PB-8.6).
    if (s27?.isFirstEstimateSet(ex, order)) {
      const c = s27.estimateCalibration(ex, order);
      if (!c) {
        if (!(ex.machineId && ex.machineRatio === undefined)) setCalNote({ index, text: s27.t27w('cal.same') });
        return;
      }
      const next = applyTodayChange(ex, c, bar, program.weightUnit);
      const p = remainingWork(next)[0];
      void updateEx(ex, (e) => applyTodayChange(e, c, bar, program.weightUnit));
      if (p && p.kg !== null) setCalNote({ index, text: s27.t27w('cal.reset', { w: fmtIn(p.kg, unit), reps: p.targetReps ?? p.repMin }) });
      return;
    }
    const short = repsShort(ex, order);
    if (short < 2 || remainingWork(ex).length === 0) return;
    // Story 22 (OBS-C76DE3): he already said he's done on this set: end it, don't ask for lighter sets.
    const a = ex.actual.find((x) => x.order === order);
    if (a?.flag === 'stop' || (!a?.flag && a?.note && noteIntent(a.note) === 'stop')) {
      offer(index, order, ex, 'stop', t22(ex.slot === 'main' ? 'rule.stopMain' : 'rule.stop'));
      return;
    }
    // A move with no weight to take off (OBS-70CF9A) says so; Philip chases reps instead.
    const p = ex.prescription.find((x) => x.order === order);
    const noLoad = !!infoFor(ex.exerciseId).noLoad || ((p?.kg ?? null) === null && !!infoFor(ex.exerciseId).bodyweight);
    offer(index, order, ex, 'heavy', noLoad ? t22('miss.bw', { n: short }) : t('checkin.miss', { n: short }));
  };
  const accept = (picked: readonly CheckinOption[]) => {
    if (!pending) return;
    const ex = session.exercises[pending.index];
    if (!ex) return;
    // Story 27 (OBS-03B5D8): "Swap to an easier exercise" opens the swap list for this exercise.
    if (picked.some((o) => o.id === 'swapEasier')) setSwapNudge(pending.index);
    const { exercise, laterRestSec } = mergeOptions(picked.filter((o) => o.id !== 'swapEasier'));
    // Story 27 (OBS-42E6EF): the weight from his note is also what this set's log says.
    const said = picked.find((o) => o.id === 'noteLoad')?.change.setKg;
    if (said !== undefined) {
      const fixed = { ...ex, actual: ex.actual.map((a) => (a.order === pending.order ? { ...a, kg: said } : a)) };
      const next = applyTodayChange(fixed, exercise, bar, program.weightUnit);
      void applyCheckin({ ...session, exercises: session.exercises.map((e, i) => (i === pending.index ? next : e)) });
      setPending(null);
      return;
    }
    const next = isNoChange(exercise) ? ex : applyTodayChange(ex, exercise, bar, program.weightUnit);
    const exercises = addLaterRest(
      session.exercises.map((e, i) => (i === pending.index ? next : e)),
      pending.index,
      laterRestSec,
      bar,
      program.weightUnit,
    );
    void applyCheckin({ ...session, exercises });
    setPending(null);
  };

  // Story 7 (OBS-F52773) / Story 10 (OBS-DD5F16): long-press a title bar, drag, Save. The new order is
  // remembered for this day.
  const [reordering, setReordering] = useState(false);
  const saveOrder = (exercises: SessionExercise[]) => {
    setReordering(false);
    setPending(null);
    // The new order, applied to the stored exercises (an edit that landed meanwhile is kept).
    void update((s) => {
      const fresh = exercises.map((x) => s.exercises.find((e) => sameSessionExercise(e, x)) ?? x);
      const rest = s.exercises.filter((e) => !exercises.some((x) => sameSessionExercise(e, x)));
      return { ...s, exercises: pairUp([...fresh, ...rest], split) };
    });
    void setDayOrder(session.day, orderOf(exercises));
  };
  // Story 22 (PB-5.4): the main lift can move too.
  const canReorder = session.exercises.length > 1;
  // Listed after other work today: say so up front (the reading itself is `mainAfterWork`, from done sets).
  const mainLater = session.exercises.findIndex((e) => e.slot === 'main') > 0;
  // Older in-progress sessions have no cardio yet: show the plan, store it on first edit.
  const cardio = session.cardio ?? plannedCardio(cycle.phase, program.treadmill?.scale ?? (program.weightUnit === 'lb' ? 'mph' : 'kmh'), cycle.cardioMin);

  // Story 23: after a long session (or when fixing a log) the finish check asks when he left.
  const longRun = !session.editing && Date.now() - session.startedAt >= LEAVE_ASK_MIN * 60_000;
  const [endAt, setEndAt] = useState<number | null>(null);
  const [endBad, setEndBad] = useState(false);
  const finish = async () => {
    cancelAlert();
    void reminders().then((m) => m.workoutPing(null));
    // Story 10 (OBS-7BAD75): a reopened log keeps its original finish time unless he changed it (Story 23).
    const finishedAt = endAt ?? leftAt ?? (session.editing && session.finishedAt ? session.finishedAt : Date.now());
    const close = (s: WorkoutSession): WorkoutSession => {
      const done: WorkoutSession = { ...s, status: 'done', finishedAt };
      delete done.editing;
      return done;
    };
    // The stored session, so the summary includes a set written a moment ago (Story 29).
    const done = (await update(close)) ?? close(session);
    onFinished({ s: summarize(done, sessions, finishedAt), lift, session: done });
  };
  // OBS-7BAD75: Finish first shows what was logged; "Yes" completes, "No" goes back to editing.
  const [checking, setChecking] = useState(false);
  if (checking) {
    return (
      <FinishCheck
        session={session}
        unit={unit}
        cardio={session.cardio ?? null}
        endField={
          session.editing || longRun || leftAt !== null ? (
            <Suspense fallback={null}>
              <FinishTime
                session={session}
                initial={leftAt ?? (session.editing ? session.finishedAt : null)}
                onChange={(ms) => {
                  setEndBad(ms === null);
                  if (ms !== null) setEndAt(ms);
                }}
              />
            </Suspense>
          ) : null
        }
        yesDisabled={endBad}
        onRir={(ex, order, rir) => void updateEx(ex, (e) => ({ ...e, actual: e.actual.map((a) => (a.order === order ? { ...a, rir } : a)) }))}
        onYes={() => void finish()}
        onNo={() => {
          setChecking(false);
          window.scrollTo({ top: 0 });
        }}
      />
    );
  }

  return (
    <div className="stack session">
      <header className="session-head">
        <div>
          <h2 className="pm-display">{t('home.workout.dayTitle', { day: session.day, lift: t(LIFT_KEY[lift]) })}</h2>
          <p className="small num">
            {t('home.workout.blockLine', { block: session.block, week: session.week })} ·{' '}
            {session.editing ? t('session.editingLine', { date: fmtDate(session.date, 'weekday') }) : t('session.elapsed', { n: elapsedMin, est: session.estMinutes })}
          </p>
        </div>
        <UnitSwitch value={unit} onChange={setUnit} label={t('session.unitFirst')} />
      </header>
      {over && (
        <DialogBar speaker={t('coach.speaker')} live portrait={<GymCharacter pose="phone" framing="bust" scale={2} className="pm-dialog-portrait" />}>
          {t('session.overTime')}
        </DialogBar>
      )}
      {extras.gyms && (program.gyms?.length ?? 0) > 0 && !session.editing && (
        <Suspense fallback={null}>
          <GymChip program={program} session={session} onChange={(g) => void update((s) => ({ ...s, gymId: g }))} />
        </Suspense>
      )}
      {shouldAskLeave(session, now) && (
        <Suspense fallback={null}>
          <LeaveAsk
            session={session}
            onLeft={(ms) => {
              setLeftAt(ms);
              setEndAt(ms);
              setChecking(true);
            }}
            onStay={() => void update((s) => ({ ...s, stayAck: Date.now() }))}
          />
        </Suspense>
      )}
      {canReorder && !reordering && (
        <button type="button" className="btn btn-sm btn-ghost reorder-open" onClick={() => setReordering(true)}>
          {t('reorder.tip')}
        </button>
      )}
      {reordering && (
        <Suspense fallback={null}>
          <ReorderList exercises={session.exercises} onSave={saveOrder} onCancel={() => setReordering(false)} />
        </Suspense>
      )}
      {!reordering && session.exercises.map((ex, i) => (
        <ExerciseCard
          key={`${ex.slot}-${ex.exerciseId}${ex.continues ? '-c' : ''}`}
          ex={ex}
          at={{ cycle: session.cycle, week: session.week }}
          day={session.day}
          block={session.block}
          unit={unit}
          bar={bar}
          onChange={(next, apply) => editExercise(i, next, apply)}
          onMachine={ex.slot === 'main' || !extras.gyms ? undefined : () => setMachineOpen(machineOpen === i ? null : i)}
          machinePanel={
            extras.gyms && (machineOpen === i || ex.machineId || lastMachine(ex)) ? (
              <Suspense fallback={null}>
                {machineOpen === i ? (
                  <MachinePicker program={program} ex={ex} gymId={gymId} onPicked={(m, r) => pickMachine(i, m?.id ?? null, r)} onClose={() => setMachineOpen(null)} />
                ) : (
                  <MachineLine
                    ex={ex}
                    program={program}
                    justCalibrated={calibrated === i}
                    lastHere={lastMachine(ex)}
                    onUseLast={() => {
                      const m = lastMachine(ex);
                      if (m) pickMachine(i, m.id, m.ratios[ex.exerciseId] ?? null);
                    }}
                  />
                )}
              </Suspense>
            ) : null
          }
          onRest={(sec) => restAfter(i, sec)}
          extra={pairLine(i, ex)}
          onSwap={(to, keep) => swap(i, to, keep)}
          swapNudge={swapNudge === i}
          notice={calNote?.index === i ? calNote.text : ex.slot === 'main' && mainLater ? t22('order.afterWork') : null}
          swapPreviewKg={(to) => swapPreview(i, to)}
          onCheckin={(order, flag, note, ask, reps) => void checkin(i, order, flag, note, ask, reps)}
          onMissed={(order, next) => missed(i, order, next)}
          proposal={pending?.index === i ? pending.proposal : null}
          proposalOrder={pending?.index === i ? pending.order : null}
          thinking={thinking === i}
          onAccept={accept}
          onDecline={() => setPending(null)}
          onReorder={canReorder ? () => setReordering(true) : undefined}
          strength={<StrengthStrip exerciseId={ex.exerciseId} prescription={ex.prescription} sessions={sessions} date={session.date} excludeId={session.id} unit={unit} bodyWeightKg={bodyWeightKg} />}
          onAddLoad={(kg, reps) => setNextLoad(ex.exerciseId, session.id, kg, reps)}
        />
      ))}
      <Suspense fallback={null}>
        <CardioCard simple={!extras.gyms} cardio={cardio} cut={cycle.phase === 'lose'} treadmill={program.treadmill} budgetMin={program.availability?.strengthMin ?? SESSION_BUDGET_MIN} onChange={(next) => void update((s) => ({ ...s, cardio: next }))} onTreadmill={(m) => updateTrainingProgram({ treadmill: m })} />
      </Suspense>
      <section className="card stack-sm" aria-label={tp('session.dayNote')}>
        <NoteField label={tp('session.dayNote')} value={session.note ?? ''} savedAt={session.noteSavedAt ?? null} testId="day-note" onSave={(note) => void update((s) => ({ ...s, note, noteSavedAt: Date.now() }))} />
      </section>
      <button type="button" className="btn btn-primary btn-block" onClick={() => setChecking(true)}>
        {t(session.editing ? 'session.finishEdit' : 'session.finish')}
      </button>
      {!session.editing && (
        <button type="button" className="btn btn-ghost btn-block" onClick={() => setDiscarding(true)}>
          {t('session.discard')}
        </button>
      )}
      {discarding && (
        <ConfirmDialog
          title={t('session.discardTitle')}
          body={<p>{t('session.discardBody')}</p>}
          confirmLabel={t('session.discardConfirm')}
          destructive
          onConfirm={() => {
            setDiscarding(false);
            void reminders().then((m) => m.workoutPing(null));
            void deleteWorkoutSession(session.id).then(onDiscarded);
          }}
          onCancel={() => setDiscarding(false)}
        />
      )}
      {restEnds !== null && <RestBar ends={restEnds} dur={restDur} onSkip={stopRest} />}
      {timesUp && (
        <div className="rest-bar is-up" role="alert">
          <span className="pm-display">
            {(() => {
              const ago = Math.round((timesUp.shownAt - timesUp.endedAt) / 1000);
              if (ago >= 3) return next ? t('session.timesUpAgoNext', { s: ago, name: next.name, n: next.n }) : t('session.timesUpAgo', { s: ago });
              return next ? t('session.timesUpNext', { name: next.name, n: next.n }) : t('session.timesUp');
            })()}
          </span>
          <span className="row rest-up-actions">
            {s27 && (
              <button type="button" className="btn btn-sm" onClick={moreTime} data-testid="rest-more">
                {s27.t27w('rest.moreBtn')}
              </button>
            )}
            <button type="button" className="btn btn-sm" onClick={() => setTimesUp(null)}>
              {t('session.timesUpDismiss')}
            </button>
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * Story 10 (OBS-7BAD75): before a workout is completed, Philip reads back what was logged. "Yes" goes
 * to the summary; "No" goes back to the session to fix numbers. Nothing is saved by this screen.
 */
function FinishCheck({
  session,
  unit,
  cardio,
  endField,
  yesDisabled,
  onRir,
  onYes,
  onNo,
}: {
  session: WorkoutSession;
  unit: 'kg' | 'lb';
  cardio: WorkoutSession['cardio'] | null;
  endField?: ReactNode;
  yesDisabled?: boolean;
  /** Story 29 (D-052, item 1): his reps left on a rated set, written to the stored session. */
  onRir: (ex: SessionExercise, order: number, rir: number) => void;
  onYes: () => void;
  onNo: () => void;
}) {
  const rows = finishRows(session, unit);
  // Story 29 (D-052, item 1): rated sets done without his reps left. The list is fixed when the screen
  // opens, so a set stays in view (with its pick) after he rates it.
  const [unratedKeys] = useState(() => unratedSets(session).map(ratedKey));
  const toRate = ratedSets(session).filter((u) => unratedKeys.includes(ratedKey(u)));
  return (
    <div className="stack session">
      <DialogBar speaker={t('coach.speaker')} portrait={<GymCharacter pose="phone" framing="bust" scale={2} className="pm-dialog-portrait" />}>
        {t('finishCheck.line')}
      </DialogBar>
      <section className="card stack-sm" aria-labelledby="finish-check-h">
        <h2 id="finish-check-h">{t('finishCheck.title')}</h2>
        <ul className="finish-check">
          {rows.map((r) => (
            <li key={r.key}>
              <strong>{r.name}</strong>
              <span className="num">{r.text}</span>
            </li>
          ))}
          {(session.note ?? '').trim() !== '' && (
            <li>
              <strong>{tp('session.dayNote')}</strong>
              <span>{tp('finishCheck.note', { note: (session.note ?? '').trim().slice(0, 120) })}</span>
            </li>
          )}
          {cardio && !cardio.skipped && cardio.done && (
            <li>
              <strong>{t('cardio.summary')}</strong>
              <span className="num">{cardioValue(cardio)}</span>
            </li>
          )}
        </ul>
      </section>
      {toRate.length > 0 && (
        <section className="card stack-sm" aria-labelledby="finish-rir-h" data-testid="finish-rir">
          <h2 id="finish-rir-h">{t25('rir.finishTitle')}</h2>
          <p className="small">{t25('rir.finishLine')}</p>
          <Suspense fallback={null}>
            {toRate.map((u) => (
              <RirAsk
                key={ratedKey(u)}
                rir={u.rir}
                label={t25('rir.setLabel', { name: t(`exercise.${u.ex.exerciseId}` as StringKey), n: u.order + 1, set: `${u.kg !== null ? `${fmtIn(u.kg, unit)} × ` : ''}${u.reps ?? '?'}` })}
                onPick={(rir) => onRir(u.ex, u.order, rir)}
              />
            ))}
          </Suspense>
        </section>
      )}
      {endField}
      <button type="button" className="btn btn-primary btn-block" disabled={yesDisabled} onClick={onYes}>
        {t('finishCheck.yes')}
      </button>
      <button type="button" className="btn btn-secondary btn-block" onClick={onNo}>
        {t('finishCheck.no')}
      </button>
    </div>
  );
}

/** One line per exercise: the done work sets ("2 × 12.5 kg × 10" for dumbbell pairs), or Skipped / Nothing logged. */
export function finishRows(session: WorkoutSession, unit: 'kg' | 'lb'): { key: string; name: string; text: string }[] {
  return session.exercises.map((e) => {
    const name = t(`exercise.${e.exerciseId}` as StringKey);
    const key = `${e.slot}-${e.exerciseId}`;
    if (e.skipped) return { key, name, text: t('session.skipped') };
    const pair = !!infoFor(e.exerciseId).pair;
    const sets = e.actual
      .filter((a) => a.done && e.prescription.find((p) => p.order === a.order)?.kind !== 'warmup')
      .map((a) => {
        const w = a.kg === null ? null : pair ? t('session.pair', { w: fmtIn(a.kg, unit) }) : fmtIn(a.kg, unit);
        return `${w ? `${w} × ` : ''}${a.reps ?? '?'}`;
      });
    const note = e.note.trim() ? ` · ${tp('finishCheck.note', { note: e.note.trim().slice(0, 80) })}` : '';
    return { key, name, text: (sets.length ? t('finishCheck.sets', { n: sets.length, list: sets.join(', ') }) : t('finishCheck.none')) + note };
  });
}

function Summary({
  summary,
  lift,
  unit,
  session,
  cycle,
  tmHistory,
  program,
  choices,
  onBack,
}: {
  summary: SessionSummary;
  lift: LiftId;
  unit: 'kg' | 'lb';
  session: WorkoutSession;
  cycle: CycleRecord;
  tmHistory: readonly TmRecord[];
  program: TrainingProgram;
  choices: Readonly<Record<string, string>>;
  onBack?: (finished: boolean) => void;
}) {
  const { navigate } = useUI();
  const line: StringKey = summary.pain ? 'summary.pain' : summary.pr ? 'summary.pr' : summary.missed ? 'summary.miss' : 'summary.done';
  const pose = summary.pr ? 'fist-pump' : summary.missed ? 'cross-unimpressed' : 'cross-smug';
  const rows = useMemo(
    () => [
      [t('summary.sets'), t('summary.setsValue', { done: summary.setsDone, total: summary.setsTotal })],
      [t('summary.time'), t('summary.timeValue', { n: summary.minutes })],
      ...(summary.e1rmKg !== null ? [[t('summary.e1rm', { lift: t(LIFT_KEY[lift]) }), fmtBoth(summary.e1rmKg, unit)]] : []),
      ...(session.cardio ? [[t('cardio.summary'), cardioValue(session.cardio)]] : []),
    ],
    [summary, lift, unit, session.cardio],
  );
  return (
    <div className="stack">
      <DialogBar speaker={summary.pain ? undefined : t('coach.speaker')} portrait={summary.pain ? undefined : <GymCharacter pose={pose} framing="bust" scale={2} className="pm-dialog-portrait" />}>
        {t(line)}
      </DialogBar>
      <section className="card stack-sm" aria-labelledby="sum-h">
        <h2 id="sum-h">{t('summary.title')}</h2>
        {summary.pr && <p className="pm-pill">{t('summary.prBadge')}</p>}
        <dl className="pm-rows">
          {rows.map(([k, v]) => (
            <StatRow key={k} label={k ?? ''} value={v ?? ''} />
          ))}
        </dl>
        <StrengthDateLine session={session} cycle={cycle} />
      </section>
      {/* OBS-59DEFD: a fixed log from a finished cycle changes the record only; its TMs were set long ago. */}
      {isPastCycleLog(session, program) ? (
        <p className="small muted">{t('summary.pastCycle')}</p>
      ) : (
        <>
          <Review session={session} cycle={cycle} tmHistory={tmHistory} unit={unit} program={program} />
          <CoachReport session={session} program={program} cycle={cycle} tmHistory={tmHistory} choices={choices} unit={unit} auto />
        </>
      )}
      {onBack && (
        <button type="button" className="btn btn-primary btn-block" onClick={() => onBack(true)}>
          {t('summary.calendar')}
        </button>
      )}
      <button type="button" className={`btn btn-block ${onBack ? 'btn-secondary' : 'btn-primary'}`} onClick={() => navigate('home')}>
        {t('summary.home')}
      </button>
    </div>
  );
}

/**
 * Story 16 (PB-8.5): lighter than planned → how the combined strength date moves (or "barely"), and that
 * the body-weight goal date doesn't. Computed from the trend of the recent sessions, never one day.
 */
function StrengthDateLine({ session, cycle }: { session: WorkoutSession; cycle: CycleRecord }) {
  const sessions = useWorkoutSessions();
  const cycles = useCycles();
  const shift = useMemo(() => (sessions && cycles && lighterThanPlanned(session) ? strengthDateShift(sessions, session, cycles, cycle) : null), [sessions, cycles, session, cycle]);
  if (!shift || shift.kind === 'unknown') return null;
  const text =
    shift.kind === 'off'
      ? tp('summary.strength.off', { date: fmtDate(shift.from, 'short') })
      : shift.kind === 'barely'
        ? tp('summary.strength.barely', { date: fmtDate(shift.to, 'short') })
        : shift.days > 0
          ? tp('summary.strength.moved', { days: shift.days, date: fmtDate(shift.to, 'short') })
          : tp('summary.strength.earlier', { days: -shift.days, date: fmtDate(shift.to, 'short') });
  return (
    <div className="stack-xs" data-testid="strength-date-line">
      <p className="small">
        <strong>{tp('summary.strengthDate')}:</strong> {text}
      </p>
      <p className="small muted">{tp('summary.strength.weight')}</p>
    </div>
  );
}

/**
 * Philip's look back at today (owner feedback, Nov 5): what he noticed and what he'd change for the
 * rest of this cycle. Nothing changes until the owner taps OK; each change can be unticked.
 */
function Review({ session, cycle, tmHistory, unit, program }: { session: WorkoutSession; cycle: CycleRecord; tmHistory: readonly TmRecord[]; unit: 'kg' | 'lb'; program: TrainingProgram }) {
  const sessions = useWorkoutSessions();
  const profile = useProfile();
  const tms = tmsForCycle(tmHistory, cycle.index);
  // Story 16 §3.4: notes become proposals through the pushback flow (PB-8.4) and the swap menu.
  const ctx = useMemo((): ReviewContext => {
    const lp = loadProfileFrom(tms, profile?.weightKg ?? null);
    return {
      pushback: (id, direction) => {
        const ex = session.exercises.find((e) => e.exerciseId === id);
        const p = ex?.prescription.find((x) => x.kind === 'accessory' && x.kg !== null && x.kg > 0 && !x.assist && !x.timed);
        if (!ex || !p || p.kg === null) return null;
        const { round, step } = roundingFor(id, program.weightUnit, program.bar);
        const r = pushback(direction, id, p.kg, p.targetReps ?? p.repMin, p.rir, lp, historyFor(sessions ?? [], id), round, step, traitsOf(id));
        return r.kg === p.kg ? null : { fromKg: p.kg, kg: r.kg, corrected: r.corrected };
      },
      swapFor: (id) => {
        const ex = session.exercises.find((e) => e.exerciseId === id);
        if (!ex || ex.slot === 'main') return null;
        const slot = ex.slot as Slot;
        const m = menuSlot(session.day, slot, session.block, { cycle: session.cycle, week: session.week });
        const to = [m.pick, ...m.swaps].find((x) => x !== id && x !== ex.swappedFrom);
        return to ? { day: session.day, slot, to } : null;
      },
    };
  }, [session, sessions, profile?.weightKg, program.weightUnit, program.bar, tms]);
  const items = useMemo(() => reviewDay(session, ctx), [session, ctx]);
  type Change = Extract<ReviewItem, { kind: 'tm' | 'rest' | 'next' | 'swap' }>;
  const changes = items.filter((i): i is Change => i.kind === 'tm' || i.kind === 'rest' || i.kind === 'next' || i.kind === 'swap');
  const notes = items.filter((i): i is Extract<ReviewItem, { kind: 'note' }> => i.kind === 'note');
  const safety = items.filter((i): i is Extract<ReviewItem, { kind: 'safety' }> => i.kind === 'safety');
  const acks = items.filter((i): i is Extract<ReviewItem, { kind: 'noteAck' }> => i.kind === 'noteAck');
  const [on, setOn] = useState<boolean[]>(() => changes.map(() => true));
  const [answered, setAnswered] = useState(false);
  if (items.length === 0) return null;
  const pairW = (id: string, kg: number) => (infoFor(id).pair ? t('session.pair', { w: fmtIn(kg, unit) }) : fmtIn(kg, unit));
  const label = (c: Change) => {
    if (c.kind === 'rest') return t('dayReview.rest', { s: c.extraSec });
    if (c.kind === 'next')
      return tp(c.corrected ? 'dayReview.nextCorrected' : (`dayReview.next.${c.why}` as PlaybookKey), { name: exName(c.exerciseId), from: pairW(c.exerciseId, c.fromKg), to: pairW(c.exerciseId, c.kg) });
    if (c.kind === 'swap') return tp(`dayReview.swap.${c.why}` as PlaybookKey, { name: exName(c.exerciseId), to: exName(c.to) });
    const tm = tms[c.lift];
    return t(c.why === 'miss' ? 'dayReview.tmMiss' : 'dayReview.tmFlag', {
      lift: t(LIFT_KEY[c.lift]),
      from: tm !== null ? fmtIn(tm, unit) : '–',
      to: tm !== null ? fmtIn(adjustedTm(tm, c.factor), unit) : '–',
    });
  };
  const apply = async () => {
    // Story 6 §4: one transaction that also records what changed, so deleting the log can undo it.
    const picked: ReviewChange[] = changes.flatMap((c, i): ReviewChange[] => {
      if (!on[i]) return [];
      if (c.kind === 'tm') return [{ kind: 'tm', lift: c.lift, factor: c.factor }];
      if (c.kind === 'rest') return [{ kind: 'rest', extraSec: c.extraSec }];
      if (c.kind === 'next') return [{ kind: 'next', exerciseId: c.exerciseId, kg: c.kg }];
      return [{ kind: 'swap', slotKey: slotKey(c.day, c.slot, session.block), exerciseId: c.to }];
    });
    await applyReview(session.id, picked);
    setAnswered(true);
  };
  return (
    <section className="card stack-sm" aria-labelledby="review-h">
      <h2 id="review-h">{t('dayReview.title')}</h2>
      {notes.map((n) => (
        <p key={n.note} className={n.note === 'pain' ? 'ex-pain' : 'small'}>
          {t(`dayReview.note.${n.note}` as StringKey)}
        </p>
      ))}
      {safety.map((n) => (
        <p key={`s-${n.exerciseId}`} className="ex-pain" role="alert" data-testid="note-safety">
          {tp('dayReview.safety', { name: exName(n.exerciseId), note: n.text.slice(0, 80) })}
        </p>
      ))}
      {acks.map((n, i) => (
        <p key={`a-${i}`} className="small" data-testid="note-ack">
          {n.exerciseId ? tp('dayReview.noteAck', { name: exName(n.exerciseId), note: n.text.slice(0, 80) }) : tp('dayReview.noteAckDay', { note: n.text.slice(0, 80) })}
        </p>
      ))}
      {changes.length > 0 &&
        (answered ? (
          <p className="small" role="status">
            {t('dayReview.done')}
          </p>
        ) : (
          <>
            <p className="small">{t('dayReview.propose')}</p>
            {changes.map((c, i) => (
              <label key={i} className="review-item">
                <input type="checkbox" checked={on[i] ?? false} onChange={(e) => setOn((o) => o.map((v, j) => (j === i ? e.target.checked : v)))} />
                <span>{label(c)}</span>
              </label>
            ))}
            <div className="ex-actions">
              <button type="button" className="btn btn-sm btn-primary" onClick={() => void apply()}>
                {t('dayReview.ok')}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => void updateWorkoutSession(session.id, (s) => ({ ...s, reviewed: true })).then(() => setAnswered(true))}
              >
                {t('dayReview.no')}
              </button>
            </div>
          </>
        ))}
    </section>
  );
}

/** The next set to do (first unticked set of a live exercise), for the "Time's up" line. */
const exName = (id: string) => t(`exercise.${id}` as StringKey);

function nextSetLabel(session: WorkoutSession): { name: string; n: number } | null {
  for (const ex of session.exercises) {
    if (ex.skipped || ex.actual.some((a) => a.pain)) continue;
    const a = ex.actual.find((x) => !x.done);
    if (a) return { name: t(`exercise.${ex.exerciseId}` as StringKey), n: a.order + 1 };
  }
  return null;
}
