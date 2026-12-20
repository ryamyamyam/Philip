/**
 * Story 31 (D-054): "When did you start lifting?" (replaces the three years-of-lifting buttons). Years ago or a
 * date; a date asks "That would be X years ago. Is that correct?" first. Saves `trainingStart` and, for older
 * readers and backups, the derived `trainingYears`. Old answers (trainingYears only) show as "About X years ago".
 */
import { useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { updateProfile } from '../db/repo';
import type { Profile } from '../db/types';
import { t31 } from '../i18n/s31';
import { addDays, daysBetween, todayYmd } from '../lib/date';
import { fmtDate } from '../lib/format';
import { parseDecimal } from '../lib/numbers';
import { profileYears } from '../lib/playbook/rules';

export const START_MAX_YEARS = 60;

/** The start date for "years ago", or null when out of range (0–60). */
export function startFromYears(input: string, today: string): string | null {
  const v = parseDecimal(input);
  if (v === null || !(v >= 0) || v > START_MAX_YEARS) return null;
  return addDays(today, -Math.round(v * 365.25));
}

/** A typed date, or null when it is in the future or more than 60 years back. */
export function startFromDate(input: string, today: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input) || input > today) return null;
  return daysBetween(input, today) > START_MAX_YEARS * 365.25 ? null : input;
}

export const yearsBetween = (start: string, today: string): number => daysBetween(start, today) / 365.25;

export function TrainingStart({ profile, onSaved }: { profile: Profile | null | undefined; onSaved?: (years: number) => void }) {
  const today = todayYmd();
  const [years, setYears] = useState('');
  const [date, setDate] = useState('');
  const [bad, setBad] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const now = profileYears(profile, today);
  const save = async (start: string) => {
    const y = Math.round(yearsBetween(start, today) * 100) / 100;
    await updateProfile({ trainingStart: start, trainingYears: y });
    setYears('');
    setDate('');
    setConfirm(null);
    onSaved?.(y);
  };
  const submit = () => {
    setBad(false);
    if (date) {
      const d = startFromDate(date, today);
      if (!d) return setBad(true);
      return setConfirm(d);
    }
    const d = startFromYears(years, today);
    if (!d) return setBad(true);
    void save(d);
  };
  const n = confirm ? yearsBetween(confirm, today) : 0;
  return (
    <div className="stack-sm" role="group" aria-labelledby="start-h">
      <h3 id="start-h">{t31('start.q')}</h3>
      {now !== null && (
        <p className="small num" data-testid="start-current">
          {profile?.trainingStart ? t31('start.since', { date: fmtDate(profile.trainingStart, 'short') }) : t31('start.current', { n: Math.round(now * 10) / 10 })}
        </p>
      )}
      <div className="setup-inputs">
        <label className="field">
          <span className="field-label">{t31('start.yearsAgo')}</span>
          <input className="input num" inputMode="decimal" value={years} onChange={(e) => { setYears(e.target.value); if (e.target.value) setDate(''); }} />
        </label>
        <label className="field">
          <span className="field-label">{t31('start.orDate')}</span>
          <input className="input num" type="date" max={today} value={date} onChange={(e) => { setDate(e.target.value); if (e.target.value) setYears(''); }} />
        </label>
      </div>
      {bad && <p className="small" role="alert">{t31('start.bad')}</p>}
      <button type="button" className="btn btn-secondary btn-block" disabled={!years && !date} onClick={submit}>
        {t31('start.save')}
      </button>
      {confirm && (
        <ConfirmDialog
          title={n < 0.1 ? t31('start.confirmNew') : t31('start.confirm', { n: Math.round(n * 10) / 10 })}
          body={fmtDate(confirm, 'short')}
          confirmLabel={t31('start.yes')}
          cancelLabel={t31('start.change')}
          onCancel={() => setConfirm(null)}
          onConfirm={() => void save(confirm)}
        />
      )}
    </div>
  );
}
