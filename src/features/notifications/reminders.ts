/**
 * Story 23 (D-046 addendum): reminders through the push Worker (meals not logged, workout still open). The
 * Worker keeps the settings and Philip's lines, which meals were logged today and the last set time;
 * no food or lift data. Every call is fire-and-forget with a 6 s timeout: offline means no reminder
 * change, and the next app open sends the settings again (`resyncReminders`).
 */
import { db } from '../../db/db';
import { todayYmd } from '../../lib/date';
import { t23r, type S23RKey } from './internal/i18n';
import { pushConfig, scheduleRestAlert, type PushConfig, type StoredSubscription } from './restPush';

/** Device setting in `meta` (not in backups, like the push subscription). */
export const REMINDERS_KEY = 'reminders';
const SUB_KEY = 'restAlertSub'; // META.restAlertSub (repo.ts), spelled here to keep repo off this chunk's imports

export const MEALS = ['breakfast', 'lunch', 'dinner'] as const;
export type ReminderMeal = (typeof MEALS)[number];

export interface ReminderSettings {
  meals: boolean;
  nag: boolean;
  times: Record<ReminderMeal, string>;
  workout: boolean;
  /** Sound and vibration on notifications (false = silent). */
  sound: boolean;
}

/** Owner's defaults (2026-12-06): breakfast 11:00, lunch 14:00, dinner 20:00, every day; all on. */
export const DEFAULT_REMINDERS: ReminderSettings = {
  meals: true,
  nag: true,
  times: { breakfast: '11:00', lunch: '14:00', dinner: '20:00' },
  workout: true,
  sound: true,
};

const getMeta = async <T>(key: string): Promise<T | null> => ((await db.meta.get(key))?.value as T | undefined) ?? null;
const setMeta = async (key: string, value: unknown): Promise<void> => void (await db.meta.put({ key, value }));

export async function readReminders(): Promise<ReminderSettings> {
  const s = await getMeta<Partial<ReminderSettings>>(REMINDERS_KEY);
  return { ...DEFAULT_REMINDERS, ...(s ?? {}), times: { ...DEFAULT_REMINDERS.times, ...(s?.times ?? {}) } };
}

async function call(path: string, method: string, body: unknown): Promise<boolean> {
  const cfg = pushConfig();
  if (!cfg) return false;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 6000);
  try {
    const res = await fetch(`${cfg.url}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

const line = (title: S23RKey, body: S23RKey) => ({ title: t23r(title), body: t23r(body) });

/** The body PUT /reminders takes (exported for tests). */
export function configBody(sub: StoredSubscription, s: ReminderSettings, tz: string) {
  return {
    subscription: sub,
    tz,
    silent: !s.sound,
    meals: {
      on: s.meals,
      nag: s.nag,
      times: s.times,
      lines: Object.fromEntries(
        MEALS.map((m) => [m, { first: line(`meal.${m}.1` as S23RKey, `meal.${m}.1b` as S23RKey), nag: line(`meal.${m}.2` as S23RKey, `meal.${m}.2b` as S23RKey) }]),
      ),
    },
    workout: { on: s.workout, line: line('workout', 'workout.b') },
  };
}

const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

/** Saves the settings and sends them (with today's logged meals) to the Worker. False = not reached. */
export async function saveReminders(s: ReminderSettings): Promise<boolean> {
  await db.meta.put({ key: REMINDERS_KEY, value: s });
  return resyncReminders();
}

/**
 * Sends the settings and every meal already logged today. Called on each app open and after a change,
 * so an offline log, a new time zone (travel) or new wording reaches the Worker.
 */
export async function resyncReminders(): Promise<boolean> {
  const sub = await getMeta<StoredSubscription>(SUB_KEY);
  if (!sub || !pushConfig()) return false;
  const ok = await call('/reminders', 'PUT', configBody(sub, await readReminders(), tz()));
  if (!ok) return false;
  const today = todayYmd();
  const logged = new Set((await db.foodEntries.where('date').equals(today).toArray()).map((e) => e.meal));
  for (const m of MEALS) if (logged.has(m)) await mealLogged(today, m);
  return true;
}

/** Story 27 (OBS-7E4681): the last check of this phone's push subscription (Settings shows it). */
export const PUSH_HEALTH_KEY = 'pushHealth';

/**
 * Story 27 (OBS-7E4681): each app open checks the phone's live push subscription against the stored one
 * and renews it when iOS dropped or replaced it, then sends the settings again. Before, a dead
 * subscription was re-sent forever while Settings still said "on".
 */
export async function healAndResync(): Promise<boolean> {
  const stored = await getMeta<StoredSubscription>(SUB_KEY);
  const cfg = pushConfig();
  if (stored && cfg) {
    const { checkPush, browserPush } = await import('./pushHealth');
    const r = await checkPush(cfg, stored, browserPush);
    await db.meta.put({ key: PUSH_HEALTH_KEY, value: { health: r.health, at: Date.now() } });
    if (r.health === 'renewed' && r.sub) {
      await stopReminders(stored);
      await db.meta.put({ key: SUB_KEY, value: r.sub });
    }
  }
  return resyncReminders();
}

/** Meals logged while offline, waiting to be told to the Worker (Story 39, F-B10). */
const PENDING_MEALS_KEY = 'reminderMealsPending';

/**
 * A meal was logged (any entry for that meal on that date). Snacks don't count.
 *
 * Story 39 (F-B10): logging a meal with no connection left the Worker believing he had not eaten, so
 * the reminder -- and the teasing follow-up an hour later -- arrived for a meal already in the log.
 * A meal the Worker could not be told about is kept and sent on the next chance.
 */
export async function mealLogged(date: string, meal: string): Promise<void> {
  if (!(MEALS as readonly string[]).includes(meal)) return;
  const sub = await getMeta<StoredSubscription>(SUB_KEY);
  if (!sub) return;
  const ok = await call('/reminders/meal', 'POST', { endpoint: sub.endpoint, date, meal });
  if (!ok) await rememberPendingMeal(date, meal);
  else void flushPendingMeals();
}

async function rememberPendingMeal(date: string, meal: string): Promise<void> {
  const pending = (await getMeta<{ date: string; meal: string }[]>(PENDING_MEALS_KEY)) ?? [];
  if (pending.some((p) => p.date === date && p.meal === meal)) return;
  // Only today's and yesterday's are worth telling: an older one no longer has a reminder waiting.
  await setMeta(PENDING_MEALS_KEY, [...pending, { date, meal }].slice(-12));
}

/**
 * Story 39 (F-B10): tells the Worker about the meals logged while there was no connection. Safe to
 * call whenever: it does nothing when the list is empty, and keeps whatever still will not send.
 */
export async function flushPendingMeals(): Promise<number> {
  const pending = (await getMeta<{ date: string; meal: string }[]>(PENDING_MEALS_KEY)) ?? [];
  if (pending.length === 0) return 0;
  const sub = await getMeta<StoredSubscription>(SUB_KEY);
  if (!sub) return 0;
  const left: { date: string; meal: string }[] = [];
  let sent = 0;
  for (const p of pending) {
    const ok = await call('/reminders/meal', 'POST', { endpoint: sub.endpoint, date: p.date, meal: p.meal });
    if (ok) sent++;
    else left.push(p);
  }
  await setMeta(PENDING_MEALS_KEY, left);
  return sent;
}

/** The last ticked set (null = workout finished or discarded). */
export async function workoutPing(lastSetAt: number | null): Promise<void> {
  const sub = await getMeta<StoredSubscription>(SUB_KEY);
  if (sub) await call('/reminders/workout', 'PUT', { endpoint: sub.endpoint, lastSetAt });
}

/** Rest alerts turned off (or the subscription dropped): forget the reminders too. */
export async function stopReminders(sub: StoredSubscription): Promise<void> {
  await call('/reminders', 'DELETE', { endpoint: sub.endpoint });
}

/** In-app haptic at the end of a rest, when the device supports it and sound is on. */
export function buzz(): void {
  try {
    navigator.vibrate?.([80, 60, 80]);
  } catch {
    /* not supported */
  }
}

/**
 * Story 23: the rest alert comes 10 s before the end ("10 seconds. Up next: …"). A rest too short for
 * that gets the old alert at the end. Silent when Sound and vibration is off.
 */
export async function scheduleRest(cfg: PushConfig, sub: StoredSubscription, ends: number, next: { name: string; n: number } | null, endTitle: string, endBody: string): Promise<boolean> {
  const silent = !(await readReminders()).sound;
  const soon = ends - 10_000;
  if (soon - Date.now() >= 5_000) return scheduleRestAlert(cfg, sub, soon, t23r('rest.soon'), next ? t23r('rest.soonBody', { name: next.name, n: next.n }) : '', silent);
  return scheduleRestAlert(cfg, sub, ends, endTitle, endBody, silent);
}

/**
 * Story 39 (S-B5): tell the Worker to forget this device's reminders, before the subscription that
 * names it is deleted. Delete all data used to clear `restAlertSub` and leave the Durable Object
 * holding its schedule, so meal and workout reminders kept arriving with nothing left in Settings to
 * switch them off. Never throws and never blocks the delete: `call` already swallows an offline fetch.
 */
export async function stopRemindersForThisDevice(): Promise<void> {
  try {
    const sub = await getMeta<StoredSubscription>(SUB_KEY);
    if (sub) await stopReminders(sub);
  } catch {
    /* the delete must finish either way */
  }
}
