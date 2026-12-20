/**
 * Story 31 (PB-8.7, D-054): Progress › Strength › "Log a PR". A PR he did himself: lift, weight × reps, date.
 * It is a green point on the record chart and never changes the training max on its own: "Use it for my
 * training max?" appends a re-test row (the same as Settings › Re-test with these numbers).
 */
import { useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../components/Toast';
import { newId } from '../../db/db';
import { addTm, updateTrainingProgram } from '../../db/repo';
import type { LoggedPr, TrainingProgram } from '../../db/types';
import { t, type StringKey } from '../../i18n';
import { t31 } from '../../i18n/s31';
import { todayYmd } from '../../lib/date';
import { parseDecimal } from '../../lib/numbers';
import { epley, LIFTS, tmFromOneRm, type LiftId } from '../../lib/training/program';
import { fmtIn, fromDisplay } from '../workout/units';

/** The PR he typed, or null when it doesn't make sense (kg > 0, 1–12 reps, not in the future). */
export function parsePr(lift: LiftId, weight: string, reps: string, date: string, unit: 'kg' | 'lb', today: string): Omit<LoggedPr, 'id' | 'createdAt'> | null {
  const w = parseDecimal(weight);
  const r = Number(reps);
  if (w === null || !(w > 0) || !Number.isInteger(r) || r < 1 || r > 12 || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) return null;
  const kg = fromDisplay(w, unit);
  return { lift, kg, reps: r, date, oneRmKg: Math.round((r === 1 ? kg : epley(kg, r)) * 10) / 10 };
}

export function LogPr({ program, unit }: { program: TrainingProgram; unit: 'kg' | 'lb' }) {
  const toast = useToast();
  const today = todayYmd();
  const [open, setOpen] = useState(false);
  const [lift, setLift] = useState<LiftId>('squat');
  const [w, setW] = useState('');
  const [r, setR] = useState('1');
  const [date, setDate] = useState(today);
  const [offer, setOffer] = useState<LoggedPr | null>(null);
  const pr = parsePr(lift, w, r, date, unit, today);
  if (!open)
    return (
      <>
        <button type="button" className="btn btn-secondary btn-block" onClick={() => setOpen(true)}>
          {t31('pr.log')}
        </button>
        {offer && <UseForTm pr={offer} program={program} onDone={() => setOffer(null)} />}
      </>
    );
  return (
    <div className="card stack-sm" data-testid="log-pr">
      <h3>{t31('pr.title')}</h3>
      <div className="segmented segmented-sm" role="radiogroup" aria-label={t31('pr.lift')}>
        {LIFTS.map((l) => (
          <button key={l} type="button" role="radio" aria-checked={lift === l} onClick={() => setLift(l)}>
            {t(`training.liftShort.${l}` as StringKey)}
          </button>
        ))}
      </div>
      <div className="setup-inputs">
        <label className="field">
          <span className="field-label">{`${t31('pr.kg')} (${unit})`}</span>
          <input className="input num" inputMode="decimal" value={w} onChange={(e) => setW(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">{t31('pr.reps')}</span>
          <input className="input num" inputMode="numeric" value={r} onChange={(e) => setR(e.target.value)} />
        </label>
      </div>
      <label className="field">
        <span className="field-label">{t31('pr.date')}</span>
        <input className="input num" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      {pr ? pr.reps > 1 && <p className="small num">{t31('pr.oneRm', { w: fmtIn(pr.oneRmKg, unit) })}</p> : w !== '' && <p className="small">{t31('pr.bad')}</p>}
      <div className="row">
        <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>
          {t31('pr.cancel')}
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={!pr}
          onClick={() => {
            if (!pr) return;
            const entry: LoggedPr = { ...pr, id: newId(), createdAt: Date.now() };
            void updateTrainingProgram({ loggedPrs: [...(program.loggedPrs ?? []), entry] }).then(() => {
              toast(t31('pr.saved'));
              setOpen(false);
              setW('');
              setR('1');
              setDate(today);
              setOffer(entry);
            });
          }}
        >
          {t31('pr.save')}
        </button>
      </div>
    </div>
  );
}

/** "Use it for my training max?": a re-test row from this PR (tmHistory stays append-only). */
function UseForTm({ pr, program, onDone }: { pr: LoggedPr; program: TrainingProgram; onDone: () => void }) {
  return (
    <ConfirmDialog
      title={t31('pr.useTm')}
      body={t31('pr.useTmLine')}
      confirmLabel={t31('start.yes')}
      onCancel={onDone}
      onConfirm={() => void addTm({ lift: pr.lift, tmKg: tmFromOneRm(pr.oneRmKg), effectiveCycle: Math.max(1, program.currentCycle), reason: 'retest' }).then(onDone)}
    />
  );
}
