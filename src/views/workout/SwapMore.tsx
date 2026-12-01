import { useState } from 'react';
import { addCustomExercise } from '../../db/repo';
import { t, type StringKey } from '../../i18n';
import { t19 } from '../../i18n/s19';
import { CUSTOM_KINDS, cleanCustomName, isCustomId, type CustomKind } from '../../lib/training/custom';
import { FREE, moreFor, rowKey, type ExerciseId, type Slot } from '../../lib/training/exercises';
import type { Block, Day } from '../../lib/training/program';
import { Icon } from '../../components/Icon';

const exName = (id: string) => t(`exercise.${id}` as StringKey);

/**
 * Story 19 (OBS-51786D): under Philip's pick and the two approved swaps, "More options" (same muscles,
 * other kit, always one that needs no machine) and, last, "Add my own exercise". Shared by the
 * pre-workout preview, the mid-workout swap and Settings › Exercise menu.
 */
export function SwapMore({
  day,
  slot,
  block,
  current,
  onPick,
  extra,
  radio,
  at,
}: {
  /** Story 20: the session's program week (the focus starts at a week). */
  at?: { cycle: number; week: 1 | 2 | 3 | 4 };
  day: Day;
  slot: Slot;
  block: Block;
  current: string;
  onPick: (id: ExerciseId) => void;
  /** Text after the name (e.g. the weight Philip would order). */
  extra?: (id: string) => string;
  /** Radio semantics (menus) instead of plain buttons (live swap). */
  radio?: boolean;
}) {
  const more = moreFor(day, slot, block, at);
  const [open, setOpen] = useState(more.includes(current));
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<CustomKind>('machine');
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!cleanCustomName(name)) {
      setError(t19('own.bad'));
      return;
    }
    const id = await addCustomExercise({ name, kind, row: rowKey(day, slot) }).catch(() => null);
    if (!id) {
      setError(t19('own.failed'));
      return;
    }
    setAdding(false);
    setName('');
    setError(null);
    onPick(id as ExerciseId);
  };

  return (
    <div className="ex-swap">
      <button type="button" className="btn btn-sm btn-ghost" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {open ? t19('more.close') : t19('more.open', { n: more.length })}
      </button>
      {open && (
        <>
          <p className="small muted">{t19('more.hint')}</p>
          {more.map((id) => (
            <button
              key={id}
              type="button"
              role={radio ? 'radio' : undefined}
              aria-checked={radio ? current === id : undefined}
              aria-pressed={radio ? undefined : current === id}
              className="btn btn-sm btn-secondary menu-option"
              onClick={() => onPick(id as ExerciseId)}
            >
              {radio && current === id && <Icon name="check" />} {exName(id)}
              {isCustomId(id) ? ` · ${t19('more.mine')}` : FREE.has(id as ExerciseId) ? ` · ${t19('more.free')}` : ''}
              {extra?.(id) ?? ''}
            </button>
          ))}
          {!adding ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setAdding(true)}>
              {t19('own.add')}
            </button>
          ) : (
            <div className="ex-swap" role="group" aria-label={t19('own.title')}>
              <label className="field">
                <span className="field-label">{t19('own.name')}</span>
                <input className="input" value={name} maxLength={40} placeholder={t19('own.namePh')} onChange={(e) => setName(e.target.value)} />
              </label>
              <div className="segmented segmented-sm" role="radiogroup" aria-label={t19('own.kind')}>
                {CUSTOM_KINDS.map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}>
                    {t19(`own.kind.${k}`)}
                  </button>
                ))}
              </div>
              <p className="small muted">{t19('own.note')}</p>
              {error && (
                <p className="small" role="alert">
                  {error}
                </p>
              )}
              <div className="row-wrap">
                <button type="button" className="btn btn-sm btn-primary" onClick={() => void save()}>
                  {t19('own.save')}
                </button>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => setAdding(false)}>
                  {t19('own.cancel')}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
