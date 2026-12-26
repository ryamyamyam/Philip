import { useId, useMemo, useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Icon } from '../../components/Icon';
import { MealPicker } from '../../components/MealPicker';
import { NumberField } from '../../components/NumberField';
import { Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toast';
import { addFoodEntriesAndMeal, deleteFoodEntries, markSavedMealUsed, savedMealNamed, setSavedMealEveryday } from '../../db/repo';
import { useSavedMeals } from '../../hooks/useData';
import type { Meal, YMD } from '../../db/types';
import { t } from '../../i18n';
import { todayYmd } from '../../lib/date';
import { fmtDate, fmtG, fmtKcal } from '../../lib/format';
import { LIMITS, type FieldError } from '../../lib/numbers';
import { useUI } from '../../ui';
import { FoodTextBox } from '../../components/FoodTextBox';
import { useTextFood } from './useTextFood';
import {
  editItem,
  isUntouchedBlank,
  manualItem,
  reviewTotals,
  toEntries,
  toMealItems,
  validateItems,
  type ItemErrors,
  type ReviewItem,
} from './reviewModel';

interface Props {
  date: YMD;
  meal: Meal;
  items: ReviewItem[];
  provider: 'gemini' | 'claude-handoff';
  model: string;
  notes: string[];
  analyzedAt: number;
  notice?: string | null;
  /** Story 39 (F-A6): shown as a warning. It was worked out and never surfaced. */
  totalsMismatch?: boolean;
  /** Story 39 (F-B12): foods left out because one text named more than we take. */
  dropped?: number;
  savedMealId?: string | null;
  title?: string | null;
}

const MACRO_ERRORS = ['calories', 'proteinG', 'fatG', 'carbsG'] as const;

/**
 * Mandatory review step: nothing (AI estimate, typed text, saved meal or manual) is saved until the
 * user confirms here. Story 3: compact rows — name + grams, with nutrition that rescales as grams change.
 */
export default function ReviewSheet(props: Props) {
  const { closeSheet } = useUI();
  const toast = useToast();
  const [items, setItems] = useState<ReviewItem[]>(() => (props.items.length ? props.items : [manualItem()]));
  const [meal, setMeal] = useState<Meal>(props.meal);
  const [errors, setErrors] = useState<Record<string, ItemErrors>>({});
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [saving, setSaving] = useState(false);
  const totals = useMemo(() => reviewTotals(items), [items]);
  const [notes, setNotes] = useState<string[]>(props.notes);
  const [notice, setNotice] = useState<string | null>(props.notice ?? null);
  const [busy, setBusy] = useState(false);
  const [mismatch, setMismatch] = useState(props.totalsMismatch === true);
  const [dropped, setDropped] = useState(props.dropped ?? 0);
  // Story 39 (F-B4): the saved meal this name would overwrite, once he has been asked about it.
  const [confirmOverwrite, setConfirmOverwrite] = useState<string | null>(null);
  const overwriteOkRef = useRef<string | null>(null);
  const [asMeal, setAsMeal] = useState(false);
  const [mealName, setMealName] = useState('');
  const [mealNameError, setMealNameError] = useState(false);
  const mealNameId = useId();
  const textFood = useTextFood();
  const pastDay = props.date !== todayYmd();
  // OBS-A0308B: "every day" for this meal. Untouched = whatever the saved meal already has.
  const savedMeals = useSavedMeals();
  const source = props.savedMealId ? savedMeals?.find((m) => m.id === props.savedMealId) : undefined;
  const [everydayTouched, setEverydayTouched] = useState<boolean | null>(null);
  const everyday = everydayTouched ?? (source?.everyday != null && source.everyday === meal);

  // Same text box as the log sheet: sending appends to this list.
  const onText = async (text: string) => {
    setBusy(true);
    try {
      const r = await textFood(text);
      setItems((list) => [...list.filter((it) => !isUntouchedBlank(it)), ...r.items]);
      setNotes((n) => [...n, ...r.notes]);
      setNotice(r.notice);
      if (r.totalsMismatch) setMismatch(true);
      if (r.dropped > 0) setDropped((d) => d + r.dropped);
    } finally {
      setBusy(false);
    }
  };

  const update = (key: string, field: Parameters<typeof editItem>[1], value: string) => {
    setItems((list) => list.map((it) => (it.key === key ? editItem(it, field, value) : it)));
    setErrors((e) => (e[key] ? { ...e, [key]: { ...e[key], [field]: undefined } } : e));
  };

  const save = async () => {
    const v = validateItems(items);
    setErrors(v.errors);
    const nameMissing = asMeal && !mealName.trim();
    setMealNameError(nameMissing);
    if (!v.ok || nameMissing) return;
    /**
     * Story 39 (F-B4): saving under a name already in use replaced that meal without a word. He is
     * asked once, and the answer holds for that name only.
     */
    if (asMeal && overwriteOkRef.current !== mealName.trim()) {
      const clash = await savedMealNamed(mealName);
      if (clash && clash.id !== props.savedMealId) {
        setConfirmOverwrite(clash.name);
        return;
      }
    }
    setSaving(true);
    try {
      // Story 39 (F-B5): both writes in one transaction, so a failure leaves nothing to log twice.
      const { ids, mealId } = await addFoodEntriesAndMeal(
        toEntries(items, { date: props.date, meal, provider: props.provider, model: props.model, analyzedAt: props.analyzedAt }),
        asMeal ? { name: mealName, items: toMealItems(items) } : null,
      );
      if (props.savedMealId) {
        await markSavedMealUsed(props.savedMealId);
        if (everydayTouched === true || (everydayTouched === null && everyday)) await setSavedMealEveryday(props.savedMealId, meal);
        else if (everydayTouched === false) await setSavedMealEveryday(props.savedMealId, null);
      }
      if (mealId && everydayTouched === true) await setSavedMealEveryday(mealId, meal);
      closeSheet();
      toast(t('review.saved', { kcal: fmtKcal(totals.calories), meal: t(`meal.${meal}`) }), {
        label: t('common.undo'),
        run: () => void deleteFoodEntries(ids),
      });
    } catch {
      setSaving(false);
      toast(t('error.generic'));
    }
  };

  const remove = (key: string) => setItems((l) => l.filter((x) => x.key !== key));

  /** Story 39 (F-A3): he chose which food this line meant, so its numbers come in as that food's. */
  const pickOption = (key: string, o: NonNullable<ReviewItem['options']>[number]) =>
    setItems((l) =>
      l.map((it) =>
        it.key === key
          ? {
              ...it,
              name: o.name,
              grams: o.grams == null ? it.grams : String(o.grams),
              calories: String(o.macros.calories),
              proteinG: String(o.macros.proteinG),
              fatG: String(o.macros.fatG),
              carbsG: String(o.macros.carbsG),
              scaleBase: o.grams && o.grams > 0 ? { grams: o.grams, ...o.macros } : null,
              fromHistory: o.name,
              options: [],
            }
          : it,
      ),
    );

  return (
    <Sheet
      title={props.title || t('review.title')}
      onClose={closeSheet}
      full
      canClose={() => {
        setConfirmDiscard(true);
        return false;
      }}
      footer={
        <>
          <div className="review-total num" aria-live="polite">
            <span>{t('photo.total')}</span>
            <strong>
              {fmtKcal(totals.calories)} {t('common.kcal')}
            </strong>
            <span className="subtle">
              P {fmtG(totals.proteinG)} · F {fmtG(totals.fatG)} · C {fmtG(totals.carbsG)}
            </span>
          </div>
          {/* Story 39 (F-A5): a food still being estimated is lost if Save lands first. */}
          <button type="button" className="btn btn-primary btn-block" onClick={save} disabled={saving || busy || items.length === 0}>
            {t('review.saveTo', { meal: t(`meal.${meal}`) })}
          </button>
        </>
      }
    >
      <div className="stack-sm">
        {items.some((it) => it.original) && (
          <div className="banner banner-warning review-warning" role="note">
            <Icon name="warning" />
            <strong>{t('photo.warning')}</strong>
          </div>
        )}
        <MealPicker value={meal} onChange={setMeal} />
        {pastDay && <p className="subtle">{t('review.forDate', { date: fmtDate(props.date, 'weekday') })}</p>}
        {notice && (
          <p className="banner banner-brand" role="status">
            {notice}
          </p>
        )}
        {/* Story 39 (F-A6): worked out since the first AI story and never once shown. */}
        {mismatch && (
          <p className="banner banner-warning" role="alert">
            {t('review.totalsMismatch')}
          </p>
        )}
        {/* Story 39 (F-B12). */}
        {dropped > 0 && (
          <p className="banner banner-warning" role="alert">
            {t('review.dropped', { n: dropped })}
          </p>
        )}
        {props.items.length === 0 && <p className="banner">{t('photo.noItems')}</p>}
        <p className="list-meta review-list-note">{t('review.weightLeads')}</p>
        <ul className="card card-flush review-list" aria-label={t('photo.items')}>
          {items.map((it, idx) => (
            <ItemRow
              key={it.key}
              index={idx}
              item={it}
              errors={errors[it.key] ?? {}}
              onChange={(f, v) => update(it.key, f, v)}
              onRemove={items.length > 1 ? () => remove(it.key) : undefined}
              onPick={(o) => pickOption(it.key, o)}
            />
          ))}
        </ul>
        <button type="button" className="btn btn-secondary btn-block" onClick={() => setItems((l) => [...l, manualItem()])}>
          <Icon name="plus" /> {t('photo.addItem')}
        </button>
        <FoodTextBox onSend={onText} busy={busy} />
        {notes.length > 0 && (
          <details className="card review-notes">
            <summary>{t('photo.notes')}</summary>
            <ul>
              {notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          </details>
        )}
        <div className="card stack-sm review-save-meal">
          <label className="checkbox-row">
            <input type="checkbox" checked={asMeal} onChange={(e) => setAsMeal(e.target.checked)} />
            <span>{t('meals.saveAs')}</span>
          </label>
          {asMeal && (
            <div className="field">
              <label className="field-label" htmlFor={mealNameId}>
                {t('meals.name')}
              </label>
              <input
                id={mealNameId}
                className="input"
                value={mealName}
                maxLength={80}
                placeholder={t('meals.namePlaceholder')}
                aria-invalid={mealNameError || undefined}
                onChange={(e) => {
                  setMealName(e.target.value);
                  setMealNameError(false);
                }}
              />
              {mealNameError && <span className="field-error">{t('error.nameRequired')}</span>}
            </div>
          )}
          {/* Story 34.1: for a saved meal, wait for its record before offering the tick. It used to render
              unchecked while the live query was still reading, so a tap in that window was read against the
              wrong state and the real value overwrote it a moment later. */}
          {((props.savedMealId && savedMeals !== undefined) || (!props.savedMealId && asMeal)) && (
            <label className="checkbox-row">
              <input type="checkbox" checked={everyday} onChange={(e) => setEverydayTouched(e.target.checked)} />
              <span>{t('meals.everyday', { meal: t(`meal.${meal}`).toLocaleLowerCase() })}</span>
            </label>
          )}
        </div>
      </div>
      {/* Story 39 (F-B4). */}
      {confirmOverwrite !== null && (
        <ConfirmDialog
          title={t('review.overwriteMeal', { name: confirmOverwrite })}
          confirmLabel={t('review.overwriteConfirm')}
          onConfirm={() => {
            overwriteOkRef.current = mealName.trim();
            setConfirmOverwrite(null);
            void save();
          }}
          onCancel={() => setConfirmOverwrite(null)}
        />
      )}
      {confirmDiscard && (
        <ConfirmDialog
          title={t('photo.discardConfirm')}
          confirmLabel={t('photo.discard')}
          destructive
          onConfirm={closeSheet}
          onCancel={() => setConfirmDiscard(false)}
        />
      )}
    </Sheet>
  );
}

function ItemRow({
  item,
  index,
  errors,
  onChange,
  onRemove,
  onPick,
}: {
  item: ReviewItem;
  index: number;
  errors: ItemErrors;
  onChange: (field: Parameters<typeof editItem>[1], value: string) => void;
  onRemove?: () => void;
  onPick?: (o: NonNullable<ReviewItem['options']>[number]) => void;
}) {
  const nameId = useId();
  const err = (k: keyof ItemErrors) => (errors[k] && errors[k] !== 'nameRequired' ? (errors[k] as FieldError) : null);
  // Nutrition fields start open when there is nothing to rescale from (manual rows, items without grams).
  const [open, setOpen] = useState(() => !item.scaleBase && !item.calories);
  const macroError = MACRO_ERRORS.some((k) => errors[k]);
  const showMacros = open || macroError;
  const m = reviewTotals([item]);
  const label = item.name || `#${index + 1}`;
  return (
    <li className="review-row" aria-label={label}>
      <div className="review-row-main">
        <div className="field review-name">
          <label className="field-label" htmlFor={nameId}>
            {t('entry.name')}
          </label>
          <input
            id={nameId}
            className="input"
            value={item.name}
            maxLength={120}
            aria-invalid={errors.name ? true : undefined}
            onChange={(e) => onChange('name', e.target.value)}
          />
          {errors.name && <span className="field-error">{t('error.nameRequired')}</span>}
        </div>
        <div className="review-grams">
          <NumberField label={t('entry.grams')} value={item.grams} onChange={(v) => onChange('grams', v)} error={err('grams')} max={LIMITS.grams.max} />
        </div>
        {onRemove && (
          <button type="button" className="icon-btn review-remove" onClick={onRemove} aria-label={`${t('photo.removeItem')}: ${label}`}>
            <Icon name="trash" />
          </button>
        )}
      </div>
      {/* Story 39 (F-C1): these numbers were copied from a food he logged before, not read off a plate. */}
      {item.fromHistory && <p className="small muted review-from-history">{t('review.fromHistory', { name: item.fromHistory })}</p>}
      {/* Story 39 (F-A3): the foods this line might have meant, for him to choose from. */}
      {onPick && (item.options?.length ?? 0) > 0 && (
        <div className="review-options">
          <span className="small muted">{t('review.didYouMean')}</span>
          {item.options!.map((o) => (
            <button key={o.name} type="button" className="btn btn-sm" onClick={() => onPick(o)}>
              {o.name}
            </button>
          ))}
        </div>
      )}
      <div className="review-row-nutr">
        <span className="num review-row-macros">
          <strong>{fmtKcal(m.calories)}</strong> {t('common.kcal')} · P {fmtG(m.proteinG)} · F {fmtG(m.fatG)} · C {fmtG(m.carbsG)}
          {item.confidence && item.confidence !== 'high' && (
            <>
              {' '}
              <span className={`chip ${item.confidence === 'medium' ? '' : 'chip-warning'}`}>{t(`photo.confidence.${item.confidence}`)}</span>
            </>
          )}
        </span>
        {!macroError && (
          <button type="button" className="btn btn-ghost review-edit-nutr" aria-expanded={showMacros} onClick={() => setOpen((o) => !o)}>
            {showMacros ? t('review.hideNutrition') : t('review.editNutrition')}
          </button>
        )}
      </div>
      {showMacros && (
        <div className="grid-2 review-macros">
          <NumberField label={t('entry.calories')} value={item.calories} onChange={(v) => onChange('calories', v)} error={err('calories')} max={LIMITS.calories.max} />
          <NumberField label={t('entry.protein')} value={item.proteinG} onChange={(v) => onChange('proteinG', v)} error={err('proteinG')} max={LIMITS.macro.max} />
          <NumberField label={t('entry.fat')} value={item.fatG} onChange={(v) => onChange('fatG', v)} error={err('fatG')} max={LIMITS.macro.max} />
          <NumberField label={t('entry.carbs')} value={item.carbsG} onChange={(v) => onChange('carbsG', v)} error={err('carbsG')} max={LIMITS.macro.max} />
        </div>
      )}
      {item.description && <p className="subtle small review-desc">{item.description}</p>}
    </li>
  );
}
