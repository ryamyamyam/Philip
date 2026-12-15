import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { takeFocusEditorRequest } from './workout/focusOpen';
import { SwapMore } from './workout/SwapMore';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { newId } from '../db/db';
import { addTm, META, resetTrainingProgram, setMeta, saveWorkoutSession, setSlotChoice, setTrainingDays, updateProfile, updateTrainingProgram } from '../db/repo';
import type { IsoWeekday, TrainingProgram, WorkoutSession } from '../db/types';
import { t17 } from '../i18n/s17';
import { defaultDaysFor, squatRdlTooClose, trainingDaysOrDefault } from '../lib/training/schedule';
import { YourTime } from './goal/YourTime';
import { useCycles, useMeta, useProfile, useSlotChoices, useTrainingProgram, useWorkoutSessions } from '../hooks/useData';
import { t20 } from '../i18n/s20';
import { t24 } from '../i18n/s24';
import { extraSlotsFor, focusSlotFor } from '../lib/training/focusSlots';
import { focusSummary, muscleName } from './workout/focusCopy';
import { isStandalone } from '../lib/pwa';
import { t27 } from '../i18n/s27';
import { pushConfig, pushSupported, scheduleRestAlert, subscribeRestAlerts, unsubscribeRestAlerts, type StoredSubscription } from '../features/notifications/restPush';
import { t, type StringKey } from '../i18n';
import { tp, type PlaybookKey } from '../i18n/playbook';
import { todayYmd } from '../lib/date';
import { parseDecimal } from '../lib/numbers';
import { exerciseFor, isExtraSlot, menuSlot, slotKey, type ExerciseId, type Slot } from '../lib/training/exercises';
import { KG_PLATES, LB_PLATES, type PlateUnit } from '../lib/training/plates';
import { blockForCycle, epley, LIFTS, tmFromOneRm, type Block, type Day, type LiftId } from '../lib/training/program';
import { useUI } from '../ui';
import { UnitSwitch } from './workout/SetupView';
import { TreadmillSettings } from './TreadmillSettings';
import { fmtIn, fromDisplay } from './workout/units';

// Story 20 (PB-4.9): the Focus editor and planner load only when opened.
const FocusSettings = lazy(() => import('./workout/FocusSettings'));
// Story 23 (D-046): gyms and their machines.
const GymSettings = lazy(() => import('./workout/GymSettings'));
// Story 23 (D-046 addendum): reminders (meals, workout still open, sound).
const ReminderSettings = lazy(() => import('../features/notifications/ReminderSettings'));

const LIFT_KEY: Record<LiftId, StringKey> = { squat: 'exercise.squat', bench: 'exercise.bench', rdl: 'exercise.rdl', ohp: 'exercise.ohp' };
const exName = (id: string) => t(`exercise.${id}` as StringKey);

/** Settings › Training (Story 5 §7, T-014). */
export function TrainingSettings() {
  const program = useTrainingProgram();
  const sessions = useWorkoutSessions();
  const choices = useSlotChoices();
  const { navigate } = useUI();
  if (program === undefined || !sessions || !choices) return null;
  return (
    // OBS-46BCAD: the Settings group around it is the "Training" region and header.
    <div className="stack">
      {/* Story 21: Focus first (it was easy to miss near the bottom). */}
      {program && <Focus program={program} sessions={sessions} choices={Object.fromEntries(choices.map((c) => [c.slotKey, c.exerciseId])) as Record<string, ExerciseId>} />}
      <TrainingAge />
      {!program ? (
        <button type="button" className="btn btn-secondary btn-block" onClick={() => navigate('workout')}>
          {t('training.setUp')}
        </button>
      ) : (
        <>
          <YourTime program={program} />
          <TrainingDays key={trainingDaysOrDefault(program.trainingDays).join()} program={program} />
          <RestSettings />
          <Retest program={program} />
          <BarSettings program={program} />
          <Suspense fallback={null}>
            <GymSettings program={program} />
          </Suspense>
          <TreadmillSettings program={program} />
          <Menu program={program} choices={Object.fromEntries(choices.map((c) => [c.slotKey, c.exerciseId])) as Record<string, ExerciseId>} />
          <Danger program={program} sessions={sessions} />
        </>
      )}
    </div>
  );
}

/** Story 20 (PB-4.9): Focus — the current setting in one line, and the editor (lazy). */
function Focus({ program, sessions, choices }: { program: TrainingProgram; sessions: readonly WorkoutSession[]; choices: Record<string, ExerciseId> }) {
  const cycles = useCycles();
  // Story 21: Workout › Cycle plan › Focus lands here with the editor open.
  const [open, setOpen] = useState(takeFocusEditorRequest);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (open) ref.current?.scrollIntoView?.({ block: 'start' });
  }, []); // only on arrival
  const summary = focusSummary(program.focus?.levels);
  return (
    <section ref={ref} className="stack-sm" aria-labelledby="focus-h" data-testid="focus-card">
      <h3 id="focus-h">{t20('focus.title')}</h3>
      {open && cycles ? (
        <Suspense fallback={null}>
          <FocusSettings program={program} cycles={cycles} sessions={sessions} choices={choices} onClose={() => setOpen(false)} />
        </Suspense>
      ) : (
        <>
          <p className="small">{summary ?? t20('focus.summaryAll')}</p>
          {program.focus?.replan && <p className="small">{t24('focus.replan')}</p>}
          {summary && program.focus && <p className="small muted num">{t20('focus.summaryFrom', { w: program.focus.from.week, c: program.focus.from.cycle })}</p>}
          <button type="button" className="btn btn-secondary btn-block" onClick={() => setOpen(true)} data-testid="focus-open">
            {t20('focus.open')}
          </button>
        </>
      )}
    </section>
  );
}

/** Story 16 (PB-2.3): years of consistent lifting (sets the bulk pace), and the 0.16 playbook update sheet. */
function TrainingAge() {
  const profile = useProfile();
  const toast = useToast();
  const { openSheet } = useUI();
  const years = profile?.trainingYears ?? null;
  const opts: { key: PlaybookKey; v: number }[] = [
    { key: 'training.years.lt1', v: 0.5 },
    { key: 'training.years.1to3', v: 2 },
    { key: 'training.years.gt3', v: 5 },
  ];
  const band = years === null ? null : years < 1 ? 0.5 : years <= 3 ? 2 : 5;
  return (
    <div className="stack-sm" role="group" aria-labelledby="years-h">
      <h3 id="years-h">{tp('training.years')}</h3>
      <p className="small muted">{tp('training.yearsHint')}</p>
      <div className="days-row">
        {opts.map((o) => (
          <button
            key={o.key}
            type="button"
            className="btn btn-sm btn-secondary"
            aria-pressed={band === o.v}
            onClick={() => void updateProfile({ trainingYears: o.v }).then(() => toast(tp('training.yearsSaved')))}
          >
            {tp(o.key)}
          </button>
        ))}
      </div>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => openSheet({ kind: 'playbook' })}>
        {tp('training.playbookSheet')}
      </button>
    </div>
  );
}

/** Story 6 §8: rest-end beep and push alerts (this device only; not in backups). */
function RestSettings() {
  const toast = useToast();
  const soundOff = useMeta<boolean>(META.restSound) === false;
  const sub = useMeta<StoredSubscription>(META.restAlertSub) ?? null;
  const cfg = pushConfig();
  const [busy, setBusy] = useState(false);
  const [sound, setSound] = useState<boolean | null>(null);
  const installed = isStandalone();
  const turnOn = async () => {
    if (!cfg) return;
    setBusy(true);
    const r = await subscribeRestAlerts(cfg);
    setBusy(false);
    if (r.ok) {
      await setMeta(META.restAlertSub, r.sub);
      toast(t('training.restAlertsOn'));
      // Story 23: reminders ride on the same subscription.
      void import('../features/notifications/reminders').then((m) => m.resyncReminders());
    } else toast(t(r.reason === 'denied' ? 'training.restAlertsDenied' : 'training.restAlertsError'));
  };
  const turnOff = async () => {
    if (sub) void import('../features/notifications/reminders').then((m) => m.stopReminders(sub));
    await unsubscribeRestAlerts();
    await setMeta(META.restAlertSub, null);
    toast(t('training.restAlertsOff'));
  };
  // Story 27 (OBS-7E4681): the test says whether the push reached this phone, not only that it was sent.
  const health = useMeta<{ health: string; at: number }>('pushHealth')?.health ?? null;
  const [testState, setTestState] = useState<'idle' | 'waiting' | 'arrived' | 'missing'>('idle');
  const test = async () => {
    if (!cfg || !sub) return;
    const ok = await scheduleRestAlert(cfg, sub, Date.now() + 5000, t('session.timesUp'), t('training.restAlertsTestBody'));
    if (!ok) {
      toast(t('training.restAlertsOffline'));
      return;
    }
    toast(t('training.restAlertsTestSent'));
    setTestState('waiting');
    const sw = navigator.serviceWorker;
    let done = false;
    const onMsg = (e: MessageEvent) => {
      if ((e.data as { type?: string } | null)?.type !== 'push-seen' || done) return;
      done = true;
      setTestState('arrived');
      sw?.removeEventListener('message', onMsg);
    };
    sw?.addEventListener('message', onMsg);
    window.setTimeout(() => {
      sw?.removeEventListener('message', onMsg);
      if (!done) setTestState('missing');
    }, 25_000);
  };
  /** A fresh subscription from a tap (iOS asks nothing when already allowed), then settings to the Worker. */
  const reconnect = async () => {
    if (!cfg) return;
    setBusy(true);
    if (sub) void import('../features/notifications/reminders').then((m) => m.stopReminders(sub));
    await unsubscribeRestAlerts();
    const r = await subscribeRestAlerts(cfg);
    setBusy(false);
    if (!r.ok) {
      toast(t(r.reason === 'denied' ? 'training.restAlertsDenied' : 'training.restAlertsError'));
      return;
    }
    await setMeta(META.restAlertSub, r.sub);
    await setMeta('pushHealth', { health: 'ok', at: Date.now() });
    setTestState('idle');
    void import('../features/notifications/reminders').then((m) => m.resyncReminders());
    toast(t27('push.reconnected'));
  };
  return (
    <div className="stack-sm" role="group" aria-labelledby="rest-h">
      <h3 id="rest-h">{t('training.rest')}</h3>
      <label className="review-item">
        <input
          type="checkbox"
          checked={sound ?? !soundOff}
          onChange={(e) => {
            setSound(e.target.checked);
            void setMeta(META.restSound, e.target.checked);
          }}
        />
        <span>{t('training.restSound')}</span>
      </label>
      {cfg && pushSupported() && (
        <div className="stack-sm">
          <label className="review-item">
            <input
              type="checkbox"
              checked={sub !== null}
              disabled={busy || (!installed && sub === null)}
              onChange={(e) => void (e.target.checked ? turnOn() : turnOff())}
            />
            <span>{t('training.restAlerts')}</span>
          </label>
          <p className="small muted">{installed || sub ? t('training.restAlertsHint') : t('training.restAlertsInstall')}</p>
          {sub && (health === 'blocked' || health === 'lost') && (
            <p className="small" role="status" data-testid="push-health">
              {t27(health === 'blocked' ? 'push.blocked' : 'push.lost')}
            </p>
          )}
          {sub && testState !== 'idle' && (
            <p className="small" role="status" aria-live="polite" data-testid="push-test">
              {t27(testState === 'waiting' ? 'push.waiting' : testState === 'arrived' ? 'push.arrived' : 'push.missing')}
            </p>
          )}
          {sub && (
            <div className="row">
              <button type="button" className="btn btn-secondary" onClick={() => void test()}>
                {t('training.restAlertsTest')}
              </button>
              {(health === 'lost' || testState === 'missing') && (
                <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void reconnect()}>
                  {t27('push.reconnect')}
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {cfg && pushSupported() && (
        <Suspense fallback={null}>
          <ReminderSettings alertsOn={sub !== null} />
        </Suspense>
      )}
    </div>
  );
}

/** Story 6 §3.1: the weekdays Philip plans workout dates on. As many as "Your time" says (Story 12: 3–5, default 4). */
function TrainingDays({ program }: { program: TrainingProgram }) {
  const toast = useToast();
  const [days, setDays] = useState<IsoWeekday[]>(() => trainingDaysOrDefault(program.trainingDays));
  const count = trainingDaysOrDefault(program.trainingDays).length;
  const pick = defaultDaysFor(count);
  const isPick = (d: readonly IsoWeekday[]) => d.length === pick.length && d.every((x) => pick.includes(x));
  const toggle = (d: IsoWeekday) => setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort((a, b) => a - b)));
  const ok = days.length === count;
  return (
    <div className="stack-sm" role="group" aria-labelledby="days-h">
      <h3 id="days-h">{t('training.days')}</h3>
      <p className="small muted">{t('training.daysHint', { n: count })}</p>
      <div className="days-row">
        {([1, 2, 3, 4, 5, 6, 7] as const).map((d) => (
          <button key={d} type="button" className="btn btn-sm btn-secondary day-toggle" aria-pressed={days.includes(d)} onClick={() => toggle(d)}>
            {t(`training.wd.${d}` as StringKey)}
          </button>
        ))}
      </div>
      <p className="small num" aria-live="polite">
        {isPick(days) ? t('training.daysPick') : t('training.daysCount', { n: days.length, of: count })}
      </p>
      {ok && squatRdlTooClose(days) && <p className="small">{t('training.daysClose')}</p>}
      <div className="ex-actions">
        <button
          type="button"
          className="btn btn-secondary"
          disabled={!ok}
          onClick={() => ok && void setTrainingDays(isPick(days) && count === 4 ? null : days).then(() => toast(program.carbDays !== false ? t17('training.daysSavedFood') : t('training.daysSaved')))}
        >
          {t('training.daysSave')}
        </button>
        {!isPick(days) && (
          <button type="button" className="btn btn-ghost" onClick={() => setDays(pick)}>
            {t('training.daysUsePick')}
          </button>
        )}
      </div>
    </div>
  );
}

function Retest({ program }: { program: TrainingProgram }) {
  const toast = useToast();
  const [lift, setLift] = useState<LiftId>('squat');
  const [unit, setUnit] = useState<PlateUnit>('kg');
  const [w, setW] = useState('');
  const [r, setR] = useState('');
  const kg = parseDecimal(w);
  const reps = parseDecimal(r);
  const ok = kg !== null && Number.isFinite(kg) && kg > 0 && reps !== null && Number.isInteger(reps) && reps >= 3 && reps <= 10;
  const tm = ok ? tmFromOneRm(epley(fromDisplay(kg, unit), reps)) : null;
  return (
    <div className="stack-sm">
      <div className="setup-head">
        <h3>{t('training.retest')}</h3>
        <UnitSwitch value={unit} onChange={setUnit} label={t('setup.entryUnit')} />
      </div>
      <p className="small muted">{t('training.retestHint')}</p>
      <div className="segmented segmented-sm" role="radiogroup" aria-label={t('training.lift')}>
        {LIFTS.map((l) => (
          <button key={l} type="button" role="radio" aria-checked={lift === l} onClick={() => setLift(l)}>
            {t(`training.liftShort.${l}` as StringKey)}
          </button>
        ))}
      </div>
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
      {tm !== null && <p className="num small">{t('calib.result', { tm: fmtIn(tm, unit) })}</p>}
      <button
        type="button"
        className="btn btn-secondary btn-block"
        disabled={tm === null}
        onClick={() => {
          if (tm === null) return;
          void addTm({ lift, tmKg: tm, effectiveCycle: Math.max(1, program.currentCycle), reason: 'retest' }).then(() => {
            toast(t('training.retestSaved', { lift: t(LIFT_KEY[lift]) }));
            setW('');
            setR('');
          });
        }}
      >
        {t('training.retestSave')}
      </button>
    </div>
  );
}

function BarSettings({ program }: { program: TrainingProgram }) {
  const toast = useToast();
  const [bar, setBar] = useState(String(program.bar.barKg));
  const [plateUnit, setPlateUnit] = useState<PlateUnit>(program.bar.plateUnit);
  const barKg = parseDecimal(bar);
  const ok = barKg !== null && Number.isFinite(barKg) && barKg >= 5 && barKg <= 30;
  return (
    <div className="stack-sm">
      <h3>{t('setup.bar')}</h3>
      <label className="field">
        <span className="field-label">{t('setup.barKg')}</span>
        <input className="input num" inputMode="decimal" value={bar} aria-invalid={!ok || undefined} onChange={(e) => setBar(e.target.value)} />
      </label>
      <div className="setup-head">
        <span className="field-label">{t('setup.plates')}</span>
        <UnitSwitch value={plateUnit} onChange={setPlateUnit} label={t('setup.plates')} />
      </div>
      <button
        type="button"
        className="btn btn-secondary btn-block"
        disabled={!ok}
        onClick={() =>
          ok &&
          void updateTrainingProgram({
            bar: { barKg, plateUnit, plates: [...(plateUnit === 'lb' ? LB_PLATES : KG_PLATES)] },
            weightUnit: plateUnit,
          }).then(() => toast(t('training.barSaved')))
        }
      >
        {t('training.barSave')}
      </button>
    </div>
  );
}

function Menu({ program, choices }: { program: TrainingProgram; choices: Record<string, ExerciseId> }) {
  const [day, setDay] = useState<Day>(1);
  const [block, setBlock] = useState<Block>(blockForCycle(Math.max(1, program.currentCycle)));
  return (
    <div className="stack-sm">
      <h3>{t('training.menu')}</h3>
      <p className="small muted">{t('training.menuHint')}</p>
      <div className="segmented segmented-sm" role="radiogroup" aria-label={t('training.day')}>
        {([1, 2, 3, 4] as const).map((d) => (
          <button key={d} type="button" role="radio" aria-checked={day === d} onClick={() => setDay(d)}>
            {t('plan.dayN', { n: d })}
          </button>
        ))}
      </div>
      <div className="segmented segmented-sm" role="radiogroup" aria-label={t('training.block')}>
        {(['A', 'B', 'C', 'D'] as const).map((b) => (
          <button key={b} type="button" role="radio" aria-checked={block === b} onClick={() => setBlock(b)}>
            {t('training.blockN', { b })}
          </button>
        ))}
      </div>
      {/* Story 21: extra Focus exercises (C1, …) are listed after B. */}
      {(['A1', 'A2', 'B', ...(extraSlotsFor(day, block) as Slot[])] as Slot[]).map((slot) => {
        const m = menuSlot(day, slot, block);
        const current = exerciseFor(day, slot, block, choices);
        // Story 20 (PB-4.9): what the focus changed in this slot.
        const f = focusSlotFor(day, slot, block);
        return (
          <fieldset key={slot} className="setup-lift">
            <legend>{isExtraSlot(slot) ? t('session.slot.extra') : t(`session.slot.${slot}` as StringKey)}</legend>
            {f && (
              <p className="small focus-tag" data-testid="focus-tag">
                <span className="pm-pill">{f.kind !== 'sets' ? t20('focus.tagMoved', { m: muscleName(f.muscle), n: f.sets }) : t20('focus.tagSets', { n: f.sets, was: f.setsWas })}</span>
              </p>
            )}
            <div className="menu-options" role="radiogroup" aria-label={isExtraSlot(slot) ? `${t('session.slot.extra')} ${slot}` : t(`session.slot.${slot}` as StringKey)}>
              {[m.pick, ...m.swaps].map((id) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={current === id}
                  className="btn btn-sm btn-secondary menu-option"
                  onClick={() => void setSlotChoice(slotKey(day, slot, block), id)}
                >
                  {current === id && <Icon name="check" />} {exName(id)}
                  {id === m.pick ? ` · ${t('session.philipsPick')}` : ''}
                </button>
              ))}
              <SwapMore day={day} slot={slot} block={block} current={current} radio onPick={(id) => void setSlotChoice(slotKey(day, slot, block), id)} />
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}

function Danger({ program, sessions }: { program: TrainingProgram; sessions: readonly WorkoutSession[] }) {
  const toast = useToast();
  const [confirm, setConfirm] = useState<'next' | 'reset' | null>(null);
  // Ends the cycle early: an open session is closed as done (its log is kept), every day not yet
  // trained is recorded as skipped, and Workout moves on to the next cycle's briefing.
  const skipRest = async () => {
    const c = program.currentCycle;
    if (c < 1) return;
    const now = Date.now();
    for (const s of sessions) {
      if (s.cycle === c && s.status === 'in_progress') await saveWorkoutSession({ ...s, status: 'done', finishedAt: now });
    }
    for (const week of [1, 2, 3, 4] as const) {
      for (const day of [1, 2, 3, 4] as const) {
        if (sessions.some((s) => s.cycle === c && s.week === week && s.day === day)) continue;
        await saveWorkoutSession({
          id: newId(),
          date: todayYmd(),
          cycle: c,
          block: blockForCycle(c),
          week,
          day,
          status: 'skipped',
          estMinutes: 0,
          startedAt: now,
          finishedAt: now,
          exercises: [],
        });
      }
    }
  };
  return (
    <div className="stack-sm">
      {program.currentCycle > 0 && (
        <button type="button" className="btn btn-secondary btn-block" onClick={() => setConfirm('next')}>
          {t('training.nextNow')}
        </button>
      )}
      <button type="button" className="btn btn-danger btn-block" onClick={() => setConfirm('reset')}>
        {t('training.reset')}
      </button>
      {confirm === 'next' && (
        <ConfirmDialog
          title={t('training.nextNowTitle')}
          body={<p>{t('training.nextNowBody')}</p>}
          confirmLabel={t('training.nextNowConfirm')}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            void skipRest().then(() => toast(t('training.nextNowDone')));
          }}
        />
      )}
      {confirm === 'reset' && (
        <ConfirmDialog
          title={t('training.resetTitle')}
          body={<p>{t('training.resetBody')}</p>}
          confirmLabel={t('training.resetConfirm')}
          destructive
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            void resetTrainingProgram().then(() => toast(t('training.resetDone')));
          }}
        />
      )}
    </div>
  );
}
