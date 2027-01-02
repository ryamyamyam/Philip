/** Story 30 (D-053): finishing a workout (finish check, summary, end-of-day review), moved out of SessionView.tsx. */
import { Suspense, useMemo, useState, type ReactNode } from 'react';
import { DialogBar } from '../../../components/DialogBar';
import { GymCharacter } from '../../../components/GymCharacter';
import { StatRow } from '../../../components/StatRow';
import { applyReview, isPastCycleLog, updateWorkoutSession, type ReviewChange } from '../../../db/repo';
import { useCycles, useProfile, useWorkoutSessions } from '../../../hooks/useData';
import { historyFor, loadProfileFrom, roundingFor, traitsOf } from '../../../lib/playbook/loadContext';
import { pushback } from '../../../lib/playbook/loads';
import type { CycleRecord, SessionExercise, TmRecord, TrainingProgram, WorkoutSession } from '../../../db/types';
import { t, type StringKey } from '../../../i18n';
import { tp, type PlaybookKey } from '../../../i18n/playbook';
import { menuSlot, slotKey, type Slot } from '../../../lib/training/exercises';
import type { LiftId } from '../../../lib/training/program';
import { enteredPrPoints, tmsForCycle } from '../../../lib/training/progress';
import { infoFor, type SessionSummary } from '../../../lib/training/sessionLog';
import { fmtDate } from '../../../lib/format';
// Story 29 (item 1): the reps-left ask at Finish (same chunk as the set row's).
const RirAsk = lazyRetry(() => import('../RirAsk'));
/** Story 33 (PB-4.14): what the calibration set measured, lazy (workout chunk budget). */
const RirBiasLine = lazyRetry(() => import('../Story33').then((m) => ({ default: m.RirBiasLine })));
import { cardioValue } from '../cardioValue';
import { CoachReport } from '../CoachReportLazy';
import { useUI } from '../../../ui';
import { lighterThanPlanned, strengthDateShift } from '../../../lib/strength/e1rm';
import { reviewDay } from '../../../lib/playbook/notes';
import { adjustedTm, type ReviewContext, type ReviewItem } from '../../../lib/training/checkin';
import { evidenceSince, recentPeak, tmRaise } from '../../../lib/training/tmEvidence';
import { useHistory } from '../../../features/history-import/store';
import { fmtBoth, fmtIn } from '../units';
import { t25 } from '../../../i18n/s25';
import { ratedKey, ratedSets, unratedSets } from '../../../lib/training/ratedSets';
import { lazyRetry } from '../../../lib/lazyRetry';
import '../../../i18n/lazyEn';
import { LIFT_KEY, exName } from './shared';

/**
 * Story 10 (OBS-7BAD75): before a workout is completed, Philip reads back what was logged. "Yes" goes
 * to the summary; "No" goes back to the session to fix numbers. Nothing is saved by this screen.
 */
export function FinishCheck({
  session,
  unit,
  cardio,
  endField,
  yesDisabled,
  onRir,
  onYes,
  onNo,
}: {
  session: WorkoutSession;
  unit: 'kg' | 'lb';
  cardio: WorkoutSession['cardio'] | null;
  endField?: ReactNode;
  yesDisabled?: boolean;
  /** Story 29 (D-052, item 1): his reps left on a rated set, written to the stored session. */
  onRir: (ex: SessionExercise, order: number, rir: number) => void;
  onYes: () => void;
  onNo: () => void;
}) {
  const rows = finishRows(session, unit);
  // Story 29 (D-052, item 1): rated sets done without his reps left. The list is fixed when the screen
  // opens, so a set stays in view (with its pick) after he rates it.
  const [unratedKeys] = useState(() => unratedSets(session).map(ratedKey));
  const toRate = ratedSets(session).filter((u) => unratedKeys.includes(ratedKey(u)));
  return (
    <div className="stack session">
      <DialogBar speaker={t('coach.speaker')} portrait={<GymCharacter pose="phone" scale={2} className="pm-dialog-portrait" />}>
        {t('finishCheck.line')}
      </DialogBar>
      <section className="card stack-sm" aria-labelledby="finish-check-h">
        <h2 id="finish-check-h">{t('finishCheck.title')}</h2>
        <ul className="finish-check">
          {rows.map((r) => (
            <li key={r.key}>
              <strong>{r.name}</strong>
              <span className="num">{r.text}</span>
            </li>
          ))}
          {(session.note ?? '').trim() !== '' && (
            <li>
              <strong>{tp('session.dayNote')}</strong>
              <span>{tp('finishCheck.note', { note: (session.note ?? '').trim().slice(0, 120) })}</span>
            </li>
          )}
          {cardio && !cardio.skipped && cardio.done && (
            <li>
              <strong>{t('cardio.summary')}</strong>
              <span className="num">{cardioValue(cardio)}</span>
            </li>
          )}
        </ul>
      </section>
      {toRate.length > 0 && (
        <section className="card stack-sm" aria-labelledby="finish-rir-h" data-testid="finish-rir">
          <h2 id="finish-rir-h">{t25('rir.finishTitle')}</h2>
          <p className="small">{t25('rir.finishLine')}</p>
          <Suspense fallback={null}>
            {toRate.map((u) => (
              <RirAsk
                key={ratedKey(u)}
                rir={u.rir}
                label={t25('rir.setLabel', { name: t(`exercise.${u.ex.exerciseId}` as StringKey), n: u.order + 1, set: `${u.kg !== null ? `${fmtIn(u.kg, unit)} × ` : ''}${u.reps ?? '?'}` })}
                onPick={(rir) => onRir(u.ex, u.order, rir)}
              />
            ))}
          </Suspense>
        </section>
      )}
      {/* D-066: Nov 6 was saved as done with nothing in it; say so before he stamps an empty day. */}
      {!session.exercises.some((e) => e.actual.some((a) => a.done)) && !(cardio && !cardio.skipped && cardio.done) && (
        <p className="small ex-corrected" role="note" data-testid="finish-empty">
          {t('finishCheck.empty')}
        </p>
      )}
      {endField}
      <button type="button" className="btn btn-primary btn-block" disabled={yesDisabled} onClick={onYes}>
        {t('finishCheck.yes')}
      </button>
      <button type="button" className="btn btn-secondary btn-block" onClick={onNo}>
        {t('finishCheck.no')}
      </button>
    </div>
  );
}

/** One line per exercise: the done work sets ("2 × 12.5 kg × 10" for dumbbell pairs), or Skipped / Nothing logged. */
export function finishRows(session: WorkoutSession, unit: 'kg' | 'lb'): { key: string; name: string; text: string }[] {
  return session.exercises.map((e) => {
    const name = t(`exercise.${e.exerciseId}` as StringKey);
    const key = `${e.slot}-${e.exerciseId}`;
    if (e.skipped) return { key, name, text: t('session.skipped') };
    const pair = !!infoFor(e.exerciseId).pair;
    const sets = e.actual
      .filter((a) => a.done && e.prescription.find((p) => p.order === a.order)?.kind !== 'warmup')
      .map((a) => {
        const w = a.kg === null ? null : pair ? t('session.pair', { w: fmtIn(a.kg, unit) }) : fmtIn(a.kg, unit);
        return `${w ? `${w} × ` : ''}${a.reps ?? '?'}`;
      });
    const note = e.note.trim() ? ` · ${tp('finishCheck.note', { note: e.note.trim().slice(0, 80) })}` : '';
    return { key, name, text: (sets.length ? t('finishCheck.sets', { n: sets.length, list: sets.join(', ') }) : t('finishCheck.none')) + note };
  });
}

export function Summary({
  summary,
  lift,
  unit,
  session,
  cycle,
  tmHistory,
  program,
  choices,
  onBack,
}: {
  summary: SessionSummary;
  lift: LiftId;
  unit: 'kg' | 'lb';
  session: WorkoutSession;
  cycle: CycleRecord;
  tmHistory: readonly TmRecord[];
  program: TrainingProgram;
  choices: Readonly<Record<string, string>>;
  onBack?: (finished: boolean) => void;
}) {
  const { navigate } = useUI();
  const line: StringKey = summary.pain ? 'summary.pain' : summary.pr ? 'summary.pr' : summary.missed ? 'summary.miss' : 'summary.done';
  const pose = summary.pr ? 'fist-pump' : summary.missed ? 'cross-unimpressed' : 'cross-smug';
  const rows = useMemo(
    () => [
      [t('summary.sets'), t('summary.setsValue', { done: summary.setsDone, total: summary.setsTotal })],
      [t('summary.time'), t('summary.timeValue', { n: summary.minutes })],
      ...(summary.e1rmKg !== null ? [[t('summary.e1rm', { lift: t(LIFT_KEY[lift]) }), fmtBoth(summary.e1rmKg, unit)]] : []),
      ...(session.cardio ? [[t('cardio.summary'), cardioValue(session.cardio)]] : []),
    ],
    [summary, lift, unit, session.cardio],
  );
  return (
    <div className="stack">
      <DialogBar speaker={summary.pain ? undefined : t('coach.speaker')} portrait={summary.pain ? undefined : <GymCharacter pose={pose} scale={2} className="pm-dialog-portrait" />}>
        {t(line)}
      </DialogBar>
      <section className="card stack-sm" aria-labelledby="sum-h">
        <h2 id="sum-h">{t('summary.title')}</h2>
        {summary.pr && <p className="pm-pill">{t('summary.prBadge')}</p>}
        <dl className="pm-rows">
          {rows.map(([k, v]) => (
            <StatRow key={k} label={k ?? ''} value={v ?? ''} />
          ))}
        </dl>
        <StrengthDateLine session={session} cycle={cycle} />
        <Suspense fallback={null}>
          <RirBiasLine session={session} lift={lift} liftKey={LIFT_KEY} />
        </Suspense>
      </section>
      {/* OBS-59DEFD: a fixed log from a finished cycle changes the record only; its TMs were set long ago. */}
      {isPastCycleLog(session, program) ? (
        <p className="small muted">{t('summary.pastCycle')}</p>
      ) : (
        <>
          <Review session={session} cycle={cycle} tmHistory={tmHistory} unit={unit} program={program} />
          <CoachReport session={session} program={program} cycle={cycle} tmHistory={tmHistory} choices={choices} unit={unit} auto />
        </>
      )}
      {onBack && (
        <button type="button" className="btn btn-primary btn-block" onClick={() => onBack(true)}>
          {t('summary.calendar')}
        </button>
      )}
      <button type="button" className={`btn btn-block ${onBack ? 'btn-secondary' : 'btn-primary'}`} onClick={() => navigate('home')}>
        {t('summary.home')}
      </button>
    </div>
  );
}

/**
 * Story 16 (PB-8.5): lighter than planned → how the combined strength date moves (or "barely"), and that
 * the body-weight goal date doesn't. Computed from the trend of the recent sessions, never one day.
 */
export function StrengthDateLine({ session, cycle }: { session: WorkoutSession; cycle: CycleRecord }) {
  const sessions = useWorkoutSessions();
  const cycles = useCycles();
  const shift = useMemo(() => (sessions && cycles && lighterThanPlanned(session) ? strengthDateShift(sessions, session, cycles, cycle) : null), [sessions, cycles, session, cycle]);
  if (!shift || shift.kind === 'unknown') return null;
  const text =
    shift.kind === 'off'
      ? tp('summary.strength.off', { date: fmtDate(shift.from, 'short') })
      : shift.kind === 'barely'
        ? tp('summary.strength.barely', { date: fmtDate(shift.to, 'short') })
        : shift.days > 0
          ? tp('summary.strength.moved', { days: shift.days, date: fmtDate(shift.to, 'short') })
          : tp('summary.strength.earlier', { days: -shift.days, date: fmtDate(shift.to, 'short') });
  return (
    <div className="stack-xs" data-testid="strength-date-line">
      <p className="small">
        <strong>{tp('summary.strengthDate')}:</strong> {text}
      </p>
      <p className="small muted">{tp('summary.strength.weight')}</p>
    </div>
  );
}

/**
 * Philip's look back at today (owner feedback, Nov 5): what he noticed and what he'd change for the
 * rest of this cycle. Nothing changes until the owner taps OK; each change can be unticked.
 */
export function Review({ session, cycle, tmHistory, unit, program }: { session: WorkoutSession; cycle: CycleRecord; tmHistory: readonly TmRecord[]; unit: 'kg' | 'lb'; program: TrainingProgram }) {
  const sessions = useWorkoutSessions();
  const profile = useProfile();
  const allCycles = useCycles();
  const history = useHistory();
  const tms = tmsForCycle(tmHistory, cycle.index);
  // Story 16 §3.4: notes become proposals through the pushback flow (PB-8.4) and the swap menu.
  const ctx = useMemo((): ReviewContext => {
    const lp = loadProfileFrom(tms, profile?.weightKg ?? null);
    // D-066 (PB-4.17): sessions after the latest break of any cycle are the evidence window's floor.
    const since = evidenceSince((allCycles ?? [cycle]).flatMap((c) => c.breaks ?? []), session.date);
    // PB-4.18: tested 1RMs, imported from his sheet or entered in Philip (setup, re-test, a logged PR).
    const peaks = [...(history?.prs ?? []), ...enteredPrPoints(tmHistory).map((p) => ({ lift: p.lift, kg: p.oneRmKg, date: p.date }))];
    return {
      tmRaise: (lift) => tmRaise({ lift, tmKg: tms[lift], sessions: sessions ?? [], session, since, peakKg: recentPeak(peaks, lift, session.date) }),
      pushback: (id, direction) => {
        const ex = session.exercises.find((e) => e.exerciseId === id);
        const p = ex?.prescription.find((x) => x.kind === 'accessory' && x.kg !== null && x.kg > 0 && !x.assist && !x.timed);
        if (!ex || !p || p.kg === null) return null;
        const { round, step } = roundingFor(id, program.weightUnit, program.bar);
        const r = pushback(direction, id, p.kg, p.targetReps ?? p.repMin, p.rir, lp, historyFor(sessions ?? [], id), round, step, traitsOf(id));
        return r.kg === p.kg ? null : { fromKg: p.kg, kg: r.kg, corrected: r.corrected };
      },
      swapFor: (id) => {
        const ex = session.exercises.find((e) => e.exerciseId === id);
        if (!ex || ex.slot === 'main') return null;
        const slot = ex.slot as Slot;
        const m = menuSlot(session.day, slot, session.block, { cycle: session.cycle, week: session.week });
        const to = [m.pick, ...m.swaps].find((x) => x !== id && x !== ex.swappedFrom);
        return to ? { day: session.day, slot, to } : null;
      },
    };
  }, [session, sessions, profile?.weightKg, program.weightUnit, program.bar, tms, allCycles, cycle, history, tmHistory]);
  const items = useMemo(() => reviewDay(session, ctx), [session, ctx]);
  type Change = Extract<ReviewItem, { kind: 'tm' | 'rest' | 'next' | 'swap' }>;
  const changes = items.filter((i): i is Change => i.kind === 'tm' || i.kind === 'rest' || i.kind === 'next' || i.kind === 'swap');
  const notes = items.filter((i): i is Extract<ReviewItem, { kind: 'note' }> => i.kind === 'note');
  const safety = items.filter((i): i is Extract<ReviewItem, { kind: 'safety' }> => i.kind === 'safety');
  const acks = items.filter((i): i is Extract<ReviewItem, { kind: 'noteAck' }> => i.kind === 'noteAck');
  /*
   * D-066: ticks belong to the list they were made for. Sessions load after the first render, so a proposal
   * that needs them (the PB-4.17 raise, first in the list) can arrive later and shift every index; a plain
   * array would then tick the raise with the rest bonus's tick. A new list starts with everything ticked.
   */
  const sig = changes.map((c) => `${c.kind}:${'lift' in c ? c.lift : 'exerciseId' in c ? c.exerciseId : ''}`).join('|');
  const [ticks, setTicks] = useState<{ sig: string; v: boolean[] }>(() => ({ sig, v: changes.map(() => true) }));
  const on = ticks.sig === sig ? ticks.v : changes.map(() => true);
  const setOn = (f: (o: boolean[]) => boolean[]) => setTicks({ sig, v: f(on) });
  const [answered, setAnswered] = useState(false);
  if (items.length === 0) return null;
  const pairW = (id: string, kg: number) => (infoFor(id).pair ? t('session.pair', { w: fmtIn(kg, unit) }) : fmtIn(kg, unit));
  const label = (c: Change) => {
    if (c.kind === 'rest') return t('dayReview.rest', { s: c.extraSec });
    if (c.kind === 'next')
      return tp(c.corrected ? 'dayReview.nextCorrected' : (`dayReview.next.${c.why}` as PlaybookKey), { name: exName(c.exerciseId), from: pairW(c.exerciseId, c.fromKg), to: pairW(c.exerciseId, c.kg) });
    if (c.kind === 'swap') return tp(`dayReview.swap.${c.why}` as PlaybookKey, { name: exName(c.exerciseId), to: exName(c.to) });
    const tm = tms[c.lift];
    return t(c.why === 'miss' ? 'dayReview.tmMiss' : c.why === 'strong' ? 'dayReview.tmStrong' : 'dayReview.tmFlag', {
      lift: t(LIFT_KEY[c.lift]),
      from: tm !== null ? fmtIn(tm, unit) : '–',
      to: tm !== null ? fmtIn(adjustedTm(tm, c.factor), unit) : '–',
    });
  };
  const apply = async () => {
    // Story 6 §4: one transaction that also records what changed, so deleting the log can undo it.
    const picked: ReviewChange[] = changes.flatMap((c, i): ReviewChange[] => {
      if (!on[i]) return [];
      if (c.kind === 'tm') return [{ kind: 'tm', lift: c.lift, factor: c.factor }];
      if (c.kind === 'rest') return [{ kind: 'rest', extraSec: c.extraSec }];
      if (c.kind === 'next') return [{ kind: 'next', exerciseId: c.exerciseId, kg: c.kg }];
      return [{ kind: 'swap', slotKey: slotKey(c.day, c.slot, session.block), exerciseId: c.to }];
    });
    await applyReview(session.id, picked);
    setAnswered(true);
  };
  return (
    <section className="card stack-sm" aria-labelledby="review-h">
      <h2 id="review-h">{t('dayReview.title')}</h2>
      {notes.map((n) => (
        <p key={n.note} className={n.note === 'pain' ? 'ex-pain' : 'small'}>
          {t(`dayReview.note.${n.note}` as StringKey)}
        </p>
      ))}
      {safety.map((n) => (
        <p key={`s-${n.exerciseId}`} className="ex-pain" role="alert" data-testid="note-safety">
          {tp('dayReview.safety', { name: exName(n.exerciseId), note: n.text.slice(0, 80) })}
        </p>
      ))}
      {acks.map((n, i) => (
        <p key={`a-${i}`} className="small" data-testid="note-ack">
          {n.exerciseId ? tp('dayReview.noteAck', { name: exName(n.exerciseId), note: n.text.slice(0, 80) }) : tp('dayReview.noteAckDay', { note: n.text.slice(0, 80) })}
        </p>
      ))}
      {changes.length > 0 &&
        (answered ? (
          <p className="small" role="status">
            {t('dayReview.done')}
          </p>
        ) : (
          <>
            <p className="small">{t('dayReview.propose')}</p>
            {changes.map((c, i) => (
              <label key={i} className="review-item">
                <input type="checkbox" checked={on[i] ?? false} onChange={(e) => setOn((o) => o.map((v, j) => (j === i ? e.target.checked : v)))} />
                <span>{label(c)}</span>
              </label>
            ))}
            <div className="ex-actions">
              <button type="button" className="btn btn-sm btn-primary" onClick={() => void apply()}>
                {t('dayReview.ok')}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => void updateWorkoutSession(session.id, (s) => ({ ...s, reviewed: true })).then(() => setAnswered(true))}
              >
                {t('dayReview.no')}
              </button>
            </div>
          </>
        ))}
    </section>
  );
}
