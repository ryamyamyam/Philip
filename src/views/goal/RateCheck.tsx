/**
 * Story 24 (D-047, PB-2.3): the running goal's pace, checked once against the playbook band. Out of band
 * → one line with Philip's in-band date and "Update goals" (Philip proposes there, nothing changes until
 * he confirms). "Leave it" hides it for this goal. Lazy (Progress › Goals).
 */
import { setMeta } from '../../db/repo';
import { useMeta, useProfile } from '../../hooks/useData';
import { useGoalState } from '../../hooks/useGoal';
import { t24 } from '../../i18n/s24';
import { suggestDeadline } from '../../lib/goal/deadline';
import { todayYmd } from '../../lib/date';
import { fmtDate, fmtNum } from '../../lib/format';
import { ratesFor } from '../../lib/training/cycleGoal';
import { useUI } from '../../ui';
import { profileYears } from '../../lib/playbook/rules';

const KEY = 'rateCheck24';

export default function RateCheck() {
  const goal = useGoalState();
  const profile = useProfile();
  const seen = useMeta<string>(KEY);
  const { openSheet } = useUI();
  const c = goal?.cycle;
  if (!c || !profile || seen === undefined || goal.cycleDone || c.endedEarly) return null;
  const g = c.goal;
  const id = `${c.index}-${g.endWeightKg}-${g.deadline ?? ''}`;
  if (seen === id || c.phase === 'maintain') return null;
  const band = ratesFor({ trainingYears: profileYears(profile), bfPct: profile.bodyFatPct ?? null, sex: profile.sex ?? null })[c.phase];
  const pct = Math.abs(g.weeklyRatePct);
  const hi = Math.max(Math.abs(band.min), Math.abs(band.max));
  if (!(pct > hi + 1e-9)) return null;
  const lo = Math.min(Math.abs(band.min), Math.abs(band.max));
  const date = suggestDeadline(c.phase, g.startWeightKg, g.endWeightKg, todayYmd(), ratesFor({ trainingYears: profileYears(profile), bfPct: profile.bodyFatPct ?? null, sex: profile.sex ?? null })).date;
  return (
    <section className="card stack-sm" data-testid="rate-check">
      <p className="small warn-text num">{t24('rate.active', { pct: fmtNum(pct, 2), min: fmtNum(lo, 2), max: fmtNum(hi, 2), date: fmtDate(date, 'short') })}</p>
      <div className="row-wrap">
        <button type="button" className="btn btn-sm btn-secondary" onClick={() => openSheet({ kind: 'goal', manual: true })}>
          {t24('rate.move')}
        </button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => void setMeta(KEY, id)}>
          {t24('rate.leave')}
        </button>
      </div>
    </section>
  );
}
