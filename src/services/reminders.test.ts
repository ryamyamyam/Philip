/**
 * Story 23 (D-046 addendum): reminders, app side. The settings the app sends must pass the Worker's own check
 * (contract test against push-worker/src/reminders.js); logged meals and ticked sets reach the Worker;
 * the rest push comes 10 s early.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db/db';
import { addFoodEntry } from '../db/repo';
import { todayYmd } from '../lib/date';
import { s23reminderStrings } from '../i18n/s23reminders';
import { configBody, DEFAULT_REMINDERS, mealLogged, readReminders, REMINDERS_KEY, resyncReminders, saveReminders, scheduleRest, workoutPing } from './reminders';
import { watchMeals } from '../components/reminderHook';
// The Worker's validator (plain JS, no deps).
import { checkConfig, due } from '../../push-worker/src/reminders.js';

const sub = { endpoint: 'https://web.push.apple.com/QWER', keys: { p256dh: 'BP'.padEnd(87, 'A'), auth: 'A'.repeat(22) } };
const calls: { url: string; method: string; body: Record<string, unknown> }[] = [];

beforeEach(async () => {
  calls.length = 0;
  vi.stubEnv('VITE_PUSH_URL', 'https://push.example.workers.dev');
  vi.stubEnv('VITE_PUSH_VAPID_KEY', 'BPkey');
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push({ url, method: init.method ?? 'GET', body: JSON.parse(String(init.body)) as Record<string, unknown> });
    return new Response('{}', { status: 200 });
  });
  await db.open();
  await db.meta.clear();
  await db.foodEntries.clear();
  await db.meta.put({ key: 'restAlertSub', value: sub });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('Story 23 reminders (app)', () => {
  it('defaults are the owner’s times, every day, all on', async () => {
    expect(await readReminders()).toEqual(DEFAULT_REMINDERS);
    expect(DEFAULT_REMINDERS.times).toEqual({ breakfast: '11:00', lunch: '14:00', dinner: '20:00' });
  });

  it('what the app sends passes the Worker’s check, with Philip’s lines', () => {
    const c = checkConfig(configBody(sub, { ...DEFAULT_REMINDERS, sound: false }, 'America/Chicago'));
    expect(c.silent).toBe(true);
    expect(c.meals.lines.lunch?.nag.title).toBe(s23reminderStrings['meal.lunch.2']);
    expect(c.workout.line.body).toBe(s23reminderStrings['workout.b']);
    // 11:00 Chicago, nothing logged: the breakfast reminder is due.
    const at11 = Date.UTC(2026, 11, 6, 17, 0);
    expect(due(c, { logged: {}, sent: [] }, at11).send.map((s) => s.title)).toEqual([s23reminderStrings['meal.breakfast.1']]);
  });

  it('saving sends the settings and the meals already logged today; snacks never count', async () => {
    await addFoodEntry({ date: todayYmd(), meal: 'breakfast', name: 'Oats', grams: 50, calories: 190, proteinG: 6, fatG: 3, carbsG: 33, source: 'manual', savedFoodId: null, estimate: null });
    await addFoodEntry({ date: todayYmd(), meal: 'snack', name: 'Apple', grams: 180, calories: 95, proteinG: 0, fatG: 0, carbsG: 25, source: 'manual', savedFoodId: null, estimate: null });
    expect(await saveReminders({ ...DEFAULT_REMINDERS, times: { ...DEFAULT_REMINDERS.times, lunch: '13:30' } })).toBe(true);
    expect((await db.meta.get(REMINDERS_KEY))?.value).toMatchObject({ times: { lunch: '13:30' } });
    expect(calls.map((c) => `${c.method} ${c.url.replace('https://push.example.workers.dev', '')}`)).toEqual(['PUT /reminders', 'POST /reminders/meal']);
    expect(calls[1]?.body).toEqual({ endpoint: sub.endpoint, date: todayYmd(), meal: 'breakfast' });
    calls.length = 0;
    await mealLogged(todayYmd(), 'snack');
    expect(calls).toEqual([]);
  });

  it('no subscription or no Worker: nothing is sent', async () => {
    await db.meta.delete('restAlertSub');
    expect(await resyncReminders()).toBe(false);
    await workoutPing(Date.now());
    expect(calls).toEqual([]);
  });

  it('a meal logged today reaches the Worker through the food-entry hook', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    try {
      watchMeals();
      await addFoodEntry({ date: todayYmd(), meal: 'lunch', name: 'Bowl', grams: 300, calories: 550, proteinG: 30, fatG: 12, carbsG: 70, source: 'manual', savedFoodId: null, estimate: null });
      await addFoodEntry({ date: '2020-01-01', meal: 'dinner', name: 'Old', grams: 1, calories: 1, proteinG: 0, fatG: 0, carbsG: 0, source: 'manual', savedFoodId: null, estimate: null });
      await vi.advanceTimersByTimeAsync(10);
    } finally {
      vi.useRealTimers();
    }
    await vi.waitFor(() => expect(calls.some((c) => c.url.endsWith('/reminders/meal') && c.body.meal === 'lunch')).toBe(true));
    expect(calls.some((c) => c.body.date === '2020-01-01')).toBe(false);
  });

  it('a ticked set and the finish move the "still open" reminder', async () => {
    await workoutPing(1234);
    await workoutPing(null);
    expect(calls.map((c) => c.body.lastSetAt)).toEqual([1234, null]);
  });

  it('the rest push comes 10 s before the end; a short rest gets it at the end', async () => {
    const cfg = { url: 'https://push.example.workers.dev', vapidKey: 'k' };
    const now = Date.now();
    await scheduleRest(cfg, sub, now + 90_000, { name: 'Bench', n: 3 }, 'Time’s up.', 'Next: Bench, set 3.');
    expect(calls[0]?.body).toMatchObject({ fireAt: now + 80_000, title: '10 seconds.', body: 'Up next: Bench, set 3. Chalk up.', silent: false });
    await saveReminders({ ...DEFAULT_REMINDERS, sound: false });
    calls.length = 0;
    await scheduleRest(cfg, sub, now + 12_000, null, 'Time’s up.', '');
    expect(calls[0]?.body).toMatchObject({ fireAt: now + 12_000, title: 'Time’s up.', silent: true });
  });
});
