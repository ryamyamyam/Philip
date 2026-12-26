/** Story 28 (D-051): Settings › App › Extra features (lazy). Each switch saves at once on this device. */
import { useState } from 'react';
import { setMeta } from '../../db/repo';
import { EXTRA_IDS, EXTRAS_KEY, useExtras, type ExtraId } from './flags';
import { tx, type ExtrasKey } from './internal/i18n';

export default function ExtrasSettings({ bare = false }: { bare?: boolean } = {}) {
  const stored = useExtras();
  // Shown at once; the saved value catches up (the live query answers after the write).
  const [draft, setDraft] = useState<Partial<Record<ExtraId, boolean>>>({});
  const extras = { ...stored, ...draft };
  const set = (id: ExtraId, on: boolean) => {
    setDraft((d) => ({ ...d, [id]: on }));
    void setMeta(EXTRAS_KEY, { ...extras, [id]: on });
  };
  return (
    <section className="stack-sm settings-sub" {...(bare ? { 'aria-label': tx('title') } : { 'aria-labelledby': 'extras-h' })} data-testid="extras-settings">
      {/* Story 40 (0.40.1): promoted to its own Settings group, whose header carries the title. */}
      {!bare && <h3 id="extras-h">{tx('title')}</h3>}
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
