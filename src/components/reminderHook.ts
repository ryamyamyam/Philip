/**
 * Story 23 (D-046 addendum): tells the push Worker when breakfast, lunch or dinner is logged today, so its
 * reminder doesn't fire. A Dexie hook on food entries, registered once from the always-mounted
 * PlaybookWatcher (lazy), so nothing is added to the first screen (D-030). The reminder service itself
 * loads on demand.
 */
import { db } from '../db/db';
import { todayYmd } from '../lib/date';

let on = false;

export function watchMeals(): void {
  if (on) return;
  on = true;
  db.foodEntries.hook('creating', (_key, entry) => {
    if (entry.date !== todayYmd() || entry.meal === 'snack') return;
    // After the write's transaction; a network call never runs inside it.
    setTimeout(() => void import('../services/reminders').then((m) => m.mealLogged(entry.date, entry.meal)), 0);
  });
  // Each app open: the push subscription is checked and renewed if iOS dropped it (Story 27), then the
  // settings (time zone, wording) and meals already logged today (offline logs) go to the Worker.
  setTimeout(() => void import('../services/reminders').then((m) => m.healAndResync()), 3000);
}
