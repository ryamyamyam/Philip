/**
 * Story 28 (D-051): the Workout screen in "My own menu" mode (lazy). Start today's workout, add
 * exercises (Philip fills each from last time), log weight × reps, tick sets (rest timer, rest alert
 * and the optional iPhone timer as on Philip's plan), finish or discard.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { DialogBar } from '../../components/DialogBar';
import { GymCharacter } from '../../components/GymCharacter';
import { useToast } from '../../components/Toast';
import { newId } from '../../db/db';
import { deleteWorkoutSession, META, saveWorkoutSession } from '../../db/repo';
import type { SessionExercise, TrainingProgram, WorkoutSession } from '../../db/types';
import { useMeta } from '../../hooks/useData';
import { t, type StringKey } from '../../i18n';
import { todayYmd } from '../../lib/date';
import { fmtDate } from '../../lib/format';
import { parseDecimal } from '../../lib/numbers';
import { customById, customExercises } from '../../lib/training/custom';
import { EXERCISE_IDS } from '../../lib/training/exercises';
import type { PlateUnit } from '../../lib/training/plates';
import { fmtIn, fmtRest, fromDisplay, inputValue } from '../../views/workout/units';
import { IPHONE_TIMER_KEY, SHORTCUT_NAME, SHORTCUT_NAME_KEY, startIphoneTimer } from '../notifications/iphoneTimer';
import { beep, cancelRestAlert, pushConfig, type StoredSubscription } from '../notifications/restPush';
import { to } from './internal/i18n';
import './internal/own.css';
import { addSet, canTick, doneSets, finishOwn, infoOf, lastLog, newOwnSession, ownExercise, ownRange, recentExercises, removeSet, type NextStep } from './ownSession';
import '../../i18n/lazyEn';

export const exName = (id: string): string => customById(id)?.name ?? t(`exercise.${id}` as StringKey);

export default function OwnMenuView({ program, sessions }: { program: TrainingProgram; sessions: readonly WorkoutSession[] }) {
  const today = todayYmd();
  const open = sessions.find((s) => s.status === 'in_progress');
  const unit: PlateUnit = program.weightUnit;
  if (open && !open.own) {
    return (
      <DialogBar speaker={t('coach.speaker')} portrait={<GymCharacter pose="phone" scale={2} className="pm-dialog-portrait" />}>
        {to('philipOpen')}
      </DialogBar>
    );
  }
  if (open) return <OwnSession session={open} sessions={sessions} unit={unit} />;
  const doneToday = sessions.filter((s) => s.date === today && s.status === 'done');
  const recent = sessions.filter((s) => s.own && s.status === 'done').sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  return (
    <div className="stack own">
      <DialogBar speaker={t('coach.speaker')} portrait={<GymCharacter pose="cross-smug" scale={2} className="pm-dialog-portrait" />}>
        {doneToday.length ? to('doneToday', { n: doneToday.reduce((n, s) => n + doneSets(s), 0) }) : to('intro')}
      </DialogBar>
      {!doneToday.length && (
        <button type="button" className="btn btn-primary btn-block" data-testid="own-start" onClick={() => void saveWorkoutSession(newOwnSession(newId(), today, Date.now(), program.gymId))}>
          {to('start')}
        </button>
      )}
      <section className="card stack-sm" aria-labelledby="own-recent-h">
        <h2 id="own-recent-h" className="ex-name">
          {to('recentTitle')}
        </h2>
        {recent.length === 0 ? (
          <p className="small muted">{to('none')}</p>
        ) : (
          <ul className="own-recent">
            {recent.map((s) => (
              <li key={s.id} className="small">
                {to('recentLine', { date: fmtDate(s.date, 'short'), list: s.exercises.map((e) => exName(e.exerciseId)).join(', ') })}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function OwnSession({ session, sessions, unit }: { session: WorkoutSession; sessions: readonly WorkoutSession[]; unit: PlateUnit }) {
  const toast = useToast();
  const [steps, setSteps] = useState<Record<string, NextStep>>({});
  const [picking, setPicking] = useState(session.exercises.length === 0);
  const [discarding, setDiscarding] = useState(false);
  const [restEnds, setRestEnds] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const soundOff = useMeta<boolean>(META.restSound) === false;
  const sub = useMeta<StoredSubscription>(META.restAlertSub) ?? null;
  const iphoneTimer = useMeta<{ on: boolean }>(IPHONE_TIMER_KEY)?.on === true;
  const timerName = useMeta<string>(SHORTCUT_NAME_KEY) ?? SHORTCUT_NAME;
  const push = pushConfig();
  const alertPending = useRef(false);

  useEffect(() => {
    if (restEnds === null) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [restEnds]);
  useEffect(() => {
    if (restEnds === null || now < restEnds) return;
    setRestEnds(null);
    alertPending.current = false;
    if (!soundOff) {
      beep();
      navigator.vibrate?.([80, 60, 80]);
    }
  }, [now, restEnds, soundOff]);

  const save = (next: WorkoutSession) => void saveWorkoutSession(next);
  const setEx = (i: number, ex: SessionExercise) => save({ ...session, exercises: session.exercises.map((e, k) => (k === i ? ex : e)) });

  const cancelAlert = () => {
    if (alertPending.current && push && sub) void cancelRestAlert(push, sub);
    alertPending.current = false;
  };
  const startRest = (sec: number, nextName: string | null) => {
    const ends = Date.now() + sec * 1000;
    setNow(Date.now());
    setRestEnds(ends);
    // Inside the tap, so iOS lets the Shortcut open.
    if (iphoneTimer) startIphoneTimer(sec, timerName);
    if (push && sub) {
      alertPending.current = true;
      void import('../notifications/reminders').then((m) => m.scheduleRest(push, sub, ends, nextName ? { name: nextName, n: 1 } : null, t('session.timesUp'), ''));
    }
  };

  const add = (id: string) => {
    const { ex, step } = ownExercise(sessions, id, unit, true, session.id);
    setSteps((cur) => ({ ...cur, [id]: step }));
    save({ ...session, exercises: [...session.exercises, ex] });
    setPicking(false);
  };
  const finish = () => {
    if (doneSets(session) === 0) {
      toast(to('nothingDone'));
      return;
    }
    cancelAlert();
    setRestEnds(null);
    save(finishOwn(session, Date.now()));
    toast(to('finished'));
  };

  const left = restEnds !== null ? Math.max(0, Math.ceil((restEnds - now) / 1000)) : 0;
  return (
    <div className="stack own">
      <header className="session-head">
        <h2 className="ex-name">{to('title')}</h2>
        <p className="small muted">{fmtDate(session.date, 'long')}</p>
      </header>
      {session.exercises.map((ex, i) => (
        <OwnCard
          key={`${ex.exerciseId}-${i}`}
          ex={ex}
          step={steps[ex.exerciseId]}
          last={lastLog(sessions, ex.exerciseId, session.id)}
          unit={unit}
          onChange={(next) => setEx(i, next)}
          onRemove={() => save({ ...session, exercises: session.exercises.filter((_, k) => k !== i) })}
          onTicked={() => {
            const rest = ex.prescription[0]?.restSec ?? 90;
            const more = ex.actual.filter((a) => !a.done).length > 1;
            const nextEx = more ? ex : session.exercises[i + 1];
            startRest(rest, nextEx ? exName(nextEx.exerciseId) : null);
          }}
        />
      ))}
      {picking ? (
        <Picker sessions={sessions} taken={session.exercises.map((e) => e.exerciseId)} onPick={add} onClose={() => setPicking(false)} />
      ) : (
        <button type="button" className="btn btn-secondary btn-block" data-testid="own-add" onClick={() => setPicking(true)}>
          {to('add')}
        </button>
      )}
      {restEnds !== null && (
        <div className="rest-bar" role="timer" aria-live="off">
          <span className="num">{to('rest', { time: fmtRest(left) })}</span>
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            onClick={() => {
              cancelAlert();
              setRestEnds(null);
            }}
          >
            {to('restSkip')}
          </button>
        </div>
      )}
      <button type="button" className="btn btn-primary btn-block" data-testid="own-finish" onClick={finish}>
        {to('finish')}
      </button>
      <button type="button" className="btn btn-ghost btn-block" onClick={() => setDiscarding(true)}>
        {to('discard')}
      </button>
      {discarding && (
        <ConfirmDialog
          title={to('discardTitle')}
          body={<p>{to('discardBody')}</p>}
          confirmLabel={to('discardConfirm')}
          destructive
          onConfirm={() => {
            setDiscarding(false);
            cancelAlert();
            void deleteWorkoutSession(session.id);
          }}
          onCancel={() => setDiscarding(false)}
        />
      )}
    </div>
  );
}

function OwnCard({
  ex,
  step,
  last,
  unit,
  onChange,
  onRemove,
  onTicked,
}: {
  ex: SessionExercise;
  step: NextStep | undefined;
  last: { date: string; sets: { kg: number | null; reps: number | null }[] } | null;
  unit: PlateUnit;
  onChange: (ex: SessionExercise) => void;
  onRemove: () => void;
  onTicked: () => void;
}) {
  const info = infoOf(ex.exerciseId);
  const bw = !!info.bodyweight;
  const { repMin, repMax } = ownRange(ex.exerciseId);
  const lastText = last
    ? last.sets.map((s) => `${s.kg && s.kg > 0 ? `${fmtIn(s.kg, unit)} × ` : ''}${s.reps ?? '–'}`).join(', ')
    : null;
  const anyDone = ex.actual.some((a) => a.done);
  return (
    <section className="card ex-card" aria-label={exName(ex.exerciseId)}>
      <header className="ex-head">
        <h3 className="ex-name">{exName(ex.exerciseId)}</h3>
      </header>
      <div className="ex-orders">
        <p className="small num">{info.timed ? to('rangeTimed', { min: repMin, max: repMax }) : to('range', { min: repMin, max: repMax })}</p>
        <p className="small">{last && lastText ? to('last', { date: fmtDate(last.date, 'short'), sets: lastText }) : to('first', { reps: repMax })}</p>
        {step && step !== 'first' && <p className="small">{to(`step.${step}`)}</p>}
      </div>
      <ol className="ex-sets">
        {ex.actual.map((a, j) => (
          <SetRow
            key={a.order}
            n={j + 1}
            kg={a.kg}
            reps={a.reps}
            target={ex.prescription[j]?.targetReps ?? null}
            done={a.done}
            bodyweight={bw}
            timed={!!info.timed}
            unit={unit}
            onChange={(kg, reps) =>
              // A weight typed on a set carries to the later sets that have none yet.
              onChange({ ...ex, actual: ex.actual.map((x, k) => (k === j ? { ...x, kg, reps } : k > j && !x.done && x.kg === null && kg !== null ? { ...x, kg } : x)) })
            }
            onTick={() => {
              const nowDone = !a.done;
              if (nowDone && !canTick(a, bw)) return;
              onChange({ ...ex, actual: ex.actual.map((x, k) => (k === j ? { ...x, done: nowDone, ...(nowDone ? { doneAt: Date.now() } : {}) } : x)) });
              if (nowDone) onTicked();
            }}
          />
        ))}
      </ol>
      <div className="ex-actions">
        <button type="button" className="btn btn-sm btn-secondary" onClick={() => onChange(addSet(ex))}>
          {to('addSet')}
        </button>
        {ex.actual.length > 1 && !ex.actual[ex.actual.length - 1]?.done && (
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => onChange(removeSet(ex))}>
            {to('removeSet')}
          </button>
        )}
        {!anyDone && (
          <button type="button" className="btn btn-sm btn-ghost" onClick={onRemove}>
            {to('removeEx')}
          </button>
        )}
      </div>
    </section>
  );
}

function SetRow({
  n,
  kg,
  reps,
  target,
  done,
  bodyweight,
  timed,
  unit,
  onChange,
  onTick,
}: {
  n: number;
  kg: number | null;
  reps: number | null;
  target: number | null;
  done: boolean;
  bodyweight: boolean;
  timed: boolean;
  unit: PlateUnit;
  onChange: (kg: number | null, reps: number | null) => void;
  onTick: () => void;
}) {
  const [w, setW] = useState(() => inputValue(kg, unit));
  const [r, setR] = useState(() => (reps === null ? '' : String(reps)));
  const wRef = useRef<HTMLInputElement>(null);
  // A weight carried in from an earlier set shows here (never while he is typing in this box).
  useEffect(() => {
    if (document.activeElement !== wRef.current) setW(inputValue(kg, unit));
  }, [kg, unit]);
  const commit = (ws: string, rs: string) => {
    const wv = parseDecimal(ws);
    const rv = parseDecimal(rs);
    if ((wv !== null && !Number.isFinite(wv)) || (rv !== null && !Number.isFinite(rv))) return;
    onChange(wv === null ? null : fromDisplay(wv, unit), rv === null ? null : Math.round(rv));
  };
  return (
    <li className={`set-row own-set${done ? ' is-done' : ''}`}>
      <span className="set-n">{to('setN', { n })}</span>
      <label className="field">
        <span className="field-label">{to('weight', { unit })}</span>
        <input
          ref={wRef}
          className="input num"
          inputMode="decimal"
          value={w}
          disabled={done}
          placeholder={bodyweight ? '0' : ''}
          onChange={(e) => {
            setW(e.target.value);
            commit(e.target.value, r);
          }}
        />
      </label>
      <label className="field">
        <span className="field-label">{to(timed ? 'secs' : 'reps')}</span>
        <input
          className="input num"
          inputMode="numeric"
          value={r}
          disabled={done}
          placeholder={target !== null ? String(target) : ''}
          onChange={(e) => {
            setR(e.target.value);
            commit(w, e.target.value);
          }}
        />
      </label>
      <button type="button" className="btn btn-sm set-check" aria-pressed={done} disabled={!done && !canTick({ order: n, kg, reps, done, pain: false, copiedFromOrder: false }, bodyweight)} onClick={onTick}>
        {to(done ? 'untick' : 'tick')}
      </button>
    </li>
  );
}

function Picker({ sessions, taken, onPick, onClose }: { sessions: readonly WorkoutSession[]; taken: readonly string[]; onPick: (id: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const recent = useMemo(() => recentExercises(sessions).filter((id) => !taken.includes(id)), [sessions, taken]);
  const all = useMemo(() => [...customExercises().map((c) => c.id), ...EXERCISE_IDS].filter((id) => !taken.includes(id)), [taken]);
  const needle = q.trim().toLowerCase();
  const matches = needle ? all.filter((id) => exName(id).toLowerCase().includes(needle)).slice(0, 12) : [];
  const list = (ids: readonly string[]) => (
    <ul className="own-pick">
      {ids.map((id) => (
        <li key={id}>
          <button type="button" className="btn btn-sm btn-secondary btn-block own-pick-btn" onClick={() => onPick(id)}>
            {exName(id)}
          </button>
        </li>
      ))}
    </ul>
  );
  return (
    <section className="card stack-sm" aria-label={to('add')} data-testid="own-picker">
      <label className="field">
        <span className="field-label">{to('search')}</span>
        <input className="input" value={q} autoFocus onChange={(e) => setQ(e.target.value)} />
      </label>
      {needle ? (
        matches.length ? (
          <>
            <p className="ex-label">{to('results')}</p>
            {list(matches)}
          </>
        ) : (
          <p className="small muted">{to('noMatch')}</p>
        )
      ) : (
        recent.length > 0 && (
          <>
            <p className="ex-label">{to('recent')}</p>
            {list(recent)}
          </>
        )
      )}
      <button type="button" className="btn btn-sm btn-ghost" onClick={onClose}>
        {to('close')}
      </button>
    </section>
  );
}
