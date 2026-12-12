import { useState } from 'react';
import { DialogBar } from '../../components/DialogBar';
import { GymCharacter } from '../../components/GymCharacter';
import { Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toast';
import { answerCalibration } from '../../db/calibrateRepo';
import { META } from '../../db/repo';
import type { Macros } from '../../db/types';
import { useMeta } from '../../hooks/useData';
import { t } from '../../i18n';
import { tc } from '../../i18n/calibrate';
import { todayYmd } from '../../lib/date';
import { fmtDate, fmtG, fmtKcal, fmtNum } from '../../lib/format';
import type { CalibOffer } from '../../lib/goal/calibrate';
import { PB_CALIBRATE } from '../../lib/playbook/rules';
import { useUI } from '../../ui';

const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmtNum(Math.abs(n), 2)}`;
const macros = (m: Macros) => tc('cal26.macros', { kcal: fmtKcal(m.calories), p: fmtG(m.proteinG), f: fmtG(m.fatG), c: fmtG(m.carbsG) });

/**
 * Story 26 (PB-2.4): the weekly calorie check. Shows the two weeks' trend pace against the plan, the
 * measured maintenance, and the new targets; nothing changes until Yes. Not now waits two weeks.
 */
export default function CalibrateSheet() {
  const { closeSheet } = useUI();
  const toast = useToast();
  const offer = useMeta<CalibOffer>(META.calibrationOffer);
  const [busy, setBusy] = useState(false);

  const answer = async (yes: boolean) => {
    if (!offer) return;
    setBusy(true);
    try {
      await answerCalibration(offer, yes, todayYmd());
      toast(tc(yes ? 'cal26.applied' : 'cal26.noNote'));
      closeSheet();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      title={tc('cal26.title')}
      onClose={closeSheet}
      footer={
        offer ? (
          <div className="stack-sm">
            <button type="button" className="btn btn-primary btn-block" disabled={busy} onClick={() => void answer(true)}>
              {tc('cal26.yes')}
            </button>
            <button type="button" className="btn btn-secondary btn-block" disabled={busy} onClick={() => void answer(false)}>
              {tc('cal26.no')}
            </button>
          </div>
        ) : undefined
      }
    >
      <div className="stack calibrate-sheet">
        {offer === null && <p className="small">{tc('cal26.gone')}</p>}
        {offer && (
          <>
            <DialogBar speaker={t('coach.speaker')} portrait={<GymCharacter pose="point-up" framing="bust" scale={2} className="pm-dialog-portrait" />}>
              {tc(offer.deltaKcal < 0 ? 'cal26.lineDown' : 'cal26.lineUp', { n: fmtKcal(Math.abs(offer.deltaKcal)) })}
            </DialogBar>

            <section className="card stack-sm" aria-labelledby="cal26-pace">
              <h3 id="cal26-pace">{tc('cal26.pace')}</h3>
              <ul className="stack-xs">
                {offer.weeks.map((w) => (
                  <li key={w.start} className="small num">
                    {tc('cal26.week', { date: fmtDate(w.start, 'short') })}: <strong>{tc('cal26.rate', { rate: signed(w.ratePct ?? 0) })}</strong>
                  </li>
                ))}
                <li className="small num">
                  {tc('cal26.planned')}: <strong>{tc('cal26.rate', { rate: signed(offer.plannedPct) })}</strong>
                </li>
              </ul>
              <p className="small muted">{tc('cal26.tolerance', { tol: fmtNum(PB_CALIBRATE.tolerancePct, 2) })}</p>
              <p className="small">{offer.maintenanceKcal !== null ? tc('cal26.maint', { kcal: fmtKcal(offer.maintenanceKcal) }) : tc('cal26.maintNone')}</p>
            </section>

            <section className="card stack-sm" aria-labelledby="cal26-targets">
              <h3 id="cal26-targets">{tc('cal26.targets')}</h3>
              <p className="small num">
                <strong>{tc('cal26.now')}:</strong> {macros(offer.from)}
              </p>
              <p className="small num">
                <strong>{tc('cal26.new')}:</strong> {macros(offer.to)}
              </p>
              <p className="small muted">{tc('cal26.why')}</p>
            </section>
          </>
        )}
      </div>
    </Sheet>
  );
}
