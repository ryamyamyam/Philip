import { useEffect, useId, useState } from 'react';
import { DialogBar } from '../../components/DialogBar';
import { GymCharacter } from '../../components/GymCharacter';
import { useToast } from '../../components/Toast';
import { dismissGap, logBreak, previewBreak, undoBreak, type BreakPreview } from '../../db/breakRepo';
import type { CycleRecord, TrainingProgram, WorkoutSession, YMD } from '../../db/types';
import { t20 } from '../../i18n/s20';
import { t } from '../../i18n';
import { ta, type AwayKey } from '../../i18n/away';
import { addDays, daysBetween, todayYmd, toYmd } from '../../lib/date';
import { fmtDate } from '../../lib/format';
import { fmtIn } from './units';
import { useTrainingProgram } from '../../hooks/useData';
import { breakDays, gapToAsk, pastGaps, UNDO_MS, type BreakActivity, type BreakChoice, type BreakRange } from '../../lib/training/breaks';

const ACTS: BreakActivity[] = ['none', 'light', 'trained'];
const md = (d: YMD) => fmtDate(d, 'short');

/**
 * Story 19 (PB-9.1): "Were you away?" above the calendar, once per gap. Story 20: also for an earlier gap
 * in the cycle he never explained (`past`), with its own wording.
 */
export function AwayPrompt({ gap, onYes, past = false }: { gap: BreakRange; onYes: () => void; past?: boolean }) {
  return (
    <DialogBar speaker={t('coach.speaker')} portrait={<GymCharacter pose="phone" scale={2} className="pm-dialog-portrait" />}>
      <span className="stack-sm" data-testid="away-prompt">
        <span>{past ? t20('gap.askPast', { from: md(gap.start), to: md(gap.end) }) : ta('away.ask', { from: md(gap.start), to: md(gap.end) })}</span>
        <span className="row-wrap">
          <button type="button" className="btn btn-sm btn-primary" onClick={onYes}>
            {ta('away.yes')}
          </button>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => void dismissGap(gap.start)}>
            {ta('away.no')}
          </button>
        </span>
      </span>
    </DialogBar>
  );
}

/**
 * Story 19 (PB-9.1): the Time away panel. Dates (prefilled), what he did while away, Philip's return
 * plan with the goal date before and after, Shift everything / Keep my dates, then Yes, confirm with
 * 24 h Undo. Used under "Were you away?" and from Cycle plan › Log a break.
 */
export function TimeAwayPanel({ cycle, initial, onClose }: { cycle: CycleRecord; initial?: BreakRange; onClose: () => void }) {
  const toast = useToast();
  const today = todayYmd();
  const id = useId();
  const [start, setStart] = useState<YMD>(initial?.start ?? today);
  const [end, setEnd] = useState<YMD>(initial?.end ?? addDays(today, 6));
  const [activity, setActivity] = useState<BreakActivity>('none');
  const [choice, setChoice] = useState<BreakChoice>('shift');
  const [preview, setPreview] = useState<BreakPreview | null>(null);
  // Story 39 (W-B11): his own unit for the first set back.
  const unit = useTrainingProgram()?.weightUnit ?? 'lb';
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const valid = !!start && !!end && start <= end && daysBetween(start, end) <= 90;
  const overlaps = valid && (cycle.breaks ?? []).some((b) => start <= b.end && end >= b.start);
  useEffect(() => {
    let live = true;
    if (!valid || overlaps) {
      setPreview(null);
      return;
    }
    void previewBreak({ start, end, activity, choice }).then((p) => live && setPreview(p));
    return () => {
      live = false;
    };
  }, [start, end, activity, choice, valid, overlaps]);

  const confirm = async () => {
    if (!valid || overlaps || busy) return;
    setBusy(true);
    const rec = await logBreak({ start, end, activity, choice }).catch(() => null);
    setBusy(false);
    if (!rec) {
      setError(ta('away.failed'));
      return;
    }
    toast(ta(end < today ? 'away.done' : 'away.donePlanned'), {
      label: ta('away.undo'),
      run: () => void undoBreak(rec.createdAt).then((ok) => ok && toast(ta('away.undone'))),
    });
    onClose();
  };

  const back = preview?.back ?? 0;
  const tierLine = preview ? ta(`away.tier.${preview.tier}` as AwayKey, { n: preview.reentry?.sessions ?? 0 }) : null;
  return (
    <section className="card stack-sm" aria-labelledby={`${id}-h`} data-testid="time-away">
      <h2 id={`${id}-h`}>{ta('away.title')}</h2>
      <div className="row-wrap">
        <label className="field">
          <span className="field-label">{ta('away.from')}</span>
          <input className="input input-date" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">{ta('away.to')}</span>
          <input className="input input-date" type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
        </label>
      </div>
      {!valid && <p className="small" role="alert">{ta('away.bad')}</p>}
      {overlaps && <p className="small" role="alert">{ta('away.overlap')}</p>}
      {back === 0 && (
      <fieldset className="stack-sm">
        <legend className="field-label">{ta('away.activity')}</legend>
        <div className="segmented segmented-sm" role="radiogroup" aria-label={ta('away.activity')}>
          {ACTS.map((a) => (
            <button key={a} type="button" role="radio" aria-checked={activity === a} onClick={() => setActivity(a)}>
              {ta(`away.act.${a}`)}
            </button>
          ))}
        </div>
      </fieldset>
      )}
      {preview && valid && !overlaps && back > 0 && (
        // Story 20 (D-043): he is already back. The workouts since count as the re-entry; only the goal date moves.
        <div className="stack-sm" data-testid="away-back">
          <p className="small num">{ta('away.days', { n: breakDays({ start, end }) })}</p>
          <p>{back === 1 ? t20('gap.back.one') : t20('gap.back.many', { n: back })}</p>
          <p className="small">{t20('gap.backShift', { n: preview.days })}</p>
          <p className="small muted">{t20('gap.food')}</p>
          {preview.deadlineFrom && preview.deadlineTo && preview.deadlineFrom !== preview.deadlineTo && (
            <p className="small num">{ta('away.deadline', { from: md(preview.deadlineFrom), to: md(preview.deadlineTo) })}</p>
          )}
        </div>
      )}
      {preview && valid && !overlaps && back === 0 && (
        <>
          <p className="small num">{ta('away.days', { n: breakDays({ start, end }) })}</p>
          <p>{tierLine}</p>
          {/**
            * Story 39 (W-B11): what each choice costs, on the choice itself. Before, only the picked one
            * explained itself, so seeing the other meant tapping it and reading the line that replaced it.
            */}
          <div className="stack-sm" role="radiogroup" aria-label={ta('away.title')}>
            {(['shift', 'keep'] as const).map((c) => (
              <button key={c} type="button" role="radio" aria-checked={choice === c} className="btn btn-sm btn-secondary menu-option away-option" onClick={() => setChoice(c)}>
                <span className="away-option-name">
                  {ta(c === 'shift' ? 'away.shift' : 'away.keep')}
                  {c === 'shift' ? ` · ${ta('away.pick')}` : ''}
                </span>
                <span className="small away-option-why">
                  {c === 'shift'
                    ? ta('away.shiftWhy', { n: preview.days })
                    : preview.skipCount
                      ? ta('away.keepWhy', { n: preview.skipCount })
                      : ta('away.keepNone')}
                </span>
              </button>
            ))}
          </div>
          {/* Story 39 (W-B11): what the first workout back actually weighs, before he agrees to it. */}
          {preview.reentryTopKg !== null && (
            <p className="small num" data-testid="away-top-set">
              {ta('away.topSet', { w: fmtIn(preview.reentryTopKg, unit) })}
            </p>
          )}
          {/* Story 39 (W-B11): the cycle's last day is worth a line only when it moves. */}
          {preview.goalDayFrom && preview.goalDayTo && preview.goalDayFrom !== preview.goalDayTo && (
            <p className="small num">{ta('away.goalDay', { from: md(preview.goalDayFrom), to: md(preview.goalDayTo) })}</p>
          )}
          {preview.deadlineFrom && preview.deadlineTo && preview.deadlineFrom !== preview.deadlineTo && (
            <p className="small num">{ta('away.deadline', { from: md(preview.deadlineFrom), to: md(preview.deadlineTo) })}</p>
          )}
        </>
      )}
      {error && <p className="small" role="alert">{error}</p>}
      <div className="row-wrap">
        <button type="button" className="btn btn-primary" disabled={!valid || overlaps || !preview || busy} onClick={() => void confirm()}>
          {ta('away.confirm')}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          {ta('away.cancel')}
        </button>
      </div>
    </section>
  );
}

/**
 * Story 20 (D-043): the dates "Tell Philip about a gap" starts with: the newest unexplained gap in the
 * cycle (answered "No" or not), else the gap right before today, else the last week.
 */
export function suggestedGap(cycle: CycleRecord, sessions: readonly WorkoutSession[], program: Pick<TrainingProgram, 'trainingDays' | 'weekDays'>, today: YMD): BreakRange {
  const base = { today, sessions, cycleStart: toYmd(new Date(cycle.startedAt)), trainingDays: program.trainingDays, weekDays: program.weekDays ?? null, breaks: cycle.breaks };
  return pastGaps(base)[0] ?? gapToAsk(base) ?? { start: addDays(today, -7), end: addDays(today, -1) };
}

/** Cycle plan: Log a break, Tell Philip about a gap (Story 20), plus this cycle's breaks with Undo for 24 h. */
export function BreaksCard({ cycle, sessions, program }: { cycle: CycleRecord; sessions?: readonly WorkoutSession[]; program?: Pick<TrainingProgram, 'trainingDays' | 'weekDays'> }) {
  const toast = useToast();
  const [open, setOpen] = useState<null | 'log' | 'tell'>(null);
  const now = Date.now();
  const list = cycle.breaks ?? [];
  return (
    <section className="card stack-sm" aria-label={ta('away.title')}>
      {open ? (
        <TimeAwayPanel cycle={cycle} {...(open === 'tell' && sessions && program ? { initial: suggestedGap(cycle, sessions, program, todayYmd()) } : {})} onClose={() => setOpen(null)} />
      ) : (
        <>
          <p className="small">{ta('away.logHint')}</p>
          {sessions && program && <p className="small">{t20('gap.tellHint')}</p>}
          <div className="row-wrap">
            <button type="button" className="btn" onClick={() => setOpen('log')}>
              {ta('away.log')}
            </button>
            {sessions && program && (
              <button type="button" className="btn" onClick={() => setOpen('tell')} data-testid="tell-gap">
                {t20('gap.tell')}
              </button>
            )}
          </div>
        </>
      )}
      {list.length > 0 && (
        <>
          <h3 className="field-label">{ta('away.list')}</h3>
          <ul className="stack-sm">
            {list.map((b) => (
              <li key={b.createdAt} className="row-wrap num">
                <span className="small">{ta('away.item', { from: md(b.start), to: md(b.end), n: breakDays(b) })}</span>
                {now - b.createdAt < UNDO_MS && (
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => void undoBreak(b.createdAt).then((ok) => ok && toast(ta('away.undone')))}>
                    {ta('away.undo')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
