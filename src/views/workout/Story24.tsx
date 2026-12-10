/**
 * Story 24 (D-047): the superset line (PB-5.7) and the drop-off line (PB-4.10) on an exercise card. Lazy:
 * the workout chunk stays inside its budget.
 */
import { t24 } from '../../i18n/s24';

export default function PairLine({ drop, partner, first, onSplit }: { drop: 'rest' | 'set' | undefined; partner: string | null; first: boolean; onSplit: () => void }) {
  return (
    <div className="ex-corrected" role="note" data-testid="s24-line">
      {drop && <p className="small">{t24(drop === 'set' ? 'drop.set' : 'drop.rest')}</p>}
      {partner && (
        <div className="row-wrap" data-testid="superset">
          <span className="pm-pill">{first ? 'A' : 'B'}</span>
          <p className="small">{t24(first ? 'pair.first' : 'pair.second', { name: partner })}</p>
          <button type="button" className="btn btn-sm btn-secondary" onClick={onSplit}>
            {t24('pair.split')}
          </button>
        </div>
      )}
    </div>
  );
}
