import { useMemo } from 'react';
import { DateNav } from '../components/DateNav';
import { ActionButton, ActionFileButton } from '../components/ActionButton';
import { primeKeyboard } from '../lib/keyboard';
import { AmbientScene } from '../components/AmbientScene';
import { DeckActions } from '../components/ControlDeck';
import { TodayCard } from '../components/TodayCard';
import { MEALS } from '../db/types';
import { useEntriesForDate, useGymContext, useProfile, useSavedMeals, useTargetPlans } from '../hooks/useData';
import { useDaySlide } from '../hooks/useDaySlide';
import { useSwipe } from '../hooks/useSwipe';
import { t } from '../i18n';
import { addDays, todayYmd } from '../lib/date';
import { defaultMealFor, everydayToOffer } from '../lib/meals';
import { fmtKcal } from '../lib/format';
import { Icon } from '../components/Icon';
import { fromSavedMeal } from './photo/reviewModel';
import { groupByMeal, planForDate, sumMacros, targetForDate } from '../lib/nutrition';
import { adherenceScore } from '../lib/adherence';
import { phaseFor } from '../lib/remaining';
import { useUI } from '../ui';
import { MealCard } from './MealsView';

const USUAL_SHOWN = 2;

/**
 * Today (Story 3) — the first screen. Answers "what's left?", then puts logging one tap away,
 * then a compact list of what's logged. Past days: ‹ › or the date picker; tap a food to fix it.
 */
export function TodayView() {
  const { date, setDate, navigate, openSheet } = useUI();
  const entries = useEntriesForDate(date);
  const plans = useTargetPlans();
  const profile = useProfile();

  const totals = useMemo(() => sumMacros(entries ?? []), [entries]);
  const gym = useGymContext();
  const target = useMemo(() => (plans ? targetForDate(plans, date, gym) : null), [plans, date, gym]);
  const phase = useMemo(() => phaseFor(plans ? planForDate(plans, date) : null, profile), [plans, date, profile]);
  const byMeal = useMemo(() => groupByMeal(entries ?? []), [entries]);
  const score = useMemo(
    () => (profile?.adherenceEnabled && target && entries && entries.length ? adherenceScore(totals, target) : null),
    [profile?.adherenceEnabled, target, totals, entries],
  );
  const isToday = date === todayYmd();
  // OBS-A0308B: everyday saved meals ("my usual breakfast") for meals still empty on this day.
  const savedMeals = useSavedMeals();
  /** Story 40 (0.40.3): at most two, so Home and Meal log stay inside 393x793 with nothing to scroll. */
  const usual = useMemo(
    () => (entries && savedMeals ? everydayToOffer(savedMeals, new Set(MEALS.filter((m) => byMeal[m].length > 0))).slice(0, USUAL_SHOWN) : []),
    [entries, savedMeals, byMeal],
  );
  const meal = defaultMealFor();

  const slide = useDaySlide<HTMLDivElement>(date);
  const swipe = useSwipe(
    () => setDate(addDays(date, 1)),
    () => setDate(addDays(date, -1)),
  );

  // Story 31 (D-054): several photos of one meal (at most PHOTO_MAX; the sheet trims and says so).
  const onPhotos = (files: File[]) => {
    if (files.length) openSheet({ kind: 'photo', date, meal, files });
  };

  return (
    <div className="view view-fit view-today" {...swipe}>
      <DateNav />
      <div className="stack day-slide" ref={slide}>
        {plans && (
          <TodayCard
            consumed={totals}
            target={target}
            phase={phase}
            adherence={score && score.status === 'scored' ? t('today.adherence', { score: `${score.score}/100` }) : null}
            onSetTargets={() => navigate('targets')}
            onAsk={target && isToday ? () => openSheet({ kind: 'suggest', date }) : undefined}
          />
        )}
        <DeckActions label={t('deck.log')} className="log-actions">
          {/* One photo button (owner feedback, Nov 3): without `capture`, iOS offers Take Photo or Photo Library. */}
          <ActionFileButton variant="primary" size="lg" icon="camera" className="log-photo" accept="image/*" multiple onFile={() => {}} onFiles={onPhotos} data-tour="photo">
            {t('add.library')}
          </ActionFileButton>
          <ActionButton
            variant="quiet"
            size="lg"
            icon="pencil"
            className="log-type"
            data-tour="type"
            onClick={() => {
              // Story 27: its own page, keyboard up (the focus has to start inside this tap on iPhone).
              primeKeyboard();
              navigate('mealsType');
            }}
          >
            {t('today.enterYourself')}
          </ActionButton>
        </DeckActions>
        {!isToday && <p className="subtle log-date-note">{t('today.loggingPast')}</p>}

        {usual.length > 0 && (
          <section className="stack-sm usual-meals" aria-labelledby="usual-meals-h">
            <h3 id="usual-meals-h" className="section-title">
              {t('meals.usualTitle')}
            </h3>
            <ul className="card card-flush list">
              {usual.map((m) => (
                <li key={m.id} className="list-item">
                  <button
                    type="button"
                    className="list-button"
                    aria-label={t('meals.usualLog', { meal: t(`meal.${m.everyday ?? 'snack'}`).toLocaleLowerCase(), name: m.name })}
                    onClick={() =>
                      openSheet({
                        kind: 'review',
                        date,
                        meal: m.everyday ?? meal,
                        items: fromSavedMeal(m.items),
                        provider: 'gemini',
                        model: '',
                        notes: [],
                        analyzedAt: Date.now(),
                        savedMealId: m.id,
                        title: m.name,
                      })
                    }
                  >
                    <span className="list-text">
                      <span className="list-title">
                        {t(`meal.${m.everyday ?? 'snack'}`)}: {m.name}
                      </span>
                      <span className="list-meta">{m.items.map((i) => i.name).join(', ')}</span>
                    </span>
                    <span className="list-value pm-display num">{fmtKcal(sumMacros(m.items).calories)}</span>
                    <Icon name="plus" />
                  </button>
                </li>
              ))}
            </ul>
            <p className="subtle">{t('meals.usualHint')}</p>
          </section>
        )}

        <section className="stack-sm" aria-label={t('today.logged')}>
          {entries && entries.length === 0 && (
            <div className="today-empty-world">
              <AmbientScene variant="empty" />
              <p className="subtle today-empty">{t('today.nothingLogged')}</p>
            </div>
          )}
          {MEALS.filter((m) => byMeal[m].length > 0).map((m) => (
            <MealCard key={`${date}-${m}`} meal={m} entries={byMeal[m]} collapse={false} />
          ))}
        </section>

      </div>
    </div>
  );
}
