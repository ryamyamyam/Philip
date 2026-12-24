/**
 * Settings › Training › Rest timer and notifications (Story 6 §8; moved out of TrainingSettings in
 * Story 28, D-051). Lazy chunk. Beep, rest alerts on/off, Reconnect, the step-by-step "Check
 * notifications", the optional iPhone timer, then the reminders. All device-only (not in backups).
 */
import { Suspense, useState } from 'react';
import { useToast } from '../../components/Toast';
import { META, setMeta } from '../../db/repo';
import { useMeta } from '../../hooks/useData';
import { t } from '../../i18n';
import { isStandalone } from '../../lib/pwa';
import { runCheck, workerFetch, type Step } from './check';
import { tn, type NotifSettingsKey } from './internal/i18nSettings';
import './internal/notifications.css';
import { IPHONE_TIMER_KEY, SHORTCUT_NAME, SHORTCUT_NAME_KEY, startIphoneTimer } from './iphoneTimer';
import { PUSH_HEALTH_KEY, resyncReminders, stopReminders } from './reminders';
import { pushConfig, pushSupported, subscribeRestAlerts, unsubscribeRestAlerts, type StoredSubscription } from './restPush';
import { lazyRetry } from '../../lib/lazyRetry';
import '../../i18n/lazyEn';

const ReminderSettings = lazyRetry(() => import('./ReminderSettings'));

/** Resolves true when the service worker reports a push within `ms`. */
function waitForPush(ms = 25_000): Promise<boolean> {
  const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
  if (!sw) return Promise.resolve(false);
  return new Promise((done) => {
    const onMsg = (e: MessageEvent) => {
      if ((e.data as { type?: string } | null)?.type !== 'push-seen') return;
      sw.removeEventListener('message', onMsg);
      clearTimeout(timer);
      done(true);
    };
    const timer = setTimeout(() => {
      sw.removeEventListener('message', onMsg);
      done(false);
    }, ms);
    sw.addEventListener('message', onMsg);
  });
}

export default function NotificationSettings() {
  const toast = useToast();
  const soundOff = useMeta<boolean>(META.restSound) === false;
  const sub = useMeta<StoredSubscription>(META.restAlertSub) ?? null;
  const health = useMeta<{ health: string; at: number }>(PUSH_HEALTH_KEY)?.health ?? null;
  const timerOn = useMeta<{ on: boolean }>(IPHONE_TIMER_KEY)?.on === true;
  const cfg = pushConfig();
  const [busy, setBusy] = useState(false);
  const [sound, setSound] = useState<boolean | null>(null);
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [checking, setChecking] = useState(false);
  const installed = isStandalone();

  const connect = async (): Promise<boolean> => {
    if (!cfg) return false;
    setBusy(true);
    const r = await subscribeRestAlerts(cfg);
    setBusy(false);
    if (!r.ok) {
      toast(tn(r.reason === 'denied' ? 'alerts.denied' : 'alerts.error'));
      return false;
    }
    await setMeta(META.restAlertSub, r.sub);
    await setMeta(PUSH_HEALTH_KEY, { health: 'ok', at: Date.now() });
    // Story 23: reminders ride on the same subscription.
    void resyncReminders();
    return true;
  };
  const turnOn = async () => {
    if (await connect()) toast(tn('alerts.on'));
  };
  const turnOff = async () => {
    if (sub) void stopReminders(sub);
    await unsubscribeRestAlerts();
    await setMeta(META.restAlertSub, null);
    toast(tn('alerts.off'));
  };
  /** A fresh subscription from a tap (iOS asks nothing when already allowed), then settings to the Worker. */
  const reconnect = async () => {
    if (sub) void stopReminders(sub);
    await unsubscribeRestAlerts();
    if (await connect()) {
      setSteps(null);
      toast(tn('push.reconnected'));
    }
  };
  const check = async () => {
    setChecking(true);
    setSteps([]);
    const perm: NotificationPermission | 'unsupported' = pushSupported() ? Notification.permission : 'unsupported';
    await runCheck(
      {
        configured: cfg,
        installed,
        permission: perm,
        online: navigator.onLine,
        sub,
        lost: health === 'lost' || health === 'blocked',
        fetch: (url, init) => workerFetch(url, init),
        waitArrive: () => waitForPush(),
        title: t('session.timesUp'),
        body: tn('alerts.testBody'),
        now: () => Date.now(),
      },
      (s) => setSteps((cur) => [...(cur ?? []), s]),
    );
    setChecking(false);
  };
  const failed = steps?.find((s) => !s.ok);
  const reconnectFix = failed && (failed.fix === 'askAgain' || failed.fix === 'lostSub' || failed.fix === 'notArrived' || failed.fix === 'keyMismatch');

  return (
    <div className="stack-sm" role="group" aria-labelledby="rest-h">
      <h3 id="rest-h">{tn('rest.title')}</h3>
      <label className="review-item">
        <input
          type="checkbox"
          checked={sound ?? !soundOff}
          onChange={(e) => {
            setSound(e.target.checked);
            void setMeta(META.restSound, e.target.checked);
          }}
        />
        <span>{tn('rest.sound')}</span>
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
            <span>{tn('alerts.label')}</span>
          </label>
          <p className="small muted">{installed || sub ? tn('alerts.hint') : tn('alerts.install')}</p>
          {sub && (health === 'blocked' || health === 'lost') && (
            <p className="small" role="status" data-testid="push-health">
              {tn(health === 'blocked' ? 'push.blocked' : 'push.lost')}
            </p>
          )}
        </div>
      )}

      {/* Story 28: shown even without a Worker configured, so a missing build setting is named too. */}
      <div className="stack-sm" data-testid="push-check">
        <p className="small muted">{tn('check.intro')}</p>
        <div className="row">
          <button type="button" className="btn btn-secondary" disabled={checking} onClick={() => void check()}>
            {tn(checking ? 'check.running' : 'check.button')}
          </button>
          {(reconnectFix || health === 'lost') && cfg && pushSupported() && (
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void reconnect()}>
              {tn('push.reconnect')}
            </button>
          )}
        </div>
        {steps && steps.length > 0 && (
          <ol className="push-steps" aria-live="polite" data-testid="push-steps">
            {steps.map((s, i) => (
              <li key={`${s.id}-${i}`} className={s.ok ? 'ok' : 'bad'}>
                <span className="push-step-name">{tn(`check.step.${s.id}` as NotifSettingsKey)}</span>
                <span className="push-step-state">{tn(s.ok ? 'check.ok' : 'check.failed')}</span>
                {s.fix && <p className="small">{tn(`fix.${s.fix}` as NotifSettingsKey, s.vars)}</p>}
              </li>
            ))}
          </ol>
        )}
        {!checking && steps && steps.length > 0 && !failed && (
          <p className="small" role="status">
            {tn('check.allGood')}
          </p>
        )}
      </div>

      <IphoneTimer on={timerOn} />

      {cfg && pushSupported() && (
        <Suspense fallback={null}>
          <ReminderSettings alertsOn={sub !== null} />
        </Suspense>
      )}
    </div>
  );
}

function IphoneTimer({ on }: { on: boolean }) {
  // Story 36 (OBS-909AD2): the name is his, so a shortcut named in his own language works.
  const saved = useMeta<string>(SHORTCUT_NAME_KEY);
  const name = saved ?? SHORTCUT_NAME;
  const [draft, setDraft] = useState<string | null>(null);
  const [tested, setTested] = useState(false);
  const typed = draft ?? name;
  return (
    <div className="stack-sm" role="group" aria-labelledby="iphone-timer-h" data-testid="iphone-timer">
      <h3 id="iphone-timer-h">{tn('timer.title')}</h3>
      <label className="review-item">
        <input type="checkbox" checked={on} onChange={(e) => void setMeta(IPHONE_TIMER_KEY, { on: e.target.checked })} />
        <span>{tn('timer.toggle')}</span>
      </label>
      <p className="small muted">{tn('timer.hint')}</p>
      {on && (
        <>
          <p className="small">
            <strong>{tn('timer.setupTitle')}</strong>
          </p>
          <ol className="small push-howto">
            <li>{tn('timer.step1')}</li>
            <li>{tn('timer.step2')}</li>
            <li>{tn('timer.step3')}</li>
            <li>{tn('timer.step4', { name })}</li>
          </ol>
          <label className="field">
            <span className="field-label">{tn('timer.name')}</span>
            <input className="input" value={typed} onChange={(e) => setDraft(e.target.value)} data-testid="timer-name" />
          </label>
          <p className="small muted">{tn('timer.nameHint')}</p>
          <button
            type="button"
            className="btn btn-sm"
            disabled={typed.trim() === '' || typed.trim() === name}
            onClick={() => {
              void setMeta(SHORTCUT_NAME_KEY, typed.trim());
              setDraft(null);
              setTested(false);
            }}
          >
            {tn('timer.nameSave')}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => { setTested(true); startIphoneTimer(10, name); }}>
            {tn('timer.test')}
          </button>
          {tested && (
            <p className="small" role="status">
              {tn('timer.after', { name })}
            </p>
          )}
        </>
      )}
    </div>
  );
}
