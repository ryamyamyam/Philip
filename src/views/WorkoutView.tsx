import { Suspense, useEffect, useState } from 'react';
import { useExtras } from '../features/extras/flags';
import { CornerButton } from '../components/CornerButton';
import { DialogBar } from '../components/DialogBar';
import { GymCharacter } from '../components/GymCharacter';
import { StatusStrip } from '../components/StatusStrip';
import {
  useCycles,
  useProfile,
  useSlotChoices,
  useTmHistory,
  useTrainingProgram,
  useWeightEntries,
  useWorkoutSessions,
} from '../hooks/useData';
import { t } from '../i18n';
import { t18 } from '../i18n/s18';
import type { ExerciseId } from '../lib/training/exercises';
import { workoutCardState } from '../lib/training/progress';
import { todayYmd } from '../lib/date';
import { useUI } from '../ui';
import { SessionView } from './workout/SessionView';
import { SetupView } from './workout/SetupView';
import { gapToAsk, pastGaps } from '../lib/training/breaks';
import { applyDueBreaks } from '../db/breakRepo';
import { deloadQuestion } from '../lib/training/deload';
import { canUndoSkip } from '../db/deloadRepo';
import { toYmd } from '../lib/date';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { lazyRetry } from '../lib/lazyRetry';
import '../i18n/lazyEn';

// Story 19: the Time away panel and its prompt load only when a gap needs them.
const AwayPrompt = lazyRetry(() => import('./workout/TimeAway').then((m) => ({ default: m.AwayPrompt })));
const TimeAwayPanel = lazyRetry(() => import('./workout/TimeAway').then((m) => ({ default: m.TimeAwayPanel })));
// Story 20 (PB-9.2): the deload question and its Undo load only when they show.
const DeloadAsk = lazyRetry(() => import('./workout/DeloadAsk'));
// Story 29 (D-052, item 16): its own chunk, so the workout chunk stays inside its budget with the story's code.
const WorkoutCalendar = lazyRetry(() => import('./workout/WorkoutCalendar').then((m) => ({ default: m.WorkoutCalendar })));
// Story 27 (D-050): the Cycle plan screen loads on its own (workout chunk budget).
const PlanView = lazyRetry(() => import('./workout/PlanView').then((m) => ({ default: m.PlanView })));
// Story 22: lazy, so the workout chunk has room (D-030 budgets).
const StartCycleView = lazyRetry(() => import('./workout/StartCycleView').then((m) => ({ default: m.StartCycleView })));
// Story 28 (D-051): "My own menu" mode.
const OwnMenuView = lazyRetry(() => import('../features/own-menu/OwnMenuView'));
const DeloadUndo = lazyRetry(() => import('./workout/DeloadAsk').then((m) => ({ default: m.DeloadUndo })));

/**
 * Workout section (Story 5). Setup → cycle briefing → today's session; `plan` is the cycle plan.
 */
export default function WorkoutView({ plan = false }: { plan?: boolean }) {
  const { navigate, openSheet } = useUI();
  const extras = useExtras();
  // Owner feedback (Nov 5): Workout opens on a calendar; today's session is one tap away.
  const [inSession, setInSession] = useState(false);
  /**
   * Story 39 (W-A5): a break logged ahead of a trip holds its training-max cut until the trip is over,
   * so the workouts before it stay at full weight. This is where the cut finally lands. Idempotent, and
   * a no-op when nothing is due.
   */
  useEffect(() => {
    void applyDueBreaks();
  }, []);
  // Story 6 §2: the cycle briefing can open on a day whose workout is already done (no training today).
  const [briefingOpen, setBriefingOpen] = useState(false);
  const [justFinished, setJustFinished] = useState(false);
  // Story 10 (OBS-7BAD75): a reopened log opens once the live query shows it as the open workout.
  const [editRequested, setEditRequested] = useState(false);
  const [awayOpen, setAwayOpen] = useState(false);
  const program = useTrainingProgram();
  const sessions = useWorkoutSessions();
  const cycles = useCycles();
  const tmHistory = useTmHistory();
  const choices = useSlotChoices();
  const profile = useProfile();
  const weights = useWeightEntries();
  const loaded = program !== undefined && sessions && cycles && tmHistory && choices && profile && weights;

  let body: React.ReactNode = null;
  if (plan) {
    const cycle = loaded ? (cycles.find((c) => c.index === program?.currentCycle) ?? null) : null;
    const choiceMap = loaded ? (Object.fromEntries(choices.map((c) => [c.slotKey, c.exerciseId])) as Record<string, ExerciseId>) : {};
    body =
      loaded && program && cycle ? (
        <Suspense fallback={null}>
          <PlanView program={program} cycle={cycle} sessions={sessions} tmHistory={tmHistory} choices={choiceMap} />
        </Suspense>
      ) : loaded ? (
        <DialogBar speaker={t('coach.speaker')} portrait={<GymCharacter pose="phone" scale={2} className="pm-dialog-portrait" />}>
          {t('plan.noCycle')}
        </DialogBar>
      ) : null;
  } else if (loaded && program?.mode === 'own') {
    body = (
      <Suspense fallback={null}>
        <OwnMenuView program={program} sessions={sessions} />
      </Suspense>
    );
  } else if (loaded) {
    const cycle = cycles.find((c) => c.index === program?.currentCycle) ?? null;
    const state = workoutCardState(program, sessions, todayYmd(), cycle?.breaks);
    const choiceMap = Object.fromEntries(choices.map((c) => [c.slotKey, c.exerciseId])) as Record<string, ExerciseId>;
    if (!program || state.kind === 'setup') body = <SetupView />;
    else if (state.kind === 'briefing' || state.kind === 'cycleDone' || !cycle || (briefingOpen && state.kind === 'doneToday' && state.cycleDone)) {
      // Story 20 (PB-9.2): right after "Skip the deload" the briefing offers Undo until the next cycle starts.
      const skipped = cycles.find((c) => c.index === program.currentCycle) ?? null;
      body = (
        <>
          {canUndoSkip(skipped, program.currentCycle, Date.now()) && (
            <Suspense fallback={null}>
              <DeloadUndo cycle={program.currentCycle} />
            </Suspense>
          )}
          <Suspense fallback={null}>
            <StartCycleView profile={profile} weights={weights} cycles={cycles} sessions={sessions} tmHistory={tmHistory} {...(program.trainingDays ? { trainingDays: program.trainingDays.length, days: program.trainingDays } : {})} carbOn={program.carbDays !== false} />
          </Suspense>
        </>
      );
    } else if (!inSession && !(editRequested && state.kind === 'resume')) {
      // Story 19 (PB-9.1): after a long gap with missed workouts, Philip asks once whether he was away.
      const gapInput = {
        today: todayYmd(),
        sessions,
        cycleStart: toYmd(new Date(cycle.startedAt)),
        trainingDays: program.trainingDays,
        weekDays: program.weekDays ?? null,
        breaks: cycle.breaks,
        dismissedFrom: cycle.breakAskDismissed ?? null,
        dismissedAll: cycle.breakAskDismissedAll ?? [],
        // Story 39 (W-C1): gaps waved away while short, which get one further ask at eight days.
        askAgain: cycle.breakAskAgain ?? [],
      };
      const nowGap = state.kind === 'next' ? gapToAsk(gapInput) : null;
      // Story 20 (D-043): otherwise an earlier unexplained gap in this cycle, newest first, once per gap.
      const pastGap = !nowGap && (state.kind === 'next' || state.kind === 'doneToday') ? (pastGaps({ ...gapInput, dismissed: cycle.breakAskDismissedAll ?? [] })[0] ?? null) : null;
      const gap = nowGap ?? pastGap;
      // Story 20 (PB-9.2): no gap to ask about → is the deload still needed after a break?
      const deload = !gap && state.kind === 'next' ? deloadQuestion({ today: todayYmd(), cycle, sessions, program }) : null;
      body = (
        <>
        <Suspense fallback={null}>
          {awayOpen && gap ? (
            <TimeAwayPanel cycle={cycle} initial={gap} onClose={() => setAwayOpen(false)} />
          ) : gap ? (
            <AwayPrompt gap={gap} past={!nowGap} onYes={() => setAwayOpen(true)} />
          ) : deload ? (
            <DeloadAsk q={deload} cycle={cycle.index} />
          ) : null}
        </Suspense>
        <Suspense fallback={null}>
        <WorkoutCalendar
          sessions={sessions}
          state={state}
          program={program}
          cycle={cycle}
          tmHistory={tmHistory}
          profile={profile}
          weights={weights}
          choices={choiceMap}
          justFinished={justFinished}
          onEdit={() => setEditRequested(true)}
          onOpenToday={() => {
            setJustFinished(false);
            if (state.kind === 'doneToday') setBriefingOpen(true);
            else setInSession(true);
          }}
        />
        </Suspense>
        </>
      );
    } else {
      body = (
        <ErrorBoundary where="session">
        <SessionView
          program={program}
          cycle={cycle}
          sessions={sessions}
          tmHistory={tmHistory}
          choices={choiceMap}
          open={state.kind === 'resume' ? state.session : null}
          onBack={(finished) => {
            setJustFinished(finished);
            setInSession(false);
            setEditRequested(false);
          }}
        />
        </ErrorBoundary>
      );
    }
  }

  return (
    <div className="view view-workout">
      <StatusStrip
        left={
          <CornerButton
            side="left"
            icon="chevronLeft"
            label={t(plan ? 'workout.backWorkout' : inSession || briefingOpen || editRequested ? 'workout.backCalendar' : 'workout.backHome')}
            onClick={() =>
              plan ? navigate('workout') : inSession || briefingOpen || editRequested ? (setInSession(false), setBriefingOpen(false), setEditRequested(false)) : navigate('home')
            }
          />
        }
        center={
          <div className="home-title">
            <h1 className="pm-display">{t(plan ? 'workout.planTitle' : 'workout.title')}</h1>
          </div>
        }
        right={
          !plan && program && program.mode !== 'own' ? (
            <div className="workout-head-actions">
              {extras.planTools && (
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => openSheet({ kind: 'exportWorkout' })}>
                  {t18('export.button')}
                </button>
              )}
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => navigate('workoutPlan')}>
                {t('workout.openPlan')}
              </button>
            </div>
          ) : undefined
        }
      />
      {body}
    </div>
  );
}
