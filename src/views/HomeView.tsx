import { Suspense, useEffect, useMemo, useState } from 'react';
import { useExtras } from '../features/extras/flags';
import { backupUrgency, daysSinceBackup, importedSince, type BackupUrgency } from '../lib/backupHealth';
import { homeSlot } from '../lib/homeSlot';
import { DialogBar } from '../components/DialogBar';
import { GymCharacter } from '../components/GymCharacter';
import { Icon } from '../components/Icon';
import { Meter } from '../components/Meter';
import { StatusStrip } from '../components/StatusStrip';
import type { Profile, WeightEntry, WorkoutSession } from '../db/types';
import {
  useCycles,
  useEntriesForDate,
  useProfile,
  useMeta,
  useTargetPlans,
  useGymContext,
  useTmHistory,
  useTrainingProgram,
  useWeightEntries,
  useWorkoutSessions,
  useLastBackupAt,
  useLastImportAt,
} from '../hooks/useData';
import { t, type StringKey } from '../i18n';
import { addDays, todayYmd } from '../lib/date';
import { fmtDate, fmtG, fmtKcal, fmtNum } from '../lib/format';
import { planForDate, sumMacros, targetForDate } from '../lib/nutrition';
import { phaseFor, remainingAll, type Phase as FoodPhase, type Remaining } from '../lib/remaining';
import type { Phase as CyclePhase } from '../lib/training/program';
import { KG_PER_LB } from '../lib/numbers';
import { rollingWeight } from '../lib/training/cycleGoal';
import { DAY_LIFT, DELOAD_WEEK, blockForCycle, effortOf, type EffortMode, type LiftId } from '../lib/training/program';
import { tmsForCycle, workoutCardState, type WorkoutCardState } from '../lib/training/progress';
import { buildSession } from '../lib/training/session';
import { useUI } from '../ui';
import { META } from '../db/repo';
import { useGoalState, type GoalState } from '../hooks/useGoal';
import { daysSinceWeighIn, goalEta } from '../lib/goal/goalCheck';
import { lazyRetry } from '../lib/lazyRetry';

/** Story 17 (N-3): today's line (Story 18: the Strength card only), lazy so the first screen's budget doesn't move. */
const TodayLine = lazyRetry(() => import('./home/TodayLine'));

const PHASE_KEY: Record<FoodPhase, StringKey> = { cut: 'home.phase.cut', maintain: 'home.phase.maintain', bulk: 'home.phase.bulk' };
const KCAL_KEY: Record<Remaining['status'], StringKey> = {
  left: 'today.kcal.left',
  over: 'today.kcal.over',
  toGo: 'today.kcal.toGo',
  reached: 'today.kcal.reached',
};
const G_KEY: Record<Remaining['status'], StringKey> = {
  left: 'today.g.left',
  over: 'today.g.over',
  toGo: 'today.g.toGo',
  reached: 'today.g.reached',
};
const LIFT_KEY: Record<LiftId, StringKey> = {
  squat: 'exercise.squat',
  bench: 'exercise.bench',
  rdl: 'exercise.rdl',
  ohp: 'exercise.ohp',
};

/** kg → the user's display unit, one decimal. */
function fmtWeight(kg: number, unit: 'kg' | 'lb'): string {
  return t(unit === 'kg' ? 'home.kg' : 'home.lb', { n: fmtNum(unit === 'kg' ? kg : kg / KG_PER_LB, 1) });
}

/**
 * Home (Story 5, T-011): where the app opens. Two cartridges — Meal log and Workout — with live
 * numbers, the phase chip, this cycle's goal, and one line from Philip.
 */
export function HomeView() {
  const { navigate, setDate, openSheet } = useUI();
  const goal = useGoalState();
  // Story 26 (PB-2.4): this week's calorie check, stored by the watcher (the check itself is lazy).
  const calib = useMeta<object>(META.calibrationOffer);
  // Story 37 (A2): how safe the record is. Nothing blocks on it; it only takes the line when nothing else needs it.
  const lastBackup = useLastBackupAt();
  const lastImport = useLastImportAt();
  const today = todayYmd();
  const profile = useProfile();
  const plans = useTargetPlans();
  const entries = useEntriesForDate(today);
  const weights = useWeightEntries();
  const program = useTrainingProgram();
  const sessions = useWorkoutSessions();
  const cycles = useCycles();
  const tmHistory = useTmHistory();

  const unit = profile?.unitPrefs.weight ?? 'kg';
  const foodPhase = phaseFor(plans ? planForDate(plans, today) : null, profile);
  const gym = useGymContext();
  const target = plans ? targetForDate(plans, today, gym) : null;
  const consumed = useMemo(() => sumMacros(entries ?? []), [entries]);
  const rem = target ? remainingAll(foodPhase, consumed, target) : null;

  const cycle = cycles?.find((c) => c.index === program?.currentCycle) ?? null;
  // Story 28 (D-051): in "My own menu" mode there is no program day to show.
  const own = program?.mode === 'own';
  const card: WorkoutCardState | null = program === undefined || !sessions || own ? null : workoutCardState(program, sessions, today, cycle?.breaks);
  // Story 27 (OBS-999EE1, PB-9.1): a missed training day and 2+ days without a workout: Philip asks on Home
  // too, and the answer is on the Workout screen. The gap check loads after the first paint (D-030).
  const [awayDays, setAwayDays] = useState<number | null>(null);
  useEffect(() => {
    if (!program || !cycle || !sessions || card?.kind !== 'next') {
      setAwayDays(null);
      return;
    }
    let live = true;
    void import('../lib/training/breaks').then((m) => {
      const gap = m.gapToAsk({
        today,
        sessions,
        cycleStart: fmtYmd(cycle.startedAt),
        trainingDays: program.trainingDays,
        weekDays: program.weekDays ?? null,
        breaks: cycle.breaks,
        dismissedFrom: cycle.breakAskDismissed ?? null,
      });
      if (live) setAwayDays(gap ? m.breakDays(gap) : null);
    });
    return () => {
      live = false;
    };
  }, [program, cycle, sessions, today, card?.kind]);
  // Story 28 (D-051): the calorie check-in and the strength board are extras (off by default).
  const extras = useExtras();
  const calibAsk = extras.calibration && !!calib && !goalAsk(goal) && card?.kind !== 'resume';
  const backupAsk: BackupUrgency =
    lastBackup === undefined || goalAsk(goal) || calibAsk || card?.kind === 'resume'
      ? 'fine'
      : backupUrgency({ lastAt: lastBackup, entries: (sessions?.length ?? 0) + (weights?.length ?? 0), importedSince: importedSince(lastImport, lastBackup) }, Date.now());
  const backupDays = daysSinceBackup(lastBackup ?? null, Date.now());
  // Story 38 (D-061): the line and the button under it both read this, so they cannot ask different things.
  const slot = homeSlot({ goalLine: goalLineKey(goal, cycle?.phase), calibAsk, awayDays, backupAsk });
  const backUpNow = () => {
    void (async () => {
      const { exportBackupNow } = await import('../lib/exportBackupNow');
      await exportBackupNow();
    })();
  };

  const goToMeals = () => {
    setDate(today);
    navigate('meals');
  };

  return (
    <div className="view view-fit view-home">
      <StatusStrip
        className="home-strip"
        center={
          <div className="home-title">
            <h1 className="pm-display">{t('home.title')}</h1>
            <span className="subtle">{fmtDate(today, 'long')}</span>
          </div>
        }
        right={
          <button type="button" className="pm-pill home-phase" data-tour="phase-chip" onClick={() => navigate('targets')}>
            <span className="visually-hidden">{t('home.phaseLabel')} </span>
            {profile?.goal ? t(PHASE_KEY[foodPhase]) : t('home.phase.none')}
            {/* Story 40 (0.40.3): it navigates to the daily targets, and nothing said so. */}
            <span className="visually-hidden">. {t('home.phaseOpens')}</span>
          </button>
        }
      />
      <div className="stack home-stack">
        {/* Story 17: with a goal running, today's line below says all this (and more); the text line stays otherwise. */}
        {!(program && cycle && extras.strengthBoard) && (
          <p className="home-goal num" data-tour="home-goal">
            {goalLine(profile, cycle?.goal ?? null, cycle ? (cycle.goal.deadline ?? addDays(fmtYmd(cycle.startedAt), 28)) : null, weights ?? [], today, unit)}
            {cycle && weights && etaText(goalEta(cycle, weights, today))}
          </p>
        )}

        {extras.strengthBoard && program && cycles && sessions && (
          <Suspense fallback={<div className="tl tl-placeholder" aria-hidden="true" />}>
            <TodayLine today={today} cycle={cycle} cycles={cycles} sessions={sessions} unit={unit} />
          </Suspense>
        )}

        <button type="button" className="pm-cart pm-cat-coral" data-tour="home-meals" onClick={goToMeals}>
          <span className="pm-cart-head">
            <Icon name="meals" />
            <span className="pm-cart-label">{t('home.meals')}</span>
          </span>
          {target && rem ? (
            <>
              <span className={`pm-cart-big pm-display num tone-${rem.calories.tone}`}>
                {t(KCAL_KEY[rem.calories.status], { kcal: fmtKcal(rem.calories.amount) })}
              </span>
              <span className="pm-cart-meter" aria-hidden="true">
                <Meter
                  label={t('macro.calories')}
                  value={consumed.calories}
                  max={target.calories}
                  mode={rem.calories.status === 'left' || rem.calories.status === 'over' ? 'drain' : 'fill'}
                  tone={rem.calories.tone}
                />
              </span>
              <span className="pm-cart-sub num">
                {t('home.protein')} {t(G_KEY[rem.proteinG.status], { g: fmtG(rem.proteinG.amount) })}
              </span>
            </>
          ) : (
            <span className="pm-cart-sub">{plans ? t('home.noTargets') : ' '}</span>
          )}
        </button>

        <button
          type="button"
          className="pm-cart pm-cat-sky"
          data-tour="home-workout"
          onClick={() => navigate('workout')}
        >
          <span className="pm-cart-head">
            <Icon name="dumbbell" />
            <span className="pm-cart-label">{t('home.workout')}</span>
            {card?.kind === 'next' && card.week === DELOAD_WEEK && <span className="pm-pill home-deload">{t('home.deload')}</span>}
          </span>
          {own ? <OwnCardBody sessions={sessions ?? []} today={today} /> : <WorkoutCardBody state={card} tmHistory={tmHistory ?? []} cyclePhase={cycle?.phase ?? null} cycleEffort={effortOf(cycle)} unit={unit} budgetMin={program?.availability?.strengthMin} />}
        </button>

        <DialogBar
          speaker={t('coach.speaker')}
          portrait={<GymCharacter pose="cross-smug" scale={2} className="pm-dialog-portrait" />}
          className="home-dialog"
          action={
            slot === 'goal'
              ? { label: t(goal?.pending?.kind === 'offtrack' && goal.open?.status !== 'ready' ? 'home.goalActionOff' : 'home.goalAction'), onClick: () => openSheet({ kind: 'goal' }) }
              : slot === 'calibrate'
                ? { label: t('home.calibAction'), onClick: () => openSheet({ kind: 'calibrate' }) }
                : slot === 'away'
                  ? { label: t('home.awayAction'), onClick: () => navigate('workout') }
                  : slot === 'backup'
                    ? { label: t('home.backupAction'), onClick: backUpNow }
                    : { label: t('home.ask'), onClick: () => navigate('ask') }
          }
        >
          {slot === 'away'
            ? t('home.line.away', { n: awayDays ?? 0 })
            : slot === 'backup'
              ? backupAsk === 'never'
                ? t('home.line.backupNever')
                : t(backupAsk === 'insist' ? 'home.line.backupInsist' : 'home.line.backupNudge', { days: backupDays ?? 0 })
              : t(goalLineKey(goal, cycle?.phase) ?? (calibAsk ? 'home.line.calib' : null) ?? weighInLine(weights ?? [], today, card) ?? homeLine(card, rem))}
        </DialogBar>
      </div>
    </div>
  );
}

function fmtYmd(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function goalLine(
  profile: Profile | undefined,
  goal: { endWeightKg: number; bfLinePct: number | null } | null,
  endDate: string | null,
  weights: readonly WeightEntry[],
  today: string,
  unit: 'kg' | 'lb',
): string {
  const now = rollingWeight(weights, today);
  const parts: string[] = [];
  if (goal && endDate) {
    parts.push(t('home.goal.cycle', { weight: fmtWeight(goal.endWeightKg, unit), date: fmtDate(endDate, 'short') }));
    if (goal.bfLinePct !== null) parts.push(t('home.goal.bf', { bf: fmtNum(goal.bfLinePct, 1) }));
  } else if (profile?.targetWeightKg) {
    parts.push(t('home.goal.target', { weight: fmtWeight(profile.targetWeightKg, unit) }));
  }
  if (now !== null) parts.push(t('home.goal.now', { weight: fmtWeight(now, unit) }));
  return parts.length ? parts.join(' · ') : t('home.goal.none');
}

function WorkoutCardBody({
  state,
  tmHistory,
  cyclePhase,
  cycleEffort,
  unit,
  budgetMin,
}: {
  budgetMin?: number | undefined;
  state: WorkoutCardState | null;
  tmHistory: Parameters<typeof tmsForCycle>[0];
  cyclePhase: 'lose' | 'maintain' | 'gain' | null;
  /** Story 25 (PB-4.11): the current cycle's main-lift table. */
  cycleEffort: EffortMode;
  unit: 'kg' | 'lb';
}) {
  if (!state) return <span className="pm-cart-sub">{' '}</span>;
  switch (state.kind) {
    case 'setup':
      return (
        <>
          <span className="pm-cart-big">{t('home.workout.setup')}</span>
          <span className="pm-cart-sub">{t('home.workout.setupSub')}</span>
        </>
      );
    case 'briefing':
    case 'cycleDone':
      return (
        <>
          <span className="pm-cart-big">{t('home.workout.briefing')}</span>
          <span className="pm-cart-sub">{t('home.workout.briefingSub')}</span>
        </>
      );
    case 'resume':
      return (
        <>
          <span className="pm-cart-big">{t('home.workout.resume')}</span>
          <span className="pm-cart-sub">
            {t('home.workout.dayLine', {
              block: state.session.block,
              week: state.session.week,
              day: state.session.day,
              lift: t(LIFT_KEY[DAY_LIFT[state.session.day]]),
            })}
          </span>
        </>
      );
    case 'doneToday':
      return (
        <>
          <span className="pm-cart-big">{t('home.workout.doneToday')}</span>
          <span className="pm-cart-sub num">
            {t('home.workout.dayTitle', { day: state.session.day, lift: t(LIFT_KEY[DAY_LIFT[state.session.day]]) })}
          </span>
          {state.next && state.nextDate && (
            <span className="pm-cart-sub num">
              {t('home.workout.doneNext', { day: state.next.day, lift: t(LIFT_KEY[DAY_LIFT[state.next.day]]), date: fmtDate(state.nextDate, 'weekday') })}
            </span>
          )}
        </>
      );
    case 'next': {
      const lift = DAY_LIFT[state.day];
      // Story 21 (0.21.2): not planned today = a rest day; say so and when the next one is.
      if (state.date && state.date !== todayYmd()) {
        return (
          <>
            <span className="pm-cart-big">{t('home.workout.restDay')}</span>
            <span className="pm-cart-sub num">{t('home.workout.nextOn', { day: state.day, lift: t(LIFT_KEY[lift]), date: fmtDate(state.date, 'weekday') })}</span>
          </>
        );
      }
      const tms = tmsForCycle(tmHistory, state.cycle);
      const known = tms.squat !== null && tms.bench !== null && tms.rdl !== null && tms.ohp !== null;
      const plan = known
        ? buildSession({
            cycle: state.cycle,
            week: state.week,
            day: state.day,
            phase: cyclePhase ?? 'maintain',
            effort: cycleEffort,
            tms: { squat: tms.squat ?? 0, bench: tms.bench ?? 0, rdl: tms.rdl ?? 0, ohp: tms.ohp ?? 0 },
            ...(budgetMin !== undefined ? { budgetMin } : {}),
          })
        : null;
      const top = plan?.exercises[0]?.prescription.at(-1);
      return (
        <>
          <span className="pm-cart-big">
            {t('home.workout.dayTitle', { day: state.day, lift: t(LIFT_KEY[lift]) })}
          </span>
          <span className="pm-cart-sub num">
            {t('home.workout.blockLine', { block: blockForCycle(state.cycle), week: state.week })}
            {plan && ` · ${t('home.workout.minutes', { n: plan.estMinutes })}`}
          </span>
          {top?.kg != null && (
            <span className="pm-cart-sub num">
              {t(top.kind === 'amrap' ? 'home.workout.topSetPlus' : 'home.workout.topSet', {
                weight: fmtWeight(top.kg, unit),
                reps: top.repMax,
              })}
            </span>
          )}
        </>
      );
    }
  }
}

/** Story 28: the Workout card in own-menu mode. */
function OwnCardBody({ sessions, today }: { sessions: readonly WorkoutSession[]; today: string }) {
  const open = sessions.some((s) => s.status === 'in_progress');
  const done = sessions.some((s) => s.date === today && s.status === 'done');
  return (
    <>
      <span className="pm-cart-big">{t('home.own.title')}</span>
      <span className="pm-cart-sub">{t(open ? 'home.own.open' : done ? 'home.own.done' : 'home.own.sub')}</span>
    </>
  );
}

function etaText(eta: string | null): string {
  return eta ? ` · ${t('home.goal.eta', { date: fmtDate(eta, 'short') })}` : '';
}

/** Story 11: the goal sheet is waiting for an answer (an event shown, or Philip's plan in). */
function goalAsk(g: GoalState | null): boolean {
  return !!g && !g.workoutOpen && (g.pending !== null || g.open !== null);
}

function goalLineKey(g: GoalState | null, phase?: CyclePhase): StringKey | null {
  if (!g || !goalAsk(g)) return null;
  if (g.open?.status === 'ready') return 'home.line.goalReady';
  if (g.open?.status === 'waiting' && !g.open.failed) return 'home.line.goalWaiting';
  if (g.pending?.kind !== 'offtrack') return 'home.line.goalReached';
  // Story 37 (C1): each reason says what it is; one shared line made an answered prompt and a new one look the same.
  const byReason: Record<string, StringKey> = { stalled: 'home.line.goalStalled', tooFast: 'home.line.goalTooFast', bfCeiling: 'home.line.goalBfCeiling' };
  /**
   * Story 39 (G-B9): "too fast" said the same thing whichever way the scale was going, and on a cut it
   * talked about fat gain. A cut and a hold get their own line; a bulk keeps the original.
   */
  if (g.pending.reason === 'tooFast' && phase === 'lose') return 'home.line.goalTooFast.lose';
  if (g.pending.reason === 'tooFast' && phase === 'maintain') return 'home.line.goalTooFast.maintain';
  return byReason[g.pending.reason] ?? 'home.line.goalOfftrack';
}

/** Story 11: a week without a weigh-in gets a nudge (never blocks anything). Not mid-workout. */
function weighInLine(weights: readonly WeightEntry[], today: string, card: WorkoutCardState | null): StringKey | null {
  if (card?.kind === 'resume' || card?.kind === 'setup') return null;
  const d = daysSinceWeighIn(weights, today);
  return d !== null && d >= 7 ? 'home.line.weighIn' : null;
}

function homeLine(card: WorkoutCardState | null, rem: ReturnType<typeof remainingAll> | null): StringKey {
  if (card?.kind === 'setup') return 'home.line.setup';
  if (card?.kind === 'resume') return 'home.line.resume';
  if (card?.kind === 'doneToday') return 'home.line.doneToday';
  if (card?.kind === 'briefing' || card?.kind === 'cycleDone') return 'home.line.briefing';
  if (card?.kind === 'next' && card.week === DELOAD_WEEK) return 'home.line.deload';
  if (rem && rem.proteinG.status === 'toGo') return 'home.line.protein';
  return 'home.line.default';
}
