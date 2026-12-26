import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CategoryChip } from '../components/CategoryChip';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { FoodTextBox } from '../components/FoodTextBox';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';
import { deleteSavedMeal, restoreSavedMeal } from '../db/repo';
import type { Meal, SavedMeal, SavedMealItem, YMD } from '../db/types';
import { useSavedMeals } from '../hooks/useData';
import { t } from '../i18n';
import { dominantMacro, MACRO_CATEGORY } from '../lib/category';
import { fmtKcal } from '../lib/format';
import { sumMacros } from '../lib/nutrition';
import { useUI, type SheetState } from '../ui';
import { fromSavedMeal, manualItem } from './photo/reviewModel';
import { useTextFood } from './photo/useTextFood';

type ReviewState = Extract<SheetState, { kind: 'review' }>;

/**
 * Typed food, saved meals and by-hand entry (owner feedback, Nov 2026). Shown inline on Today
 * behind "Enter yourself", and inside the Add food sheet (Meals). Every path ends in the review
 * sheet, where the meal is chosen and the save is confirmed.
 */
export function AddPanel({
  date,
  meal,
  autoFocus = false,
  renderBox,
  onReview,
}: {
  date: YMD;
  meal: Meal;
  autoFocus?: boolean;
  /** Story 27: suggestions from his history while he types (the "Enter yourself" page). */
  /** Story 27: the page's own text box (with suggestions) in place of the plain one. */
  renderBox?: (onSend: (text: string) => Promise<void>, busy: boolean, onPickSaved: (id: string) => void) => ReactNode;
  /** Story 27: called right before the review sheet opens (the page goes back to the Meal log). */
  onReview?: () => void;
}) {
  const { openSheet } = useUI();
  const toast = useToast();
  const meals = useSavedMeals();
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<SavedMeal | null>(null);
  const textFood = useTextFood();
  // Story 39 (F-B3): set once this screen is gone, so a late answer does not pull him back to it.
  const leftRef = useRef(false);
  useEffect(() => () => {
    leftRef.current = true;
  }, []);

  const review = (extra: Partial<ReviewState> & Pick<ReviewState, 'items'>) => {
    onReview?.();
    openSheet({ kind: 'review', date, meal, provider: 'gemini', model: '', notes: [], analyzedAt: Date.now(), ...extra });
  };
  const pickSaved = (id: string) => {
    const m = meals?.find((x) => x.id === id);
    if (m) review({ items: fromSavedMeal(m.items), savedMealId: m.id, title: m.name });
  };

  /**
   * Typed text → review list. AI optional: falls back to a local parse, never blocks saving.
   *
   * Story 39 (F-B3): a slow answer used to open the review wherever he had got to in the meantime, and
   * `onReview` sent him back to the Meal log on the way -- so putting the phone down mid-estimate meant
   * being yanked out of whatever he opened next. If he has left the page the answer waits behind a
   * button instead.
   */
  const onText = async (text: string) => {
    const from = typeof window === 'undefined' ? '' : window.location.hash;
    setBusy(true);
    try {
      const r = await textFood(text);
      const show = () =>
        review({ items: r.items, model: r.model, notes: r.notes, notice: r.notice, totalsMismatch: r.totalsMismatch, dropped: r.dropped });
      const left = leftRef.current || (typeof window !== 'undefined' && window.location.hash !== from);
      if (left) {
        toast(t('add.textReady'), { label: t('add.textReadyShow'), run: show });
        return;
      }
      show();
    } finally {
      setBusy(false);
    }
  };

  const remove = async (m: SavedMeal) => {
    setDeleting(null);
    const removed = await deleteSavedMeal(m.id);
    if (removed) toast(t('meals.deleted', { name: removed.name }), { label: t('common.undo'), run: () => void restoreSavedMeal(removed) });
  };

  return (
    <div className="stack">
      {renderBox ? renderBox(onText, busy, pickSaved) : <FoodTextBox onSend={onText} busy={busy} autoFocus={autoFocus} />}

      {meals && meals.length > 0 && (
        <section className="stack-sm" aria-labelledby="saved-meals-h">
          <h3 id="saved-meals-h" className="section-title">
            {t('meals.saved')}
          </h3>
          <ul className="card card-flush list saved-meals">
            {meals.map((m) => (
              <li key={m.id} className="list-item">
                <button
                  type="button"
                  className="list-button"
                  aria-label={t('meals.use', { name: m.name })}
                  onClick={() => review({ items: fromSavedMeal(m.items), savedMealId: m.id, title: m.name })}
                >
                  <span className="list-text">
                    <span className="list-title">{m.name}</span>
                    <span className="list-meta">{m.items.map((i) => i.name).join(', ')}</span>
                    {m.everyday && <span className="list-meta everyday-tag">{t('meals.everydayTag', { meal: t(`meal.${m.everyday}`).toLocaleLowerCase() })}</span>}
                    <SavedMealChip items={m.items} />
                  </span>
                  <span className="saved-meal-counter">
                    <span className="list-value pm-display num">{fmtKcal(sumMacros(m.items).calories)}</span>
                    {m.useCount > 0 && (
                      <span className="saved-meal-uses pm-display num">
                        <span aria-hidden="true">{t('meals.timesLogged', { count: m.useCount })}</span>
                        <span className="visually-hidden">{t('meals.timesLoggedLabel', { count: m.useCount })}</span>
                      </span>
                    )}
                  </span>
                </button>
                <button type="button" className="icon-btn" aria-label={t('meals.delete', { name: m.name })} onClick={() => setDeleting(m)}>
                  <Icon name="trash" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <button type="button" className="btn btn-ghost btn-block" onClick={() => review({ items: [manualItem()] })}>
        <Icon name="pencil" /> {t('add.manual')}
      </button>
      {deleting && (
        <ConfirmDialog
          title={t('meals.deleteConfirm', { name: deleting.name })}
          body={<p>{t('meals.deleteBody')}</p>}
          confirmLabel={t('common.delete')}
          destructive
          onConfirm={() => void remove(deleting)}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

/** Add food sheet (still used by Meals): one photo button (camera or library on iOS) + the same panel as Today. */
export function AddSheet({ date, meal }: { date: YMD; meal: Meal }) {
  const { closeSheet, openSheet } = useUI();
  // Story 31 (D-054): several photos of one meal (at most PHOTO_MAX; the sheet trims and says so).
  const onPhotos = (files: File[]) => {
    if (files.length) openSheet({ kind: 'photo', date, meal, files });
  };
  return (
    <Sheet title={t('add.title')} onClose={closeSheet}>
      <div className="stack">
        <div className="add-actions">
          <label className="add-action">
            <Icon name="camera" />
            <span className="add-action-title">{t('add.library')}</span>
            <input type="file" accept="image/*" multiple className="visually-hidden" onChange={(e) => { onPhotos([...(e.target.files ?? [])]); e.target.value = ''; }} />
          </label>
        </div>
        <AddPanel date={date} meal={meal} />
      </div>
    </Sheet>
  );
}

const MACRO_CHIP = {
  protein: { label: 'macro.protein', emoji: '🥩' },
  fat: { label: 'macro.fat', emoji: '🥑' },
  carbs: { label: 'macro.carbs', emoji: '🍚' },
} as const;

/** Category chip for a saved meal: its dominant macro by calories (D-022, presentation only). */
function SavedMealChip({ items }: { items: SavedMealItem[] }) {
  const macro = dominantMacro(items);
  if (!macro) return null;
  return <CategoryChip className="saved-meal-chip" category={MACRO_CATEGORY[macro]} icon={MACRO_CHIP[macro].emoji} label={t(MACRO_CHIP[macro].label)} />;
}
