import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SessionExercise } from '../../db/types';
import { t, type StringKey } from '../../i18n';
import { dropIndex, moveTo } from '../../lib/training/order';
import '../../i18n/lazyEn';

const SLOT_KEY: Partial<Record<SessionExercise['slot'], StringKey>> = {
  main: 'session.slot.main',
  A1: 'session.slot.A1',
  A2: 'session.slot.A2',
  B: 'session.slot.B',
};

interface Drag {
  index: number;
  pointerId: number;
  downY: number;
  y: number;
  downTop: number;
}

/**
 * Story 10 (OBS-DD5F16): reorder mode. Every exercise folds to its title bar and floats; drag one
 * (or use its Up/Down buttons) to where it should go, then Save. Story 22 (PB-5.4): the main lift
 * moves too (incline before bench). Nothing is saved until Save; Cancel keeps the old order.
 */
export function ReorderList({ exercises, onSave, onCancel }: { exercises: readonly SessionExercise[]; onSave: (next: SessionExercise[]) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState<SessionExercise[]>(() => [...exercises]);
  const [drag, setDrag] = useState<Drag | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const rows = useRef<(HTMLLIElement | null)[]>([]);
  const boxRef = useRef<HTMLElement>(null);
  // The list opens where the session was scrolled; bring it into view.
  useEffect(() => {
    boxRef.current?.scrollIntoView?.({ block: 'start' });
  }, []);

  // The lifted row follows the finger; its layout slot moves under it as the order changes.
  useLayoutEffect(() => {
    rows.current.forEach((el, i) => {
      if (!el) return;
      el.style.transform = drag && i === drag.index ? `translateY(${drag.y - drag.downY - (el.offsetTop - drag.downTop)}px)` : '';
    });
  }, [drag, draft]);

  const start = (e: React.PointerEvent<HTMLLIElement>, index: number) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ index, pointerId: e.pointerId, downY: e.clientY, y: e.clientY, downTop: e.currentTarget.offsetTop });
  };
  const move = (e: React.PointerEvent<HTMLLIElement>) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const list = listRef.current;
    if (!list) return;
    const y = e.clientY - list.getBoundingClientRect().top;
    const mids = rows.current.map((el) => (el ? el.offsetTop + el.offsetHeight / 2 : 0));
    const to = dropIndex(mids, y, drag.index);
    if (to !== drag.index) {
      const next = moveTo(draft, drag.index, to);
      const landed = next.indexOf(draft[drag.index] as SessionExercise);
      setDraft(next);
      setDrag({ ...drag, index: landed, y: e.clientY });
    } else {
      setDrag({ ...drag, y: e.clientY });
    }
  };
  const end = (e: React.PointerEvent<HTMLLIElement>) => {
    if (drag && e.pointerId === drag.pointerId) setDrag(null);
  };
  const step = (index: number, dir: -1 | 1) => setDraft((d) => moveTo(d, index, index + dir));

  return (
    <section ref={boxRef} className="card stack-sm reorder" aria-labelledby="reorder-h">
      <h2 id="reorder-h">{t('reorder.title')}</h2>
      <p className="small">{t('reorder.hint')}</p>
      <ol ref={listRef} className="reorder-list">
        {draft.map((ex, i) => {
          const name = t(`exercise.${ex.exerciseId}` as StringKey);
          const main = ex.slot === 'main';
          return (
            <li
              key={`${ex.slot}-${i}`}
              ref={(el) => {
                rows.current[i] = el;
              }}
              className={`reorder-row${drag?.index === i ? ' is-lifted' : ' is-floating'}`}
              onPointerDown={(e) => start(e, i)}
              onPointerMove={move}
              onPointerUp={end}
              onPointerCancel={end}
              aria-label={main ? t('reorder.fixed', { name }) : name}
            >
              <span className="pm-pill ex-slot">{t(SLOT_KEY[ex.slot] ?? 'session.slot.extra')}</span>
              <span className="reorder-name">{name}</span>
              <span className="reorder-steps">
                <button type="button" className="btn btn-sm btn-ghost" disabled={i <= 0} aria-label={t('session.moveUpN', { name })} onClick={() => step(i, -1)}>
                  {t('session.moveUp')}
                </button>
                <button type="button" className="btn btn-sm btn-ghost" disabled={i >= draft.length - 1} aria-label={t('session.moveDownN', { name })} onClick={() => step(i, 1)}>
                  {t('session.moveDown')}
                </button>
              </span>
            </li>
          );
        })}
      </ol>
      <div className="ex-actions">
        <button type="button" className="btn btn-primary" onClick={() => onSave(draft)}>
          {t('reorder.save')}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          {t('reorder.cancel')}
        </button>
      </div>
    </section>
  );
}

export { useLongPress } from './longPress';

export default ReorderList;
