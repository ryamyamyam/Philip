// Story 23 (D-046 addendum): reminder scheduling (pure) and the Reminders object, with fake storage and push.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { Reminders } from '../src/index.js';
import { atLocal, checkConfig, checkWorkout, due, LATE_MS, mealEvents, NAG_MS, prune, WORKOUT_IDLE_MS, zoned } from '../src/reminders.js';
import { BadRequest } from '../src/timer.js';

const ORIGIN = 'https://ryan.github.io';
const TZ = 'America/Chicago';
const sub = { endpoint: 'https://web.push.apple.com/QWER', keys: { p256dh: 'BP'.padEnd(87, 'A'), auth: 'A'.repeat(22) } };
const ln = (t) => ({ title: t, body: `${t} body` });
const body = (over = {}) => ({
  subscription: sub,
  tz: TZ,
  silent: false,
  meals: {
    on: true,
    nag: true,
    times: { breakfast: '11:00', lunch: '14:00', dinner: '20:00' },
    lines: Object.fromEntries(['breakfast', 'lunch', 'dinner'].map((m) => [m, { first: ln(`${m} 1`), nag: ln(`${m} 2`) }])),
  },
  workout: { on: true, line: ln('workout') },
  ...over,
});
const at = (ymd, hhmm) => atLocal(ymd, hhmm, TZ);

test('local times in his zone, across DST', () => {
  assert.equal(new Date(at('2026-12-06', '11:00')).toISOString(), '2026-12-06T17:00:00.000Z'); // CST
  assert.equal(new Date(at('2026-07-06', '11:00')).toISOString(), '2026-07-06T16:00:00.000Z'); // CDT
  assert.deepEqual(zoned(at('2026-12-06', '20:00'), TZ), { ymd: '2026-12-06', hhmm: '20:00' });
});

test('checkConfig: times, zone and lines are checked; text capped', () => {
  const c = checkConfig(body());
  assert.equal(c.meals.times.lunch, '14:00');
  assert.equal(c.meals.on, true);
  assert.throws(() => checkConfig(body({ tz: 'Mars/Base' })), BadRequest);
  assert.throws(() => checkConfig(body({ meals: { ...body().meals, times: { breakfast: '25:00', lunch: '14:00', dinner: '20:00' } } })), BadRequest);
  const long = checkConfig(body({ workout: { on: true, line: { title: 'x'.repeat(500), body: '' } } }));
  assert.equal(long.workout.line.title.length, 120);
});

test('meal reminders: first at the time, the pushier one an hour later, none once logged', () => {
  const c = checkConfig(body());
  const day = '2026-12-06';
  const evs = mealEvents(c, at(day, '12:00')).filter((e) => e.date === day);
  assert.deepEqual(evs.map((e) => `${e.meal}:${e.kind}`), ['breakfast:first', 'breakfast:nag', 'lunch:first', 'lunch:nag', 'dinner:first', 'dinner:nag']);
  assert.equal(evs[1].at - evs[0].at, NAG_MS);

  // 11:00: breakfast not logged → first reminder; wake again at the nag.
  let r = due(c, { logged: {}, sent: [] }, at(day, '11:00'));
  assert.deepEqual(r.send.map((s) => s.title), ['breakfast 1']);
  assert.equal(r.next, at(day, '12:00'));
  // Logged at 11:20 → no nag; next is lunch.
  r = due(c, { logged: { [day]: ['breakfast'] }, sent: [`${day}|breakfast|first`] }, at(day, '11:20'));
  assert.deepEqual(r.send, []);
  assert.equal(r.next, at(day, '14:00'));
  // Not logged at 12:00 → the nag.
  r = due(c, { logged: {}, sent: [`${day}|breakfast|first`] }, at(day, '12:00'));
  assert.deepEqual(r.send.map((s) => s.title), ['breakfast 2']);
  // Woken far too late → skipped, not sent late.
  r = due(c, { logged: {}, sent: [] }, at(day, '11:00') + LATE_MS + 60_000);
  assert.deepEqual(r.send, []);
  // Follow-up off.
  r = due(checkConfig(body({ meals: { ...body().meals, nag: false } })), { logged: {}, sent: [`${day}|breakfast|first`] }, at(day, '12:00'));
  assert.deepEqual(r.send, []);
});

test('workout still open: 30 min after the last set, once; cleared by null', () => {
  const c = checkConfig(body());
  const now = at('2026-12-06', '10:00');
  const w = checkWorkout({ lastSetAt: now }, now);
  assert.equal(w, now + WORKOUT_IDLE_MS);
  assert.equal(checkWorkout({ lastSetAt: null }, now), null);
  assert.throws(() => checkWorkout({ lastSetAt: now + 3600_000 }, now), BadRequest);
  const r = due(c, { logged: { '2026-12-06': ['breakfast'] }, sent: [], workoutAt: w }, w);
  assert.deepEqual(r.send.map((s) => s.tag), ['workout']);
  assert.equal(due(checkConfig(body({ workout: { on: false, line: ln('w') } })), { sent: [], workoutAt: w }, w).send.length, 0);
});

test('prune keeps only recent days', () => {
  const now = at('2026-12-06', '12:00');
  const s = prune({ logged: { '2026-11-01': ['lunch'], '2026-12-06': ['breakfast'] }, sent: ['2026-11-01|lunch|first', '2026-12-06|breakfast|first', 'workout'] }, now, TZ);
  assert.deepEqual(Object.keys(s.logged), ['2026-12-06']);
  assert.deepEqual(s.sent, ['2026-12-06|breakfast|first', 'workout']);
});

/** One Reminders object behind the Worker, with in-memory storage and a fake push. */
function fakeEnv() {
  const data = new Map();
  const storage = {
    alarm: null,
    get: async (k) => data.get(k),
    put: async (k, v) => void data.set(k, structuredClone(v)),
    delete: async (k) => void data.delete(k),
    setAlarm: async (t) => void (storage.alarm = t),
    deleteAlarm: async () => void (storage.alarm = null),
  };
  const pushed = [];
  const env = { ALLOWED_ORIGIN: ORIGIN, VAPID_PUBLIC_KEY: 'x', VAPID_PRIVATE_KEY: 'y', VAPID_SUBJECT: 's' };
  const obj = new Reminders({ storage }, env);
  obj.push = async (s, payload) => (pushed.push(payload), 201);
  env.REMINDERS = { idFromName: (n) => n, get: () => ({ fetch: (url, init) => obj.fetch(new Request(url, init)) }) };
  return { env, obj, storage, data, pushed };
}
const call = (path, method, b) => new Request(`https://push.example.workers.dev${path}`, { method, headers: { Origin: ORIGIN, 'Content-Type': 'application/json' }, body: JSON.stringify(b) });

test('routes: settings set an alarm; a logged meal and a workout ping move it; DELETE clears', async () => {
  const { env, obj, storage, data, pushed } = fakeEnv();
  let res = await worker.fetch(call('/reminders', 'PUT', body()), env);
  assert.equal(res.status, 200);
  assert.ok(storage.alarm !== null);
  const today = zoned(Date.now(), TZ).ymd;
  for (const meal of ['breakfast', 'lunch', 'dinner']) {
    res = await worker.fetch(call('/reminders/meal', 'POST', { endpoint: sub.endpoint, date: today, meal }), env);
    assert.equal(res.status, 200);
  }
  assert.deepEqual(data.get('state').logged[today], ['breakfast', 'lunch', 'dinner']);
  res = await worker.fetch(call('/reminders/workout', 'PUT', { endpoint: sub.endpoint, lastSetAt: Date.now() }), env);
  assert.equal(res.status, 200);
  assert.ok(data.get('state').workoutAt > Date.now());
  // Fire the workout reminder by moving its time back.
  data.set('state', { ...data.get('state'), workoutAt: Date.now() - 1 });
  await obj.alarm();
  assert.equal(pushed.filter((p) => p.tag === 'workout').length, 1);
  assert.equal(pushed[0].type, 'reminder');
  assert.equal(data.get('state').workoutAt, null);
  assert.equal((await worker.fetch(call('/reminders/meal', 'POST', { endpoint: sub.endpoint, date: today, meal: 'snack' }), env)).status, 400);
  assert.equal((await worker.fetch(call('/reminders', 'DELETE', { endpoint: sub.endpoint }), env)).status, 200);
  assert.equal(data.get('config'), undefined);
  assert.equal(storage.alarm, null);
  assert.equal((await worker.fetch(call('/reminders/other', 'POST', {}), env)).status, 404);
});

test('a gone subscription stops the reminders', async () => {
  const { env, obj, data } = fakeEnv();
  await worker.fetch(call('/reminders', 'PUT', body()), env);
  obj.push = async () => 410;
  data.set('state', { logged: {}, sent: [], workoutAt: Date.now() - 1 });
  await obj.alarm();
  assert.equal(data.get('config'), undefined);
});
