/**
 * Story 23 (D-046 addendum): Settings › Training › Reminders. Lazy chunk. Every change saves on this device and
 * is sent to the push Worker; offline, the next app open sends it.
 */
import { useEffect, useState } from 'react';
import { useToast } from '../components/Toast';
import { t23r, type S23RKey } from '../i18n/s23reminders';
import { MEALS, readReminders, saveReminders, type ReminderSettings as Settings } from '../services/reminders';

export default function ReminderSettings({ alertsOn }: { alertsOn: boolean }) {
  const toast = useToast();
  const [s, setS] = useState<Settings | null>(null);
  useEffect(() => {
    let live = true;
    void readReminders().then((r) => live && setS(r));
    return () => {
      live = false;
    };
  }, []);
  if (!s) return null;
  const change = (next: Settings) => {
    setS(next);
    void saveReminders(next).then((ok) => toast(t23r(ok ? 'set.saved' : 'set.offline')));
  };
  const box = (key: S23RKey, checked: boolean, on: (v: boolean) => void, disabled = false) => (
    <label className="review-item">
      <input type="checkbox" checked={checked} disabled={disabled || !alertsOn} onChange={(e) => on(e.target.checked)} />
      <span>{t23r(key)}</span>
    </label>
  );
  return (
    <div className="stack-sm" role="group" aria-labelledby="reminders-h" data-testid="reminder-settings">
      <h3 id="reminders-h">{t23r('set.title')}</h3>
      {!alertsOn && <p className="small muted">{t23r('set.needAlerts')}</p>}
      <p className="small muted">{t23r('set.rest')}</p>
      {box('set.workout', s.workout, (v) => change({ ...s, workout: v }))}
      {box('set.meals', s.meals, (v) => change({ ...s, meals: v }))}
      {s.meals && (
        <div className="stack-xs">
          {MEALS.map((m) => (
            <label key={m} className="field">
              <span className="field-label">{t23r(`set.${m}` as S23RKey)}</span>
              <input
                className="input num"
                type="time"
                value={s.times[m]}
                disabled={!alertsOn}
                data-testid={`reminder-${m}`}
                onChange={(e) => /^\d{2}:\d{2}$/.test(e.target.value) && change({ ...s, times: { ...s.times, [m]: e.target.value } })}
              />
            </label>
          ))}
          {box('set.nag', s.nag, (v) => change({ ...s, nag: v }))}
        </div>
      )}
      {box('set.sound', s.sound, (v) => change({ ...s, sound: v }))}
      <p className="small muted">{t23r('set.soundHint')}</p>
    </div>
  );
}
