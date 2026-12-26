/**
 * Story 27: "Enter yourself" is its own page (#/meals/type). The text box is at the top with the keyboard
 * up, suggestions from his own history appear while he types, and saved meals and by-hand entry sit below.
 * Before, the box opened inline under the buttons, usually below the screen, so he typed blind.
 */
import { useEffect, useMemo, useState } from 'react';
import { db } from '../db/db';
import { useProfile, useSavedMeals } from '../hooks/useData';
import { t } from '../i18n';
import { t27 } from '../i18n/s27';
import { todayYmd } from '../lib/date';
import { fmtDate } from '../lib/format';
import { applySuggestion, buildFoodIndex, suggestFoods, type SuggestSource } from '../lib/foodSuggest';
import { defaultMealFor } from '../lib/meals';
import { useUI } from '../ui';
import { AddPanel } from './AddSheet';
import { SuggestBox } from './SuggestBox';

export default function TypeFoodView() {
  const { date, navigate } = useUI();
  const meal = defaultMealFor();
  const saved = useSavedMeals();
  // Story 39 (F-B16): with a key the tap estimates the macros, without one it opens the review to fill in.
  const profile = useProfile();
  const [history, setHistory] = useState<SuggestSource[] | null>(null);
  useEffect(() => {
    let live = true;
    // The newest few thousand logs are plenty for suggestions and stay fast on the phone.
    void db.foodEntries
      .orderBy('createdAt')
      .reverse()
      .limit(3000)
      .toArray()
      .then((rows) => {
        if (live) setHistory(rows.map((r) => ({ name: r.name, grams: r.grams, createdAt: r.createdAt })));
      });
    return () => {
      live = false;
    };
  }, []);
  const index = useMemo(() => buildFoodIndex(history ?? [], saved ?? []), [history, saved]);
  const suggest = (text: string) => suggestFoods(index, text);
  return (
    <div className="view view-type-food">
      <header className="type-food-head">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('meals')} aria-label={t27('type.back')}>
          {t27('type.backShort')}
        </button>
        <h2 className="pm-display">{t('today.enterYourself')}</h2>
        <p className="small muted">{t27('type.for', { meal: t(`meal.${meal}`), date: date === todayYmd() ? t27('type.today') : fmtDate(date, 'weekday') })}</p>
      </header>
      <section className="card add-inline" aria-label={t('add.title')}>
        <AddPanel
          date={date}
          meal={meal}
          onReview={() => navigate('meals')}
          renderBox={(onSend, busy, onPickSaved) => (
            <SuggestBox
              onSend={onSend}
              busy={busy}
              autoFocus
              rows={4}
              suggest={suggest}
              apply={applySuggestion}
              onPickSaved={onPickSaved}
              sendLabel={t27(profile?.geminiKey ? 'type.sendKey' : 'type.sendNoKey')}
            />
          )}
        />
      </section>
    </div>
  );
}
