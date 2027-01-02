import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TabBar } from './components/TabBar';
import { ToastProvider } from './components/Toast';
import { useRoute, type Tab } from './hooks/useRoute';
import { todayYmd } from './lib/date';
import { UICtx, type SheetState, type UI } from './ui';
import { TodayView } from './views/TodayView';
import { HomeView } from './views/HomeView';
import { SheetHost } from './views/SheetHost';
import { OfflineBanner } from './components/OfflineBanner';
import { UpdateBar } from './components/UpdateBar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { QuickBar } from './components/QuickBar';
import { QaFeedback } from './modules/qa-feedback';
import { qaFeedbackConfig } from './qaFeedback.config';
import type { TourEnd } from './components/TutorialOverlay';
// Story 37: the tour is 5.4 KB of the first screen for something most launches never show.
const TutorialOverlay = lazyRetry(() => import('./components/TutorialOverlay').then((m) => ({ default: m.TutorialOverlay })));
import { META, setMeta } from './db/repo';
import { useMeta, useProfile, useTargetPlans } from './hooks/useData';
import { targetForDate } from './lib/nutrition';
import type { TourContext, TourFocus, TourScreen } from './lib/tutorial';
import { lazyRetry } from './lib/lazyRetry';

const ProgressView = lazyRetry(() => import('./views/ProgressView'));
const SettingsView = lazyRetry(() => import('./views/SettingsView'));
const TargetsPage = lazyRetry(() => import('./views/TargetsPage'));
const WorkoutView = lazyRetry(() => import('./views/WorkoutView'));
const AskView = lazyRetry(() => import('./views/AskView'));
// Story 27: "Enter yourself" page.
const TypeFoodView = lazyRetry(() => import('./views/TypeFoodView'));
// Story 11: loads right after the first screen; it only watches for goal events.
const GoalWatcher = lazyRetry(() => import('./components/GoalWatcher'));
// Story 16: the one-time playbook update sheet (0.16.1).
const PlaybookWatcher = lazyRetry(() => import('./components/PlaybookWatcher'));
// 0.42.6 (D-069): picks up scale readings the iPhone Shortcut sent from Apple Health.
const ScaleWatcher = lazyRetry(() => import('./features/scale-sync/ScaleWatcher'));

export function App() {
  const [tab, navigate] = useRoute();
  const [date, setDate] = useState(todayYmd);
  const [sheet, setSheet] = useState<SheetState | null>(null);

  // Keep "today" correct if the app stays open past midnight.
  useEffect(() => {
    let last = todayYmd();
    const check = () => {
      const now = todayYmd();
      if (now !== last) {
        setDate((d) => (d === last ? now : d));
        last = now;
      }
    };
    const id = window.setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    /**
     * Story 39 (F-B10): a meal logged with no connection could not be told to the Worker, so the
     * reminder for a meal already in the log still arrived. The moment there is a connection again,
     * those meals are sent.
     */
    const flush = () => void import('./features/notifications/reminders').then((m) => m.flushPendingMeals());
    window.addEventListener('online', flush);
    flush();
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('online', flush);
    };
  }, []);

  const closeSheet = useCallback(() => setSheet(null), []);
  // UX-2 (Story 5): entering the Meal log always starts on today's date.
  const onTab = useCallback(
    (next: Tab) => {
      if (next === 'meals') setDate(todayYmd());
      navigate(next);
    },
    [navigate],
  );
  // Philip's tour (T-010; Story 5: starts on Home, then walks into the Meal log): shows while `tutorialSeenAt` is unset (first launch, every existing
  // install once, or after Settings › Replay tutorial clears it), once targets and profile have loaded.
  const seenAt = useMeta<number>(META.tutorialSeenAt);
  const savedStep = useMeta<string>(META.tutorialStep);
  const savedFocus = useMeta<TourFocus>(META.tutorialFocus);
  const plans = useTargetPlans();
  const profile = useProfile();
  // The context is captured when the tour starts, so logging during it can't reshuffle the steps.
  const [tourCtx, setTourCtx] = useState<TourContext | null>(null);
  const [tourEnded, setTourEnded] = useState(false);
  const prevSeenAt = useRef(seenAt);
  useEffect(() => {
    // Replay: the flag went from a timestamp back to null.
    if (seenAt === null && typeof prevSeenAt.current === 'number') setTourEnded(false);
    prevSeenAt.current = seenAt;
  }, [seenAt]);
  useEffect(() => {
    if (seenAt === null && !tourEnded && plans && profile && savedFocus !== undefined) {
      setTourCtx((c) => c ?? { hasTarget: targetForDate(plans, date) !== null, hasKey: !!profile.geminiKey, ...(savedFocus ? { focus: savedFocus } : {}) });
    }
  }, [seenAt, tourEnded, plans, profile, date, savedFocus]);
  // Story 29 (D-052, item 13): "What brought you here?" shapes the rest of the tour.
  const onTourFocus = useCallback((focus: TourFocus) => {
    setTourCtx((c) => (c ? { ...c, focus } : c));
    void setMeta(META.tutorialFocus, focus);
  }, []);
  // The step the tour is on, so it can pick up where it left off.
  const nextStep = useRef<string | null>(null);
  const onTourStep = useCallback((id: string, next: string | null) => {
    nextStep.current = next;
    void setMeta(META.tutorialStep, id);
  }, []);
  const endTour = useCallback(
    (how: TourEnd) => {
      // Story 34.1: write first, hide second. Hiding on React state alone and letting the writes run
      // unawaited lost them to a reload a moment later, so Skip did not stick (e2e, and a real user who
      // closes the app straight after skipping).
      if (how === 'setTargets') {
        // Not the end (owner feedback, Nov 5): pause, and resume at the next line back on Home or Meal log.
        // finally, not then: a failed write must never leave the tour stuck open.
        void setMeta(META.tutorialStep, nextStep.current).finally(() => {
          setTourCtx(null);
          navigate('targets');
        });
        return;
      }
      void Promise.all([
        setMeta(META.tutorialSeenAt, Date.now()),
        setMeta(META.tutorialStep, null),
        setMeta(META.tutorialFocus, null),
      ]).finally(() => {
        setTourCtx(null);
        setTourEnded(true);
      });
    },
    [navigate],
  );
  const tourScreen: TourScreen | null = tab === 'home' || tab === 'meals' ? tab : null;
  const showTour = tourScreen !== null && !sheet && seenAt === null && savedStep !== undefined && !tourEnded && tourCtx !== null;
  const onTourScreen = useCallback(
    (s: TourScreen) => {
      if (s === 'meals') setDate(todayYmd());
      navigate(s);
    },
    [navigate],
  );

  const ui: UI = useMemo(() => ({ date, setDate, openSheet: setSheet, closeSheet, navigate }), [date, closeSheet, navigate]);

  return (
    <UICtx.Provider value={ui}>
      <ToastProvider>
        <div className="app has-quickbar">
          <OfflineBanner />
          <UpdateBar />
          <QuickBar />
          <main>
            {/* Story 29: a render error shows a plain message, not a blank screen; a new tab starts clean. */}
            <ErrorBoundary key={tab}>
            {tab === 'home' && <HomeView />}
            {tab === 'meals' && <TodayView />}
            <Suspense fallback={null}>
              {tab === 'workout' && <WorkoutView />}
              {tab === 'workoutPlan' && <WorkoutView plan />}
              {tab === 'progress' && <ProgressView />}
              {tab === 'settings' && <SettingsView />}
              {tab === 'targets' && <TargetsPage />}
              {tab === 'ask' && <AskView />}
              {tab === 'mealsType' && <TypeFoodView />}
            </Suspense>
            </ErrorBoundary>
          </main>
          <TabBar tab={tab} onTab={onTab} />
          {sheet && <SheetHost sheet={sheet} />}
          {showTour && (
            <Suspense fallback={null}>
            <TutorialOverlay
              ctx={tourCtx}
              onEnd={endTour}
              screen={tourScreen ?? undefined}
              onScreen={onTourScreen}
              resumeAt={savedStep}
              onStep={onTourStep}
              onFocus={onTourFocus}
            />
            </Suspense>
          )}
          {/* Story 34.1: background only — if their chunk cannot load, the app carries on without them. */}
          <ErrorBoundary where="background">
            <Suspense fallback={null}>
              <PlaybookWatcher busy={!!sheet || showTour || seenAt === null} />
              <GoalWatcher busy={!!sheet || showTour || seenAt === null} />
              <ScaleWatcher />
            </Suspense>
          </ErrorBoundary>
          <QaFeedback config={qaFeedbackConfig} />
        </div>
      </ToastProvider>
    </UICtx.Provider>
  );
}
