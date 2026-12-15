/** Story 28 (D-051): Settings › App › Extra features (lazy). Each switch saves at once on this device. */
import { setMeta } from '../../db/repo';
import { EXTRA_IDS, EXTRAS_KEY, useExtras, type ExtraId } from './flags';
import { tx, type ExtrasKey } from './internal/i18n';

export default function ExtrasSettings() {
  const extras = useExtras();
  const set = (id: ExtraId, on: boolean) => void setMeta(EXTRAS_KEY, { ...extras, [id]: on });
  return (
    <section className="stack-sm settings-sub" aria-labelledby="extras-h" data-testid="extras-settings">
      <h3 id="extras-h">{tx('title')}</h3>
      <p className="small muted">{tx('intro')}</p>
      {EXTRA_IDS.map((id) => (
        <label key={id} className="review-item">
          <input type="checkbox" checked={extras[id]} onChange={(e) => set(id, e.target.checked)} data-testid={`extra-${id}`} />
          <span>
            {tx(`${id}.label` as ExtrasKey)}
            <span className="small muted" style={{ display: "block" }}>{tx(`${id}.hint` as ExtrasKey)}</span>
          </span>
        </label>
      ))}
    </section>
  );
}
