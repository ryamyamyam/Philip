/** Story 32 (D-055): Progress › Strength › Past training: what the imported history adds up to. */
import { StatPanel } from '../../components/StatPanel';
import { t } from '../../i18n';
import { fmtDate } from '../../lib/format';
import { LIFTS } from '../../lib/training/program';
import { fmtIn } from '../../views/workout/units';
import { LIFT_KEY } from '../../views/workout/session/shared';
import { useHistory } from './store';
import { summarize } from './summary';
import { th } from './internal/i18n';

export function PastTraining({ unit }: { unit: 'kg' | 'lb' }) {
  const h = useHistory();
  if (!h || !h.sessions.length) return null;
  const s = summarize(h);
  return (
    <StatPanel title={th('pastTitle')}>
      <div className="stack-sm" data-testid="past-training">
        <p className="small num">{th('pastLine', { sessions: s.sessions, from: fmtDate(s.from!, 'short'), to: fmtDate(s.to!, 'short'), perWeek: s.perWeek })}</p>
        {LIFTS.map((l) => {
          const x = s.lifts[l];
          if (!x.years.length && !x.tested.length) return null;
          return (
            <p key={l} className="small num">
              {th('pastLift', {
                lift: t(LIFT_KEY[l]),
                years: x.years.map((y) => `${y.year} ${fmtIn(y.kg, unit)}`).join(', ') || th('pastNone'),
                tested: x.tested.map((p) => `${p.note ? th('pastInjured', { w: fmtIn(p.kg, unit) }) : fmtIn(p.kg, unit)} ${fmtDate(p.date, 'short')}`).join(', ') || th('pastNone'),
              })}
            </p>
          );
        })}
        {s.lifts && h.prs.length > 0 && <p className="small">{th('pastNudge')}</p>}
      </div>
    </StatPanel>
  );
}
