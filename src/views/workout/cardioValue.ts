import type { CardioLog } from '../../db/types';
import { t } from '../../i18n';
import '../../i18n/lazyEn';

/** "15 min at 12%" / "Skipped" / "Not logged" for summaries and the calendar log. */
export function cardioValue(c: CardioLog): string {
  if (c.skipped) return t('cardio.skipped');
  if (!c.done || c.minutes === null) return t('cardio.notLogged');
  const base = c.inclinePct !== null ? t('cardio.loggedIncline', { n: c.minutes, incline: c.inclinePct }) : t('cardio.logged', { n: c.minutes });
  return c.speedMph !== undefined ? `${base} · ${t('cardio.mphShort', { mph: c.speedMph })}` : base;
}
