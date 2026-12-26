/** Story 30 (D-053): the live workout log (rest bar, clocks, the session itself), moved out of SessionView.tsx. */
import { Suspense, useEffect, useRef, useState } from 'react';
import type { PlateUnit } from '../../../lib/training/plates';
import { useExtrasState } from '../../../features/extras/flags';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { DialogBar } from '../../../components/DialogBar';
import { GymCharacter } from '../../../components/GymCharacter';
import { db } from '../../../db/db';
import { allCoachNotes, deleteWorkoutSession, META, sameSessionExercise, setDayOrder, setMeta, setNextLoad, setSlotChoice, updateProfile, updateTrainingProgram, updateWorkoutSession } from '../../../db/repo';
import { exerciseHistory } from '../../../lib/coach/brief';
import { useMeta, useProfile } from '../../../hooks/useData';
import { roundingFor } from '../../../lib/playbook/loadContext';
import { beep, cancelRestAlert, pushConfig, type StoredSubscription } from '../../../features/notifications/restPush';
import { IPHONE_TIMER_KEY, SHORTCUT_NAME, SHORTCUT_NAME_KEY, startIphoneTimer } from '../../../features/notifications/iphoneTimer';
import type { ActualSet, CycleRecord, SessionExercise, TmRecord, TrainingProgram, WorkoutSession } from '../../../db/types';
import { incrementKg, roundToStep } from '../../../lib/training/plates';
import { barAt, LEAVE_ASK_MIN, memoryKey, shouldAskLeave } from '../../../lib/training/machines';
import { t, type StringKey } from '../../../i18n';
import { tp } from '../../../i18n/playbook';
import { slotKey, type ExerciseId, type Slot } from '../../../lib/training/exercises';
import { DAY_LIFT, type LiftId, DELOAD_WEEK } from '../../../lib/training/program';
import { SESSION_BUDGET_MIN } from '../../../lib/training/session';
import { infoFor, pairUp, partnerOf, splitPairs, summarize, swapInSession, type SessionSummary } from '../../../lib/training/sessionLog';
import { fmtDate } from '../../../lib/format';
import { orderOf } from '../../../lib/training/order';
// Story 22: lazy, so the workout chunk has room (D-030 budgets).
const ReorderList = lazyRetry(() => import('../ReorderList'));
// Story 23 (D-046 addendum): reminders service (meals, workout still open, the 10 s rest alert).
const reminders = () => import('../../../features/notifications/reminders');
// Story 23 (D-046): gym chip, "When did you leave?", end time, machine picker and calibration line.
const S23 = () => import('../SessionParts');
const PairLine = lazyRetry(() => import('../PairLine'));
const GymChip = lazyRetry(() => S23().then((m) => ({ default: m.GymChip })));
const LeaveAsk = lazyRetry(() => S23().then((m) => ({ default: m.LeaveAsk })));
const FinishTime = lazyRetry(() => S23().then((m) => ({ default: m.FinishTime })));
const MachinePicker = lazyRetry(() => S23().then((m) => ({ default: m.MachinePicker })));
const MachineLine = lazyRetry(() => S23().then((m) => ({ default: m.MachineLine })));
import { plannedCardio } from '../../../lib/training/cardio';
// Story 27 (D-050): the cardio card loads on its own (workout chunk budget); it sits below the exercises.
const CardioCard = lazyRetry(() => import('../CardioCard').then((m) => ({ default: m.CardioCard })));
import { ExerciseCard, NoteField, type CheckinProposal } from '../ExerciseCard';
import { SlowPart } from '../../../components/SlowPart';
import { StrengthStrip } from '../StrengthStrip';
import { applyTodayChange, checkinPrompt, parseCoachReply, remainingWork, addLaterRest, checkinOptions, loadDirection, isNoChange, mergeOptions, repsShort, noteIntent, NO_CHANGE, type CheckinOption, type CheckinFlag } from '../../../lib/training/checkin';
import { UnitSwitch } from '../SetupView';
import { fmtIn, fmtRest } from '../units';
import { useCoachReady } from '../../../hooks/useCoach';
import { t22 } from '../../../i18n/s22';
import { t33s } from '../../../i18n/s33session';
import { dueForTest } from '../../../lib/training/rirTest';
import { useCheckinChunk } from '../useCheckinChunk';
import { useWakeLock } from '../../../hooks/useWakeLock';
import { lazyRetry } from '../../../lib/lazyRetry';
import '../../../i18n/lazyEn';
import { LIFT_KEY, exName } from './shared';
import { planFor, useBodyWeightKg } from './StartScreen';
// Story 34.1 budget: lazy, so the finish screens are their own chunk (still precached).
const FinishCheck = lazyRetry(() => import('./Finish').then((m) => ({ default: m.FinishCheck })));

/**
 * Story 8 (battery): a clock that ticks every `ms`, only while the page is visible, and catches up
 * at once when it becomes visible again. Keep it in the smallest component that shows the time,
 * so a tick never re-renders the whole session.
 */
export function useNow(ms: number): number {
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
export function useAt(at: number | null, fn: () => void): void {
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

/**
 * Story 36 (OBS-C790AE): the rest that is running, kept outside the screen so it survives leaving it.
 * `index` is the exercise the rest belongs to ("I need more time").
 */
export interface StoredRest {
  sessionId: string;
  endsAt: number;
  durSec: number;
  index: number | null;
}

/** Story 36: a rest that ended while he was away still says "Time's up" if it ended this recently. */
const REST_BACK_MS = 60_000;

/** The ticking rest countdown. Owns its 1 s clock so the session cards don't re-render each second. */
/**
 * Story 39 (W-B13): the bar says what is coming, not only how long is left. The push 10 s before the
 * end already named the next set; the bar he is actually looking at did not, so he had to scroll back
 * to the card to see what he was resting for.
 */
export function RestBar({ ends, dur, onSkip, next }: { ends: number; dur: number; onSkip: () => void; next?: string | null }) {
  const now = useNow(1000);
  const left = Math.min(dur, Math.ceil((ends - now) / 1000));
  if (left <= 0) return null;
  return (
    <div className="rest-bar" role="timer" aria-label={t('session.restLabel')}>
      <span className="pm-display num">{t('session.restLeft', { t: fmtRest(left) })}</span>
      {next ? <span className="small muted num rest-bar-next">{next}</span> : null}
      <button type="button" className="btn btn-sm" onClick={onSkip}>
        {t('session.restSkip')}
      </button>
    </div>
  );
}

export function LiveSession({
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
  const profile = useProfile();
  // Story 31 (D-054): the top-left kg/lb switch is the workout's unit too, read live (it used to be copied
  // once when the session opened, so a flip only showed after a gym change remounted the screen).
  const unit: PlateUnit = profile?.unitPrefs.weight ?? program.weightUnit;
  const setUnit = (u: PlateUnit) => {
    if (profile && u !== profile.unitPrefs.weight) void updateProfile({ unitPrefs: { ...profile.unitPrefs, weight: u } });
  };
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
  const gym = program.gyms?.find((g) => g.id === gymId);
  const bar = barAt(program.bar, gym);
  // Story 31 (D-054): choosing a gym sets the switch to that gym's unit; flipping the switch at a gym saves the
  // new unit to the gym (its plates are in that unit). `fromGym` keeps the first sync from writing back.
  const fromGym = useRef<PlateUnit | null>(null);
  const lastUnit = useRef(unit);
  useEffect(() => {
    if (!gym?.plateUnit || !profile || gym.plateUnit === profile.unitPrefs.weight) return;
    fromGym.current = gym.plateUnit;
    void updateProfile({ unitPrefs: { ...profile.unitPrefs, weight: gym.plateUnit } });
    // Only when the gym changes (or the session opens), not on every profile change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gymId, profile === undefined]);
  useEffect(() => {
    if (lastUnit.current === unit) return;
    lastUnit.current = unit;
    if (fromGym.current === unit) {
      fromGym.current = null;
      return;
    }
    if (!gym || session.editing || gym.plateUnit === unit) return;
    void updateTrainingProgram({ gyms: (program.gyms ?? []).map((g) => (g.id === gym.id ? { ...g, plateUnit: unit } : g)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unit]);
  const [machineOpen, setMachineOpen] = useState<number | null>(null);
  const [calibrated, setCalibrated] = useState<number | null>(null);
  /** Story 23 (PB-8.6): his numbers on a machine are rounded like the exercise's usual load. */
  const roundFor = (id: string) => roundingFor(id, program.weightUnit, bar).round;
  // Story 29 (D-052, item 4): every edit is a change applied to the stored session in one transaction,
  // matched by exercise (slot + exercise + continues), not by position; the day can be reordered.
  /**
   * Story 39 (W-A2): the last write, so anything that has to read the session as it is AFTER a tap can
   * wait for it. The rest alert used to name the set he had just finished, because it was built from
   * the session the screen was last rendered with.
   */
  const lastWrite = useRef<Promise<unknown>>(Promise.resolve());
  const update = (change: (s: WorkoutSession) => WorkoutSession) => {
    const p = updateWorkoutSession(session.id, change);
    lastWrite.current = p;
    return p;
  };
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
  // Story 36 (OBS-909AD2): his own name for the shortcut.
  const timerName = useMeta<string>(SHORTCUT_NAME_KEY) ?? SHORTCUT_NAME;
  // Story 28: gyms, machine photos and treadmill conversion are an extra (off by default).
  // Until the row is read, "gyms off" and "not loaded" look alike, and the two want opposite behaviour.
  // One read gives both, so they cannot disagree for a render.
  const { extras, ready: extrasReady } = useExtrasState();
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
    void setMeta(META.restTimer, null);
  });
  useAt(timesUp ? timesUp.shownAt + 15000 : null, () => setTimesUp(null));
  /**
   * Story 39 (W-A3): the alert is cancelled on skip, finish, discard and delete -- not on leaving the
   * screen. Unmounting cancelled it, so stepping out to the calendar for a moment silently killed the
   * rest alert he was waiting for, and the whole point of a push is that it arrives when the app is
   * not in front of him.
   */

  const next = nextSetLabel(session);
  const startRest = (sec: number) => {
    /**
     * Story 39 (W-B2): fixing an old log is not training. It used to start a rest timer and schedule
     * an alert, so correcting last Tuesday's workout set a countdown running and pushed a reminder.
     */
    if (session.editing) return;
    const ends = Date.now() + sec * 1000;
    setRestDur(sec);
    setRestEnds(ends);
    setTimesUp(null);
    void setMeta(META.restTimer, { sessionId: session.id, endsAt: ends, durSec: sec, index: restOf.current } satisfies StoredRest);
    if (iphoneTimer) startIphoneTimer(sec, timerName);
    if (push && alertSub) {
      alertPending.current = true;
      /**
       * Story 39 (W-A2): the next set is worked out from the session as it is after the tap, not from
       * the copy this render closed over -- which still had the set he had just finished as the next
       * one, so the alert said "Next: set 3" about the set he had done.
       */
      void (async () => {
        await lastWrite.current.catch(() => undefined);
        const fresh = (await db.workoutSessions.get(session.id)) ?? session;
        const n = nextSetLabel(fresh);
        const body = n ? t('session.timesUpNextBody', { name: n.name, n: n.n }) : '';
        const m = await reminders();
        // Story 39 (W-A3): a cancel that arrived while this was in flight wins.
        if (!alertPending.current) return;
        await m.scheduleRest(push, alertSub, ends, n, t('session.timesUp'), body);
        if (!alertPending.current) await cancelRestAlert(push, alertSub);
      })();
    }
  };
  /**
   * Story 37 (PB-5.9): `skipped` marks him ending the rest himself, which records the seconds still on the
   * clock against the set the rest followed. A superset's first partner also stops the timer, by design, so
   * that path passes nothing — otherwise every pair would read as a skipped rest.
   */
  const stopRest = (skipped = false) => {
    const left = skipped && restEnds !== null ? Math.max(0, Math.round((restEnds - Date.now()) / 1000)) : 0;
    const i = restOf.current;
    const ex = i === null ? undefined : session.exercises[i];
    if (left > 0 && ex) {
      void updateEx(ex, (e) => {
        const last = [...e.actual].reverse().find((a) => a.done);
        return last ? { ...e, actual: e.actual.map((a) => (a.order === last.order ? { ...a, restCutSec: (a.restCutSec ?? 0) + left } : a)) } : e;
      });
    }
    setRestEnds(null);
    cancelAlert();
    void setMeta(META.restTimer, null);
  };

  // Story 24 (PB-5.7): supersets. The first of a pair goes straight to its partner; the round's rest
  // (the longer of the two) runs after the second. Split pairs stay apart for the rest of the cycle.
  const split = splitPairs(sessions, session.cycle);
  // Story 27 (OBS-5A88D2): which exercise's rest is running, for "I need more time".
  const restOf = useRef<number | null>(null);
  /**
   * Story 36 (OBS-C790AE): the screen's own state stays the live value and the stored copy is written
   * beside it; this reads that copy once, when the screen opens. A rest that is still running comes
   * back ticking, one that ended while he was away says "Time's up" if it just happened, and an older
   * one is forgotten. The 10 s push is scheduled on the Worker, so it arrived either way.
   */
  const storedRest = useMeta<StoredRest>(META.restTimer);
  const restRead = useRef(false);
  useEffect(() => {
    if (restRead.current || storedRest === undefined) return;
    restRead.current = true;
    if (!storedRest || storedRest.sessionId !== session.id) return;
    if (storedRest.endsAt > Date.now()) {
      setRestDur(storedRest.durSec);
      setRestEnds(storedRest.endsAt);
      restOf.current = storedRest.index;
      // Story 39 (W-A3): the alert the Worker is holding belongs to this rest, so Skip can cancel it
      // after a restart. Without this the flag came back false and Skip left the push to arrive.
      alertPending.current = true;
      return;
    }
    if (Date.now() - storedRest.endsAt < REST_BACK_MS) setTimesUp({ endedAt: storedRest.endsAt, shownAt: Date.now() });
    void setMeta(META.restTimer, null);
  }, [storedRest, session.id]);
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
      const { coachJson } = await import('../../../services/coachAi');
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
    /**
     * Story 39 (W-A4): the picked options are applied to the stored row, not to the whole session as
     * this screen last rendered it. `applyCheckin` wrote the screen's copy back wholesale, so reps
     * typed between opening the options and tapping Apply were overwritten by the copy from before
     * them. Only the exercises the options touch change, on whatever the row says now.
     */
    if (said !== undefined) {
      void update((s) => ({
        ...s,
        exercises: s.exercises.map((e, i) => {
          if (i !== pending.index) return e;
          const fixed = { ...e, actual: e.actual.map((a) => (a.order === pending.order ? { ...a, kg: said } : a)) };
          return applyTodayChange(fixed, exercise, bar, program.weightUnit);
        }),
      }));
      setPending(null);
      return;
    }
    void update((s) => {
      const atIndex = s.exercises[pending.index];
      const next = !atIndex || isNoChange(exercise) ? atIndex : applyTodayChange(atIndex, exercise, bar, program.weightUnit);
      return {
        ...s,
        exercises: addLaterRest(
          s.exercises.map((e, i) => (i === pending.index && next ? next : e)),
          pending.index,
          laterRestSec,
          bar,
          program.weightUnit,
        ),
      };
    });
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

  // Story 33 (PB-4.14, OBS-31490F): every few weeks the main lift's last work set is a test set, so his
  // reps-in-reserve gauge gets measured against the real end instead of guessed at forever.
  const mainEx = session.exercises.find((e) => e.slot === 'main');
  const testDue = !session.editing && !!mainEx && dueForTest(sessions, mainEx.exerciseId, session.date);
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
      // Story 33 (PB-4.14): mark the set the gap is read from, and date the next test. Only if he logged it.
      if (testDue) {
        done.exercises = done.exercises.map((e) =>
          e.slot === 'main' && e.actual.some((a) => a.done && a.reps !== null) ? { ...e, rirTest: true } : e,
        );
      }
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
      <Suspense fallback={null}>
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
      </Suspense>
    );
  }

  return (
    <div className="stack session">
      <header className="session-head">
        <div>
          <h2 className="pm-display">{t('home.workout.dayTitle', { day: session.day, lift: t(LIFT_KEY[lift]) })}</h2>
          <p className="small num">
            {t('home.workout.blockLine', { block: session.block, week: session.week })} ·{' '}
            {/* Story 31.2: a deload session says so, in the workout's blue. */}
            {session.week === DELOAD_WEEK && (
              <>
                <span className="deload-tag">{t('home.deload')}</span>{' '}·{' '}
              </>
            )}
            {session.editing ? t('session.editingLine', { date: fmtDate(session.date, 'weekday') }) : t('session.elapsed', { n: elapsedMin, est: session.estMinutes })}
          </p>
        </div>
        <UnitSwitch value={unit} onChange={setUnit} label={t('session.unitFirst')} />
      </header>
      {over && (
        <DialogBar speaker={t('coach.speaker')} live portrait={<GymCharacter pose="phone" scale={2} className="pm-dialog-portrait" />}>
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
          editing={!!session.editing}
          at={{ cycle: session.cycle, week: session.week }}
          day={session.day}
          block={session.block}
          unit={unit}
          bar={bar}
          onChange={(next, apply) => editExercise(i, next, apply)}
          onMachine={ex.slot === 'main' || !extrasReady || !extras.gyms ? undefined : () => setMachineOpen(machineOpen === i ? null : i)}
          machineHeld={ex.slot !== 'main' && !extrasReady}
          machinePanel={
            extras.gyms && (machineOpen === i || ex.machineId || lastMachine(ex)) ? (
              <Suspense fallback={<SlowPart />}>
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
          notice={
            calNote?.index === i
              ? calNote.text
              : testDue && ex.slot === 'main'
                ? t33s('cal.set.ask')
                : ex.slot === 'main' && mainLater
                  ? t22('order.afterWork')
                  : null
          }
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
      {restEnds !== null && <RestBar ends={restEnds} dur={restDur} onSkip={() => stopRest(true)} next={nextSetLine(session, program.weightUnit)} />}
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

/** The next set to do (first unticked set of a live exercise), for the "Time's up" line. */
export function nextSetLabel(session: WorkoutSession): { name: string; n: number } | null {
  for (const ex of session.exercises) {
    if (ex.skipped || ex.actual.some((a) => a.pain)) continue;
    const a = ex.actual.find((x) => !x.done);
    if (a) return { name: t(`exercise.${ex.exerciseId}` as StringKey), n: a.order + 1 };
  }
  return null;
}

/**
 * Story 39 (W-B13): the next set in one line for the rest bar -- "Next: set 4, 254 lb x 5". The weight
 * and reps come from the order, so it says what he is about to lift and not only which set it is.
 */
export function nextSetLine(session: WorkoutSession, unit: PlateUnit): string | null {
  for (const ex of session.exercises) {
    if (ex.skipped || ex.actual.some((a) => a.pain)) continue;
    const a = ex.actual.find((x) => !x.done);
    if (!a) continue;
    const p = ex.prescription.find((x) => x.order === a.order);
    const kg = p?.kg ?? a.kg;
    return kg != null
      ? t('session.restNextLoad', { n: a.order + 1, weight: fmtIn(kg, unit), reps: p?.repMax ?? p?.repMin ?? 0 })
      : t('session.restNext', { n: a.order + 1 });
  }
  return null;
}
