import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { SlowPart } from '../../components/SlowPart';
import type { ActualSet, SessionExercise } from '../../db/types';
import { t, type StringKey } from '../../i18n';
import { tp, type PlaybookKey } from '../../i18n/playbook';
import { parseDecimal } from '../../lib/numbers';
import { isExtraSlot, menuSlot, type ExerciseId, type Slot } from '../../lib/training/exercises';
import { loadFor, type BarSetup, type PlateUnit } from '../../lib/training/plates';
import type { Block, Day } from '../../lib/training/program';
import type { Prescribed } from '../../lib/training/session';
import { canCopyOrder, canMarkDone, copyOrder, infoFor } from '../../lib/training/sessionLog';
import { CHECKIN_FLAGS, loadDirection, type CheckinFlag, type CheckinOption } from '../../lib/training/checkin';
import { fmtBoth, fmtIn, fmtRest, fromDisplay, inputValue } from './units';
import { Icon } from '../../components/Icon';
import { startRule } from '../../lib/training/startLoad';
import { useLongPress } from './longPress';
import { t17 } from '../../i18n/s17';
import { SwapMore } from './SwapMore';
import { t22 } from '../../i18n/s22';
import { useCheckinChunk, type CheckinChunk } from './useCheckinChunk';
import { t19 } from '../../i18n/s19';
import { PB_BODYWEIGHT } from '../../lib/playbook/rules';
import { lazyRetry } from '../../lib/lazyRetry';
import '../../i18n/lazyEn';
import { muchLighter, repsTypo } from '../../lib/training/setCheck';

/** Story 33 (OBS-098875): the carry-the-weight ask, lazy (workout chunk budget). */
const CarryAsk = lazyRetry(() => import('./Story33').then((m) => ({ default: m.CarryAsk })));

/** Story 25 (PB-4.12): the reps-left ask, lazy (workout chunk budget). */
const RirAsk = lazyRetry(() => import('./RirAsk'));
/** Story 32 (D-055): "Didn't feel it here", lazy (workout chunk budget). */
const FeelBox = lazyRetry(() => import('../../features/workout-help/FeelBox'));

/** Story 19: technique cues are their own lazy chunk (D-042 size budget); loaded once, then cached. */
let cueCache: Readonly<Record<string, string>> | null = null;
let cueLoad: Promise<Readonly<Record<string, string>>> | null = null;
function useCue(id: string): string {
  const [, setReady] = useState(cueCache !== null);
  useEffect(() => {
    if (cueCache) return;
    let live = true;
    cueLoad ??= import('../../i18n/cues').then((m) => (cueCache = m.cues));
    void cueLoad.then(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, []);
  return cueCache?.[id] ?? '';
}

const loadKindOf = (id: string): LoadKind => {
  try {
    return startRule(id as ExerciseId).kind;
  } catch {
    return 'load';
  }
};

const SLOT_KEY: Partial<Record<SessionExercise['slot'], StringKey>> = {
  main: 'session.slot.main',
  A1: 'session.slot.A1',
  A2: 'session.slot.A2',
  B: 'session.slot.B',
};

const exName = (id: string) => t(`exercise.${id}` as StringKey);

export interface ExerciseCardProps {
  ex: SessionExercise;
  /** Story 20 (PB-4.9): the session's program week, so swap lists match the menu it was built from. */
  at?: { cycle: number; week: 1 | 2 | 3 | 4 };
  day: Day;
  block: Block;
  unit: PlateUnit;
  bar: BarSetup;
  /**
   * Story 29 (D-052, item 4): `next` is the change applied to this card's copy (for Philip's checks), `apply`
   * the same change as a function, which the session applies to the stored exercise inside a transaction.
   */
  onChange: (next: SessionExercise, apply: (fresh: SessionExercise) => SessionExercise) => void;
  onRest: (sec: number) => void;
  /** Story 22 (OBS-E46BD9): his note named another machine; open the swap list with Philip's line. */
  swapNudge?: boolean;
  /** Story 22 (PB-5.4): a line above the main lift's sets (it comes after other work today). */
  notice?: string | null;
  /** Swap to an approved exercise; `keep` makes it this slot's pick for future workouts (Story 6 §7). */
  onSwap: (to: ExerciseId, keep: boolean) => void;
  /** Philip's first-set weight for a swap option (estimate or last progression), for the swap list. */
  swapPreviewKg?: (to: ExerciseId) => number | null;
  /** Owner tells Philip how a set went (owner feedback, Nov 5). */
  /** `ask` = the owner wants Philip (Gemini) to read the note too. */
  onCheckin: (order: number, flag: CheckinFlag | null, note: string, ask: boolean, reps?: number) => void;
  /** OBS-2C086C: a set was just ticked; the card hands the updated exercise for the miss check. */
  onMissed?: (order: number, next: SessionExercise) => void;
  /** Philip's options for the rest of today, waiting for the owner's pick (OBS-097D6D). */
  proposal?: CheckinProposal | null;
  /** The set the options belong to (they show right under it). */
  proposalOrder?: number | null;
  thinking?: boolean;
  onAccept?: (picked: readonly CheckinOption[]) => void;
  onDecline?: () => void;
  /** Story 10 (OBS-DD5F16): long-press the title bar to reorder (undefined = this card can't start it). */
  onReorder?: () => void;
  /** Story 16 (PB-8.3): last week / this week and the e1RM status, rendered under the orders. */
  strength?: ReactNode;
  /** Story 17 (PB-4.8): his yes to added load on a bodyweight move (kg added next time). */
  onAddLoad?: (kg: number, reps: number) => Promise<void>;
  /** Story 23: "Different machine" opens the machine picker (the session renders it in `machinePanel`). */
  onMachine?: () => void;
  /** True while we do not yet know whether gyms are on, so the control waits rather than guessing. */
  machineHeld?: boolean;
  machinePanel?: ReactNode;
  /** Story 24: superset and drop-off lines, under the title. */
  extra?: ReactNode;
  /**
   * Story 39 (W-B2): true while an old log is being fixed. A set ticked here was lifted days ago, so it
   * takes no `doneAt` stamp -- today's clock on last Tuesday's set would skew the rest Philip reads back
   * (`restActual`) and make the machine calculators treat that session as the newest.
   */
  editing?: boolean;
}

/**
 * When a set ticked done is counted as having happened (ms), or undefined for no stamp.
 * Story 23 stamps the moment he ticks it, and an already-stamped set keeps its own stamp so a later edit
 * to the weight does not move it. Story 39 (W-B2): while an old log is being fixed the lift happened days
 * ago, so no stamp is written at all -- today's clock on last Tuesday's set would skew the rest Philip
 * reads back (`restActual`) and make the machine calculators treat that session as the newest.
 */
export function doneStamp(was: Pick<ActualSet, 'done' | 'doneAt'> | undefined, editing: boolean, now = Date.now()): number | undefined {
  if (was?.done && was.doneAt) return was.doneAt;
  return editing ? undefined : now;
}

/**
 * One exercise: PHILIP'S ORDERS (read-only, frozen on the session) above YOUR LIFT (the owner's own
 * numbers, empty until he types or taps "As ordered"). The two never overwrite each other.
 */
export function ExerciseCard({ ex: stored, at, day, block, unit, bar, onChange, onRest, onSwap, swapPreviewKg, swapNudge, notice, onCheckin, onMissed, proposal, proposalOrder, thinking, onAccept, onDecline, onReorder, strength, onAddLoad, onMachine, machineHeld, machinePanel, extra, editing }: ExerciseCardProps) {
  const s27 = useCheckinChunk();
  const longPress = useLongPress(onReorder);
  const info = infoFor(stored.exerciseId);
  // Story 22 (OBS-70CF9A): a no-load move shows no added load, whatever an older order or log says.
  const ex = info.noLoad ? { ...stored, prescription: stored.prescription.map((p) => (p.kg === null ? p : { ...p, kg: null })) } : stored;
  const pair = !!info.pair;
  const [noteOpen, setNoteOpen] = useState(ex.note !== '');
  /** Story 33 (OBS-098875): a logged weight off the order, waiting on his yes for the sets left. */
  const [carryAsk, setCarryAsk] = useState<{ order: number; kg: number } | null>(null);
  /** A weight he already said no to on this exercise: don't ask about it again. */
  const carryNo = useRef<number | null>(null);
  /** Story 40 (0.40.3): the secondary actions, closed until asked for. */
  const [moreOpen, setMoreOpen] = useState(false);
  const [swapOpen, setSwapOpen] = useState(false);
  const swapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (swapNudge) setSwapOpen(true);
  }, [swapNudge]);
  // Story 22: the list opens at the card's foot; bring it into view when Philip opened it from a note.
  useEffect(() => {
    if (swapNudge && swapOpen) swapRef.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [swapNudge, swapOpen]);
  const [keep, setKeep] = useState(false);
  const stopped = ex.actual.some((a) => a.pain);
  const anyDone = ex.actual.some((a) => a.done);
  const workOrders = ex.prescription.filter((p) => p.kind !== 'warmup' && !p.timed).map((p) => p.order);
  const rateOrder = ex.endedEarly
    ? ex.actual.filter((a) => a.done && workOrders.includes(a.order)).map((a) => a.order).pop()
    : workOrders[workOrders.length - 1];
  const slot = ex.slot === 'main' ? null : (ex.slot as Slot);
  const menu = slot ? menuSlot(day, slot, block, at) : null;
  const titleId = `ex-${ex.slot}-${ex.exerciseId}${ex.continues ? '-c' : ''}`;
  const cue = useCue(ex.exerciseId);
  // Story 19 (OBS-87398C): a done set clearly above the order (10%+) gets one question, never a block.
  const heavier = ex.actual.some((a) => {
    const p = ex.prescription.find((x) => x.order === a.order);
    return a.done && a.kg !== null && p?.kind === 'accessory' && p.kg !== null && p.kg > 0 && !p.assist && a.kg > p.kg * 1.1;
  });
  // D-066: a set at under half the order gets the same question (another machine, or a total typed per hand).
  const lighter = !heavier && ex.actual.some((a) => {
    const p = ex.prescription.find((x) => x.order === a.order);
    return !!p && muchLighter(p, a);
  });

  const change = (fn: (e: SessionExercise) => SessionExercise) => onChange(fn(stored), fn);
  const setActual = (order: number, next: ActualSet, restAfter?: number) => {
    const was = ex.actual.find((a) => a.order === order);
    // Story 23: a set ticked done remembers when (for "When did you leave?"); unticked forgets it.
    const at: ActualSet = next.done ? { ...next, doneAt: doneStamp(was, !!editing) } : { ...next, doneAt: undefined };
    // Only this set changes on the stored exercise, so a quick edit to another set is never overwritten.
    const put = (e: SessionExercise) => ({ ...e, actual: e.actual.map((a) => (a.order === order ? (info.noLoad ? { ...at, kg: null } : at) : a)) });
    const updated = put(stored);
    onChange(updated, put);
    if (restAfter) onRest(restAfter);
    if (next.done && !was?.done) {
      onMissed?.(order, updated);
      // Story 33 (OBS-098875): he used his own weight and sets are still open, so offer it for them
      // instead of leaving them on a number he has already moved away from. His call, never silent.
      const p = updated.prescription.find((x) => x.order === order);
      const open = updated.prescription.some((x) => {
        if (x.kind === 'warmup' || x.order <= order) return false;
        const later = updated.actual.find((y) => y.order === x.order);
        return !!later && !later.done && later.kg === null;
      });
      const off = at.kg !== null && p?.kg != null && Math.abs(at.kg - p.kg) > 0.05;
      if (!info.noLoad && off && open && carryNo.current !== at.kg) setCarryAsk({ order, kg: at.kg as number });
      else setCarryAsk(null);
    }
  };
  /** His yes: the sets left that he hasn't touched take the weight he just lifted (today only). */
  const carryTo = (kg: number, fromOrder: number) => {
    change((e) => ({
      ...e,
      actual: e.actual.map((a) => {
        const p = e.prescription.find((x) => x.order === a.order);
        if (!p || p.kind === 'warmup' || a.order <= fromOrder || a.done || a.kg !== null) return a;
        return { ...a, kg, copiedFromOrder: false };
      }),
    }));
    setCarryAsk(null);
  };
  const options = proposal ? <ProposalCard key={proposal.message + proposal.options.map((o) => o.id).join()} proposal={proposal} ex={ex} unit={unit} pair={pair} onAccept={onAccept} onDecline={onDecline} /> : null;
  const optionsAtSet = proposal && proposalOrder !== null && proposalOrder !== undefined && ex.prescription.some((p) => p.order === proposalOrder) && !ex.skipped;
  // Story 16 (PB-8.4): Philip's own number was replaced; he says so and the owner may keep the old one.
  const w = (kg: number) => (pair ? t('session.pair', { w: fmtIn(kg, unit) }) : fmtIn(kg, unit));
  const firstCorrected = ex.prescription.find((p) => p.corrected);
  const corrected = firstCorrected?.corrected ? { p: firstCorrected, c: firstCorrected.corrected } : null;
  const useOld = () => {
    if (!corrected) return;
    const from = corrected.c.fromKg;
    change((e) => ({
      ...e,
      originalPrescription: e.originalPrescription ?? e.prescription,
      prescription: e.prescription.map((p) => (p.corrected && !e.actual.find((a) => a.order === p.order)?.done ? { ...p, kg: from, corrected: undefined } : p)),
    }));
  };
  const hurts = () =>
    change((e) => {
      const target = e.actual.find((a) => !a.done) ?? e.actual[e.actual.length - 1];
      return target ? { ...e, actual: e.actual.map((a) => (a.order === target.order ? { ...a, pain: true } : a)) } : e;
    });

  return (
    // The name is the exercise itself, stated outright. It used to come from aria-labelledby into the
    // heading, whose content is a button plus an icon when a swap menu exists; WebKit computed that as
    // empty once the heading's strings arrived asynchronously (Story 37's i18n split), which left every
    // card an unnamed region. A literal label does not depend on traversing what the heading holds.
    <section className={`card ex-card${ex.skipped ? ' is-skipped' : ''}`} aria-label={exName(ex.exerciseId)}>
      <header className={`ex-head${onReorder ? ' can-reorder' : ''}`} {...longPress.handlers} title={onReorder ? t('reorder.press') : undefined}>
        <span className="pm-pill ex-slot">{t(SLOT_KEY[ex.slot] ?? 'session.slot.extra')}</span>
        <h2 id={titleId} className="ex-name">
          {menu && !ex.skipped ? (
            <button type="button" className="ex-name-btn" aria-expanded={swapOpen} onClick={() => setSwapOpen((v) => !v)}>
              {exName(ex.exerciseId)}
              <Icon name="swap" />
            </button>
          ) : (
            exName(ex.exerciseId)
          )}
        </h2>
      </header>
      {ex.swappedFrom && <p className="small muted">{ex.continues ? t22('swap.continues', { name: exName(ex.swappedFrom) }) : t('cal.swappedFrom', { name: exName(ex.swappedFrom) })}</p>}
      {ex.endedEarly && (
        <p className="small muted" data-testid="ended-early">
          {t22('ended', { n: ex.actual.filter((a) => a.done).length, total: (ex.originalPrescription ?? ex.prescription).filter((p) => p.kind !== 'warmup').length })}
        </p>
      )}
      {extra}
      {notice && (
        <p className="small ex-bw" role="note" data-testid="after-work">
          {notice}
        </p>
      )}

      <div className="ex-orders" aria-label={t('session.orders')}>
        <p className="ex-label">{t('session.orders')}</p>
        {cue && <p className="small ex-cue">{cue}</p>}
        {slot && <p className="small muted ex-why">{whyText(ex.exerciseId, slot, day, s27)}</p>}
        {slot && summaryLine(ex, { kind: loadKindOf(ex.exerciseId), pair }, unit) && <p className="ex-summary num">{summaryLine(ex, { kind: loadKindOf(ex.exerciseId), pair }, unit)}</p>}
        <BodyweightNote ex={ex} unit={unit} onAddLoad={onAddLoad} />
        {ex.prescription.some((p) => p.estimate) && (
          <p className="small ex-estimate">
            <span className="pm-pill">{t('session.estimate')}</span> {t('session.estimateWhy')}
          </p>
        )}
        {corrected && corrected.p.kg !== null && (
          <div className="ex-corrected" role="note" data-testid="load-corrected">
            <p className="small">
              <span className="pm-pill">{tp('loads.corrected')}</span>{' '}
              {tp(`loads.why.${corrected.c.reason}` as PlaybookKey, { old: w(corrected.c.fromKg), now: w(corrected.p.kg) })}
            </p>
            {!anyDone && (
              <button type="button" className="btn btn-sm btn-secondary" onClick={useOld}>
                {tp('loads.useOld', { w: w(corrected.c.fromKg) })}
              </button>
            )}
          </div>
        )}
        {strength}
      </div>

      {slot && !ex.skipped && !ex.machineId && (ex.otherMachine || ex.heavyOk || heavier || lighter) && (
        <div className="ex-corrected" role="note" data-testid="heavier-load">
          {ex.otherMachine ? (
            <p className="small">{t19('machine.on')}</p>
          ) : ex.heavyOk ? (
            <p className="small">{t19('heavy.counted')}</p>
          ) : (
            <>
              <p className="small">{t19(lighter ? 'light.ask' : 'heavy.ask')}</p>
              <div className="row-wrap">
                <button type="button" className="btn btn-sm btn-secondary" onClick={() => (onMachine ? onMachine() : change((e) => ({ ...e, otherMachine: true, heavyOk: undefined })))}>
                  {t19('heavy.machine')}
                </button>
                <button type="button" className="btn btn-sm btn-secondary" onClick={() => change((e) => ({ ...e, heavyOk: true, otherMachine: undefined }))}>
                  {t19('heavy.count')}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {machinePanel}

      {ex.skipped ? (
        <p className="small muted">{t('session.skipped')}</p>
      ) : (
        <ol className="ex-sets">
          {ex.prescription.map((p) => {
            // Story 25 (PB-4.12): his RIR is asked on the last work set (or the last done one when he ended early).
            const a = ex.actual.find((x) => x.order === p.order);
            if (!a) return null;
            return (
              <SetRow
                key={`${p.order}-${unit}`}
                p={p}
                a={a}
                unit={unit}
                bar={bar}
                barbell={!!info.barbell}
                bodyweight={!!info.bodyweight || loadKindOf(ex.exerciseId) === 'band' || loadKindOf(ex.exerciseId) === 'timed'}
                noLoad={!!info.noLoad}
                loadKind={loadKindOf(ex.exerciseId)}
                pair={pair}
                locked={stopped && !a.done && !a.pain}
                // D-066 (PB-4.12 update): the main lift's top and + sets are asked too. They decide the training
                // max, and in Block C the last set is a light back-off whose "5+" tells Philip nothing (PB-4.17).
                rate={p.order === rateOrder || (ex.slot === 'main' && (p.kind === 'top' || p.kind === 'amrap'))}
                onChange={(next, rest) => setActual(p.order, next, rest)}
                onCheckin={(flag, note, ask, reps) => onCheckin(p.order, flag, note, ask, reps)}
                after={
                  <>
                    {optionsAtSet && proposalOrder === p.order ? options : null}
                    {carryAsk && carryAsk.order === p.order && p.kg !== null && (
                      <Suspense fallback={<SlowPart />}>
                        <CarryAsk
                          kg={w(carryAsk.kg)}
                          ordered={w(p.kg)}
                          onYes={() => carryTo(carryAsk.kg, carryAsk.order)}
                          onNo={() => {
                            carryNo.current = carryAsk.kg;
                            setCarryAsk(null);
                          }}
                        />
                      </Suspense>
                    )}
                  </>
                }
              />
            );
          })}
        </ol>
      )}

      {thinking && (
        <p className="small muted" role="status">
          {t('checkin.thinking')}
        </p>
      )}
      {!optionsAtSet && options}

      {stopped && (
        <p className="ex-pain" role="alert">
          {t('session.painText')}
        </p>
      )}

      {noteOpen && <NoteField label={t('session.note')} value={ex.note} savedAt={ex.noteSavedAt ?? null} onSave={(note) => change((e) => ({ ...e, note, noteSavedAt: Date.now() }))} />}

      {swapOpen && menu && (
        <div ref={swapRef} className="ex-swap" role="group" aria-label={t('session.swapTitle')}>
          <>
              {swapNudge && <p className="small">{t22('swap.nudge')}</p>}
              <p className="small">{anyDone ? t22('swap.split', { name: exName(ex.exerciseId) }) : t('session.swapHint')}</p>
              {[menu.pick, ...menu.swaps].map((id) => {
                const kg = id === ex.exerciseId ? (ex.prescription[0]?.kg ?? null) : (swapPreviewKg?.(id) ?? null);
                return (
                  <button
                    key={id}
                    type="button"
                    className="btn btn-sm btn-secondary"
                    aria-pressed={ex.exerciseId === id}
                    onClick={() => {
                      setSwapOpen(false);
                      if (id !== ex.exerciseId) onSwap(id, keep);
                    }}
                  >
                    {exName(id)}
                    {id === menu.pick ? ` · ${t('session.philipsPick')}` : ''}
                    {kg !== null ? ` · ${infoFor(id).pair ? t('session.pair', { w: fmtIn(kg, unit) }) : fmtIn(kg, unit)}` : ''}
                  </button>
                );
              })}
              {slot && (
                <SwapMore
                  day={day}
                  slot={slot}
                  block={block}
                  {...(at ? { at } : {})}
                  current={ex.exerciseId}
                  extra={(id) => {
                    const kg = swapPreviewKg?.(id as ExerciseId) ?? null;
                    return kg !== null ? ` · ${infoFor(id).pair ? t('session.pair', { w: fmtIn(kg, unit) }) : fmtIn(kg, unit)}` : '';
                  }}
                  onPick={(id) => {
                    setSwapOpen(false);
                    if (id !== ex.exerciseId) onSwap(id, keep);
                  }}
                />
              )}
              <label className="review-item">
                <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
                <span>{t('session.swapKeep')}</span>
              </label>
          </>
        </div>
      )}

      {/*
        * Story 40 (0.40.3): the card showed swap, different machine, skip and note at once, on the one
        * screen he reads between sets and called overwhelming. They sit behind "More" now; logging a
        * set, ticking it and the rest timer stay primary and untouched.
        *
        * "Hurts" stays out here on purpose. It is the safety path (PB-7.4), and a tap to find it is a
        * tap too many when something has just gone wrong mid-set.
        */}
      <div className="ex-actions">
        <button type="button" className="btn btn-sm btn-ghost" aria-expanded={moreOpen} onClick={() => setMoreOpen((v) => !v)}>
          {t('session.more')}
        </button>
        {!stopped && !ex.skipped && (
          <button type="button" className="btn btn-sm btn-ghost ex-hurts" onClick={hurts}>
            {t('session.hurts')}
          </button>
        )}
      </div>
      {moreOpen && (
        <div className="ex-actions">
          {menu && !ex.skipped && (ex.actual.some((a) => !a.done) || !anyDone) && (
            <button type="button" className="btn btn-sm btn-secondary" aria-expanded={swapOpen} onClick={() => setSwapOpen((v) => !v)}>
              {t('session.swap')}
            </button>
          )}
          {slot && !ex.skipped && (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              aria-pressed={!!ex.otherMachine}
              disabled={machineHeld}
              onClick={() => (onMachine ? onMachine() : change((e) => ({ ...e, otherMachine: e.otherMachine ? undefined : true, heavyOk: undefined })))}
            >
              {t19('machine.btn')}
            </button>
          )}
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => change((e) => ({ ...e, skipped: !e.skipped }))}>
            {t(ex.skipped ? 'session.unskip' : 'session.skip')}
          </button>
          <button type="button" className="btn btn-sm btn-ghost" aria-expanded={noteOpen} onClick={() => setNoteOpen((v) => !v)}>
            {t('session.noteBtn')}
          </button>
        </div>
      )}
      {slot && !ex.skipped && (
        <Suspense fallback={<SlowPart />}>
          <FeelBox
            slot={ex.slot}
            exerciseId={ex.exerciseId}
            day={day}
            block={block}
            {...(at ? { at } : {})}
            on={!!ex.feltOff}
            onToggle={() => change((e) => ({ ...e, feltOff: e.feltOff ? undefined : true }))}
            onSwap={menu && (ex.actual.some((a) => !a.done) || !anyDone) ? () => setSwapOpen(true) : null}
          />
        </Suspense>
      )}
    </section>
  );
}

/**
 * Story 16 §3.4: a note box that saves on blur or Enter (Shift+Enter = new line) and says "Saved". The
 * text is kept locally while typing, so the stored session isn't rewritten on every keystroke.
 */
export function NoteField({ label, value, savedAt, onSave, testId }: { label: string; value: string; savedAt: number | null; onSave: (note: string) => void; testId?: string }) {
  const [text, setText] = useState(value);
  const [justSaved, setJustSaved] = useState(false);
  const save = () => {
    const next = text.trim();
    if (next === value.trim() && savedAt !== null) {
      setJustSaved(true);
      return;
    }
    onSave(next);
    setJustSaved(true);
  };
  const saved = justSaved && text.trim() === value.trim();
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <textarea
        className="input"
        rows={2}
        maxLength={400}
        value={text}
        data-testid={testId}
        onChange={(e) => {
          setText(e.target.value);
          setJustSaved(false);
        }}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            save();
          }
        }}
      />
      <span className="small muted" aria-live="polite">
        {saved || (savedAt !== null && text.trim() === value.trim() && value.trim() !== '') ? tp('session.noteSaved') : tp('session.noteHint')}
      </span>
    </label>
  );
}

type LoadKind = ReturnType<typeof startRule>['kind'];

/** What goes before the ×: weight, assistance, Bodyweight, Band, or (nothing to anchor on) Your pick. */
function loadText(p: Prescribed, kind: LoadKind, unit: PlateUnit, both = true, pair = false): string | null {
  const w = (kg: number) => (both ? fmtBoth(kg, unit) : fmtIn(kg, unit));
  // Story 17 (PB-4.8): a bodyweight move's kg is load added on top of body weight.
  if (p.kg !== null && kind === 'bodyweight' && !p.assist) return t17('bw.plus', { w: w(p.kg) });
  if (p.kg !== null) return p.assist ? t('session.assist', { w: w(p.kg) }) : pair ? t('session.pair', { w: w(p.kg) }) : w(p.kg);
  if (kind === 'bodyweight') return t('session.bodyweight');
  if (kind === 'band') return t('session.band');
  if (kind === 'timed') return null;
  return t('session.yourPick');
}

/** Reps for one set: Philip's single target when he has one, else the range (+ for AMRAP sets). */
function repsText(p: Prescribed): string {
  const reps = p.targetReps !== undefined && p.kind === 'accessory' ? String(p.targetReps) : p.repMin === p.repMax ? String(p.repMax) : `${p.repMin}–${p.repMax}`;
  return p.timed ? t('session.seconds', { n: reps }) : `${reps}${p.kind === 'amrap' ? '+' : ''}`;
}

export function orderText(p: Prescribed, unit: PlateUnit, kind: LoadKind, pair = false): string {
  const side = p.perSide ? ` ${t('session.perSide')}` : '';
  const load = loadText(p, kind, unit, true, pair);
  return `${load ? `${load} × ` : ''}${repsText(p)}${side}`;
}

/**
 * Story 6 §6: "3 × 10 @ 25 kg (8–12)" — sets × target reps @ weight, the range in brackets.
 * Story 7 (OBS-C94181): dumbbell pairs read per hand, "3 sets · 2 × 12.5 kg × 10 (8–12)".
 */
export function summaryLine(ex: SessionExercise, info: { kind: LoadKind; pair?: boolean }, unit: PlateUnit): string | null {
  const first = ex.prescription.find((p) => p.kind === 'accessory');
  if (!first) return null;
  const sets = ex.prescription.filter((p) => p.kind === 'accessory').length;
  const range = first.repMin !== first.repMax ? ` (${first.repMin}–${first.repMax})` : '';
  const side = first.perSide ? ` ${t('session.perSide')}` : '';
  if (info.pair && first.kg !== null && !first.assist) {
    return t('session.pairSummary', { sets, w: fmtIn(first.kg, unit), reps: repsText(first), side, range });
  }
  const load = loadText(first, info.kind, unit, false);
  return `${sets} × ${repsText(first)}${side}${load ? ` @ ${load}` : ''}${range}`;
}

const KIND_KEY: Record<Prescribed['kind'], StringKey> = {
  warmup: 'session.kind.warmup',
  main: 'session.kind.main',
  amrap: 'session.kind.amrap',
  top: 'session.kind.top',
  backoff: 'session.kind.backoff',
  accessory: 'session.kind.accessory',
};

/** Story 29: a typed set is saved this long after the last key (also on blur and on Done). */
const TYPE_SAVE_MS = 400;

function SetRow({
  p,
  a,
  unit,
  bar,
  barbell,
  bodyweight,
  noLoad,
  loadKind,
  pair,
  locked,
  rate,
  onChange,
  onCheckin,
  after,
}: {
  rate?: boolean;
  noLoad?: boolean;
  after?: ReactNode;
  loadKind: LoadKind;
  pair: boolean;
  p: Prescribed;
  a: ActualSet;
  unit: PlateUnit;
  bar: BarSetup;
  barbell: boolean;
  bodyweight: boolean;
  locked: boolean;
  onChange: (next: ActualSet, restSec?: number) => void;
  onCheckin: (flag: CheckinFlag | null, note: string, ask: boolean, reps?: number) => void;
}) {
  const [talk, setTalk] = useState(false);
  const [kg, setKg] = useState(inputValue(a.kg, unit));
  const [reps, setReps] = useState(a.reps === null ? '' : String(a.reps));
  const kgRef = useRef<HTMLInputElement>(null);
  const repsRef = useRef<HTMLInputElement>(null);
  const plates = barbell && p.kg !== null ? loadFor(p.kg, bar) : null;
  const n = p.order + 1;

  const parsedKg = (v: string): number | null => {
    const x = parseDecimal(v);
    return x === null || !Number.isFinite(x) || x <= 0 ? null : fromDisplay(x, unit);
  };
  const parsedReps = (v: string): number | null => {
    const x = parseDecimal(v);
    return x === null || !Number.isFinite(x) || x < 0 ? null : Math.round(x);
  };
  // Story 29 (D-052, item 4): typed text stays in this row and is written on blur, on Done, or 400 ms after
  // the last key, so a keystroke doesn't save and re-render the whole session.
  const [dirty, setDirty] = useState(false);
  const pending = useRef<{ kg: string; reps: string } | null>(null);
  const timer = useRef<number | null>(null);
  const latest = useRef({ a, onChange, parsedKg, parsedReps });
  latest.current = { a, onChange, parsedKg, parsedReps };
  const typed = (v: { kg: string; reps: string }) => {
    const l = latest.current;
    return { kg: l.parsedKg(v.kg), reps: l.parsedReps(v.reps) };
  };
  const flush = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    const v = pending.current;
    if (!v) return;
    pending.current = null;
    setDirty(false);
    // Typing changes the owner's own numbers: a copied set stops being "as ordered", and a done set reopens.
    const next: ActualSet = { ...latest.current.a, ...typed(v), copiedFromOrder: false, done: false };
    written.current = next;
    latest.current.onChange(next);
  };
  // A tap on Done blurs the field first: the click must build on what the blur just wrote, not on the
  // set as last rendered (the new render may not have arrived yet).
  const written = useRef<ActualSet | null>(null);
  useEffect(() => {
    const w = written.current;
    // Forget it once the stored set shows it (an older write arriving first must not clear it).
    if (w && w.kg === a.kg && w.reps === a.reps && w.done === a.done && w.rir === a.rir) written.current = null;
  }, [a]);
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => () => flushRef.current(), []);
  const edit = (nextKg: string, nextReps: string) => {
    setKg(nextKg);
    setReps(nextReps);
    pending.current = { kg: nextKg, reps: nextReps };
    setDirty(true);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => flushRef.current(), TYPE_SAVE_MS);
  };
  // Story 29 (D-052, item 15): the stored set can change elsewhere (a weight from a note, "I need more
  // time", an accepted check-in). Follow it unless he is typing in that field.
  useEffect(() => {
    if (pending.current) return;
    if (document.activeElement !== kgRef.current) setKg(inputValue(a.kg, unit));
    if (document.activeElement !== repsRef.current) setReps(a.reps === null ? '' : String(a.reps));
  }, [a.kg, a.reps, unit]);
  // Until the stored set comes back, show what was just written (a blur right before a tap on Done).
  const shown: ActualSet = dirty ? { ...a, ...typed({ kg, reps }), done: false } : (written.current ?? a);
  const ready = canMarkDone(shown, bodyweight);
  // The rating goes on the set as he sees it (typed numbers included, written now).
  const pickRir = (rir: number) => {
    const v = pending.current;
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    pending.current = null;
    setDirty(false);
    const base: ActualSet = v ? { ...a, ...typed(v), copiedFromOrder: false, done: false } : (written.current ?? a);
    const next: ActualSet = { ...base, rir };
    written.current = next;
    onChange(next);
  };
  const toggleDone = () => {
    if (pending.current) {
      // Done writes the typed numbers at once, ticked.
      const v = pending.current;
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = null;
      pending.current = null;
      setDirty(false);
      const next: ActualSet = { ...a, ...typed(v), copiedFromOrder: false, done: true };
      written.current = next;
      onChange(next, p.restSec);
      return;
    }
    const base = written.current ?? a;
    const next: ActualSet = { ...base, done: !base.done };
    if (written.current) written.current = next;
    onChange(next, base.done ? undefined : p.restSec);
  };

  return (
    <li className={`set-row${shown.done ? ' is-done' : ''}${p.kind === 'warmup' ? ' is-warmup' : ''}`}>
      <div className="set-order">
        <span className="set-n">{t('session.setN', { n })}</span>
        <span className="set-kind small">{t(KIND_KEY[p.kind])}</span>
        <span className="set-target num">{orderText(p, unit, loadKind, pair)}</span>
        {pair && p.kg !== null && <span className="set-total small muted num">{t('session.pairTotal', { w: fmtIn(p.kg * 2, unit) })}</span>}
        <span className="set-meta small muted num">
          {p.kind === 'warmup'
            ? t('session.restOnly', { t: fmtRest(p.restSec) })
            : `${t('session.rir', { rir: `${p.rir}+` })} · ${t('session.rest', { t: fmtRest(p.restSec) })}`}
        </span>
        {plates && (
          <span className="set-plates small num">
            {plates.perSide.length
              ? t('session.plates', { plates: plates.perSide.join(' + '), unit: plates.unit })
              : t('session.barOnly')}
          </span>
        )}
      </div>
      <div className="set-log">
        {pair && (
          <span aria-hidden="true" className="set-pair num">
            2 ×
          </span>
        )}
        {noLoad ? (
          <span className="set-pair" data-testid="bw-only">
            {t22('bw.field')}
          </span>
        ) : (
        <label className="set-field">
          <span className="visually-hidden">{t(pair ? 'session.yourKgHand' : 'session.yourKg', { n, unit })}</span>
          <input
            ref={kgRef}
            className="input num"
            inputMode="decimal"
            enterKeyHint="next"
            autoComplete="off"
            onBlur={flush}
            value={kg}
            placeholder={p.kg !== null ? inputValue(p.kg, unit) : unit}
            disabled={locked}
            onChange={(e) => edit(e.target.value, reps)}
          />
          <span aria-hidden="true" className="set-unit">{unit}</span>
        </label>
        )}
        <span aria-hidden="true">×</span>
        <label className="set-field">
          <span className="visually-hidden">{t('session.yourReps', { n })}</span>
          <input
            ref={repsRef}
            className="input num"
            inputMode="numeric"
            enterKeyHint="next"
            autoComplete="off"
            onBlur={flush}
            value={reps}
            placeholder={p.kind === 'amrap' ? '?' : String(p.targetReps ?? p.repMax)}
            disabled={locked}
            onChange={(e) => edit(kg, e.target.value)}
          />
        </label>
        {canCopyOrder(p, bodyweight || loadKind === 'band' || loadKind === 'timed') && !shown.done && (
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            disabled={locked}
            aria-label={t('session.asOrderedN', { n })}
            onClick={() => {
              const next = copyOrder(p, a);
              if (timer.current !== null) window.clearTimeout(timer.current);
              timer.current = null;
              pending.current = null;
              setDirty(false);
              setKg(next.kg === null ? '' : inputValue(next.kg, unit));
              setReps(String(next.reps));
              onChange(next, p.restSec);
            }}
          >
            {t('session.asOrdered')}
          </button>
        )}
        <button
          type="button"
          className="btn btn-sm set-check"
          aria-pressed={shown.done}
          aria-label={t(shown.done ? 'session.undoneN' : 'session.doneN', { n })}
          disabled={locked || (!shown.done && !ready)}
          onClick={toggleDone}
        >
          {shown.done ? '✓' : t('session.done')}
        </button>
      </div>
      {/* Story 29 (D-052, item 1): asked as soon as reps are in, not only after Done. */}
      {rate && (shown.done || shown.reps !== null) && (
        <Suspense fallback={null}>
          <RirAsk rir={shown.rir} onPick={pickRir} ordered={p.kind === 'amrap' ? undefined : p.rir} decides={!!p.rated} />
        </Suspense>
      )}
      {/* D-066: a rep count far above the order is usually a typo (a warm-up of 5 logged as 54). He decides. */}
      {!dirty && !locked && repsTypo(p, a) && (
        <p className="small ex-corrected" role="note" data-testid="reps-typo">
          {t19('reps.typo', { n: a.reps ?? 0, m: p.repMax })}{' '}
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            onClick={() => {
              setReps(String(p.repMax));
              onChange({ ...a, reps: p.repMax });
            }}
          >
            {t19('reps.fix', { m: p.repMax })}
          </button>
        </p>
      )}
      {p.kind !== 'warmup' && !locked && (
        <button type="button" className="set-talk small" aria-expanded={talk} onClick={() => setTalk((v) => !v)}>
          {a.flag ? flagLabel(a.flag) : t('checkin.open')}
          {a.note ? ` · “${a.note.slice(0, 40)}${a.note.length > 40 ? '…' : ''}”` : ''}
        </button>
      )}
      {talk && (
        <CheckinPanel
          n={n}
          initialFlag={a.flag ?? null}
          initialNote={a.note ?? ''}
          initialReps={a.reps}
          timed={!!p.timed}
          onSend={(flag, note, ask, reps) => {
            setTalk(false);
            onCheckin(flag, note, ask, reps);
          }}
        />
      )}
      {after}
    </li>
  );
}

/** Story 27 (OBS-3E7166): the line follows the exercise; the slot's line only when no rule names its muscle. */
function whyText(exerciseId: string, slot: Slot, day: Day, s27: CheckinChunk | null): string {
  if (isExtraSlot(slot)) return t('why.extra');
  const m = s27?.whyMuscle(exerciseId);
  return m && s27 ? s27.t27w(`why.${m}`) : t(`why.D${day}-${slot}` as StringKey);
}

const FLAG_KEY: Record<Exclude<CheckinFlag, 'stop'>, StringKey> = {
  breath: 'checkin.flag.breath',
  heavy: 'checkin.flag.heavy',
  easy: 'checkin.flag.easy',
  pain: 'checkin.flag.pain',
};
/** Story 22: "Done for this one" lives in the Story 22 pack (keeps the first screen's strings as they were). */
export const flagLabel = (f: CheckinFlag): string => (f === 'stop' ? t22('flag.stop') : t(FLAG_KEY[f]));

/**
 * Tell Philip how this set went. OBS-097D6D: one tap on a flag answers at once with Philip's options
 * (no Send needed). A typed note can go to Philip (Gemini) with "Ask Philip".
 */
function CheckinPanel({
  n,
  initialFlag,
  initialNote,
  initialReps,
  timed,
  onSend,
}: {
  n: number;
  initialFlag: CheckinFlag | null;
  initialNote: string;
  initialReps: number | null;
  timed: boolean;
  onSend: (flag: CheckinFlag | null, note: string, ask: boolean, reps?: number) => void;
}) {
  const s27 = useCheckinChunk();
  const [flag, setFlag] = useState<CheckinFlag | null>(initialFlag);
  const [note, setNote] = useState(initialNote);
  // Story 27 (OBS-03B5D8): "Too heavy" first asks how many reps he got, then Philip decides from that.
  const [askReps, setAskReps] = useState(false);
  const [reps, setReps] = useState(initialReps !== null && initialReps > 0 ? String(initialReps) : '');
  const repsN = Number(reps);
  const repsOk = reps.trim() !== '' && Number.isInteger(repsN) && repsN >= 0 && repsN <= 100;
  return (
    <div className="checkin" role="group" aria-label={t('checkin.title', { n })}>
      <div className="checkin-flags" role="radiogroup" aria-label={t('checkin.how')}>
        {CHECKIN_FLAGS.map((f) => (
          <button
            key={f}
            type="button"
            role="radio"
            aria-checked={flag === f}
            className="btn btn-sm btn-secondary"
            onClick={() => {
              setFlag(f);
              if (f === 'heavy' && !timed) {
                setAskReps(true);
                return;
              }
              setAskReps(false);
              onSend(f, note.trim(), false);
            }}
          >
            {flagLabel(f)}
          </button>
        ))}
      </div>
      {askReps && (
        <div className="checkin-reps row" data-testid="heavy-reps">
          <label className="field">
            <span className="field-label">{s27?.t27w('heavy.ask')}</span>
            <input
              className="input num"
              inputMode="numeric"
              pattern="[0-9]*"
              autoFocus
              value={reps}
              onChange={(e) => setReps(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
            />
          </label>
          <button type="button" className="btn btn-sm btn-primary" disabled={!repsOk} onClick={() => onSend('heavy', note.trim(), false, repsN)}>
            {s27?.t27w('heavy.send')}
          </button>
        </div>
      )}
      <label className="field">
        <span className="field-label">{t('checkin.noteLabel')}</span>
        <textarea className="input" rows={2} value={note} maxLength={400} onChange={(e) => setNote(e.target.value)} />
      </label>
      <button type="button" className="btn btn-sm btn-primary" disabled={!note.trim()} onClick={() => onSend(flag, note.trim(), true)}>
        {t('checkin.send')}
      </button>
    </div>
  );
}

export interface CheckinProposal {
  message: string;
  options: (CheckinOption & { previewKg?: number })[];
  source: 'rules' | 'gemini';
}

/** One option in words. Loads show the new weight; dumbbell pairs per hand. */
function optionText(o: CheckinOption & { previewKg?: number }, unit: PlateUnit, pair: boolean, s27: CheckinChunk | null): string {
  const c = o.change;
  const w = (kg: number) => (pair ? t('session.pair', { w: fmtIn(kg, unit) }) : fmtIn(kg, unit));
  if (o.id === 'ai') {
    const parts: string[] = [];
    const dir = loadDirection(c);
    if (dir !== 0) parts.push(o.previewKg !== undefined ? t(dir < 0 ? 'checkin.opt.drop' : 'checkin.opt.up', { w: w(o.previewKg) }) : tp(dir < 0 ? 'checkin.change.rirLighter' : 'checkin.change.rirHeavier', { n: Math.abs(c.rirDelta ?? 0) || 1 }));
    if (c.restExtraSec > 0) parts.push(t('checkin.change.rest', { s: c.restExtraSec }));
    if (c.dropSets > 0) parts.push(t('checkin.change.drop', { n: c.dropSets }));
    if (c.endAll) return t22('opt.endHere');
    return t('checkin.opt.ai', { what: parts.join(', ') });
  }
  if (c.endAll) return t22('opt.endHere');
  if (o.scope === 'session') return t('checkin.opt.later', { s: c.restExtraSec });
  const dir = loadDirection(c);
  if (dir !== 0) {
    if (o.previewKg !== undefined) return t(dir < 0 ? 'checkin.opt.drop' : 'checkin.opt.up', { w: w(o.previewKg) });
    return tp(dir < 0 ? 'checkin.change.rirLighter' : 'checkin.change.rirHeavier', { n: Math.abs(c.rirDelta ?? 0) || 1 });
  }
  if (s27 && o.id === 'swapEasier') return s27.t27w('opt.swapEasier');
  if (s27 && o.id === 'noteLoad' && o.previewKg !== undefined) return s27.t27w('opt.noteLoad', { w: w(o.previewKg) });
  if (s27 && o.id === 'holdLight' && c.targetReps !== undefined && o.previewKg !== undefined) return s27.t27w('opt.holdLight', { w: w(o.previewKg), n: c.targetReps });
  if (c.targetReps !== undefined) return t(o.id === 'repsDown' || o.id === 'holdLight' ? 'checkin.opt.repsDown' : 'checkin.opt.repsUp', { n: c.targetReps });
  if (c.dropSets > 0) return t('checkin.opt.oneLess');
  if (c.restExtraSec < 0) return t('checkin.opt.restLess', { s: -c.restExtraSec });
  return t('checkin.opt.rest', { s: c.restExtraSec });
}

/**
 * Philip's options (OBS-097D6D): his pick is ticked; the owner can tick others (one per kind) and
 * Apply. Nothing changes until Apply. Done sets never change.
 */
function ProposalCard({
  proposal,
  unit,
  pair,
  onAccept,
  onDecline,
}: {
  proposal: CheckinProposal;
  ex: SessionExercise;
  unit: PlateUnit;
  pair: boolean;
  onAccept?: (picked: readonly CheckinOption[]) => void;
  onDecline?: () => void;
}) {
  const s27 = useCheckinChunk();
  const [picked, setPicked] = useState<string[]>(() => (proposal.options[0] ? [proposal.options[0].id] : []));
  const toggle = (o: CheckinOption) =>
    setPicked((cur) => {
      if (cur.includes(o.id)) return cur.filter((id) => id !== o.id);
      const groupOf = (id: string) => proposal.options.find((x) => x.id === id)?.group;
      // One pick per kind; Philip's own read of the note replaces the rule picks and the other way round.
      return [...cur.filter((id) => groupOf(id) !== o.group && (o.group === 'ai' ? false : groupOf(id) !== 'ai')), o.id];
    });
  const chosen = proposal.options.filter((o) => picked.includes(o.id));
  return (
    <div className="checkin-proposal" role="status">
      <p className="pm-dialog-text">
        <span className="checkin-speaker">{t('coach.speaker')}</span> {proposal.message}
      </p>
      {proposal.options.length > 0 ? (
        <>
          <p className="small muted">{t('checkin.pick')}</p>
          <div className="checkin-options" role="group" aria-label={t('checkin.optionsLabel')}>
            {proposal.options.map((o, i) => (
              <button key={o.id} type="button" role="checkbox" aria-checked={picked.includes(o.id)} className="btn btn-sm btn-secondary checkin-option" onClick={() => toggle(o)}>
                <span className="checkin-tick" aria-hidden="true">
                  {picked.includes(o.id) ? '✓' : ''}
                </span>
                <span>
                  {optionText(o, unit, pair, s27)}
                  {i === 0 ? <span className="small muted"> · {t('session.philipsPick')}</span> : null}
                </span>
              </button>
            ))}
          </div>
          <div className="ex-actions">
            <button type="button" className="btn btn-sm btn-primary" disabled={chosen.length === 0} onClick={() => onAccept?.(chosen)}>
              {t('checkin.apply')}
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={onDecline}>
              {t('checkin.decline')}
            </button>
          </div>
        </>
      ) : (
        <div className="ex-actions">
          <button type="button" className="btn btn-sm btn-secondary" onClick={onDecline}>
            {t('checkin.ok')}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Story 17 (OBS-0E95EF, PB-4.8): what a bodyweight move's order means today: reps first, then one more
 * set, then (his yes, never automatic) added load; far under the range, the assisted version.
 */
function BodyweightNote({ ex, unit, onAddLoad }: { ex: SessionExercise; unit: PlateUnit; onAddLoad?: ((kg: number, reps: number) => Promise<void>) | undefined }) {
  const [answer, setAnswer] = useState<'added' | 'kept' | null>(null);
  const first = ex.prescription.find((p) => p.kind === 'accessory');
  if (!first?.bw || first.bw === 'first') return null;
  const sets = ex.prescription.filter((p) => p.kind === 'accessory').length;
  const reps = first.targetReps ?? first.repMax;
  const step = fmtIn(PB_BODYWEIGHT.addKg, unit);
  if (first.bw === 'reps') return <p className="small ex-bw">{t17('bw.now.reps', { reps })}</p>;
  if (first.bw === 'set') return <p className="small ex-bw">{t17('bw.now.set')}</p>;
  if (first.bw === 'assisted') return <p className="small ex-bw">{t17('bw.assisted', { reps: first.repMin })}</p>;
  if (first.bw === 'top') return <p className="small ex-bw">{t22('bw.top')}</p>;
  // offerLoad
  if (answer === 'kept') return null;
  if (answer === 'added') return <p className="small ex-bw" role="status">{t17('bw.added', { kg: step, reps: first.repMin })}</p>;
  return (
    <div className="stack-xs ex-bw" data-testid="bw-offer">
      <p className="small">{t17('bw.now.offer', { sets, reps, kg: step })}</p>
      {onAddLoad && (
        <div className="ex-actions">
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            onClick={() => void onAddLoad((first.kg ?? 0) + PB_BODYWEIGHT.addKg, first.repMin).then(() => setAnswer('added'))}
          >
            {t17('bw.addLoad', { kg: step })}
          </button>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setAnswer('kept')}>
            {t17('bw.keepBw')}
          </button>
        </div>
      )}
    </div>
  );
}
