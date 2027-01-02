import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { ScaleInbox } from '../src/index.js';
import { checkScale, pruneInbox, SCALE_KEEP_MS, SCALE_MAX_DAYS, SCALE_RATE_PER_HOUR, toNumber } from '../src/scale.js';
import { BadRequest } from '../src/timer.js';

const ORIGIN = 'https://ryan.github.io';
const TOKEN = 't'.repeat(32);
const NOW = Date.UTC(2027, 0, 2, 15, 0, 0);

test('checkScale: reads what a Shortcut sends, in kg or lb, percent or fraction', () => {
  assert.deepEqual(checkScale({ date: '2027-01-02', weight: 72.34, bodyFat: 16.4 }, NOW), { date: '2027-01-02', weightKg: 72.3, bodyFatPct: 16.4, measuredAt: null, at: NOW });
  // Health stores body fat as a fraction; Shortcuts may pass it through as one.
  assert.equal(checkScale({ date: '2027-01-02', weight: '72.3 kg', bodyFat: 0.164 }, NOW).bodyFatPct, 16.4);
  const timed = checkScale({ date: '2027-01-02T07:41:00-06:00', weight: '72,3', bodyFat: '16.4 %', bodyFatDate: '2027-01-02T07:41:05-06:00' }, NOW);
  assert.equal(timed.bodyFatPct, 16.4);
  assert.equal(timed.date, '2027-01-02', 'his own date, not the UTC one');
  assert.equal(timed.measuredAt, Date.parse('2027-01-02T07:41:00-06:00'));
  assert.equal(checkScale({ date: '2027-01-02', weight: 160, weightUnit: 'lb' }, NOW).weightKg, 72.6);
  assert.equal(checkScale({ date: '2027-01-02', weight: '160 lbs' }, NOW).weightKg, 72.6);
  assert.equal(checkScale({ date: '2027-01-02', weight: 72.3 }, NOW).bodyFatPct, null);
});

test('checkScale: a body fat from another day is left off; bad input is refused', () => {
  assert.equal(checkScale({ date: '2027-01-02', weight: 72.3, bodyFat: 16.4, bodyFatDate: '2026-12-28' }, NOW).bodyFatPct, null);
  assert.equal(checkScale({ date: '2027-01-02', weight: 72.3, bodyFat: 95 }, NOW).bodyFatPct, null);
  for (const bad of [null, {}, { date: '2027-02-30', weight: 70 }, { date: '2027-01-09', weight: 70 }, { date: '2027-01-02' }, { date: '2027-01-02', weight: 900 }, { date: '2027-01-02', weight: 'heavy' }]) {
    assert.throws(() => checkScale(bad, NOW), BadRequest);
  }
  assert.equal(toNumber('abc'), null);
});

test('pruneInbox: drops expired days and keeps the newest ones', () => {
  const inbox = {};
  for (let i = 0; i < SCALE_MAX_DAYS + 5; i++) {
    const d = new Date(NOW - i * 86400_000).toISOString().slice(0, 10);
    inbox[d] = { date: d, weightKg: 70, bodyFatPct: null, at: NOW };
  }
  inbox['2020-01-01'] = { date: '2020-01-01', weightKg: 70, bodyFatPct: null, at: NOW - SCALE_KEEP_MS - 1 };
  const kept = pruneInbox(inbox, NOW);
  assert.equal(Object.keys(kept).length, SCALE_MAX_DAYS);
  assert.ok(kept['2027-01-02']);
  assert.equal(kept['2020-01-01'], undefined);
});

function fakeEnv() {
  const data = new Map();
  const storage = { get: async (k) => data.get(k), put: async (k, v) => void data.set(k, structuredClone(v)), delete: async (k) => void data.delete(k) };
  const env = { ALLOWED_ORIGIN: ORIGIN, COACH_TOKEN: TOKEN };
  const obj = new ScaleInbox({ storage }, env);
  env.SCALE_INBOX = { idFromName: (n) => n, get: () => ({ fetch: (url, init) => obj.fetch(new Request(url, init)) }) };
  return { env, data };
}

const call = (method, path, { body, origin, token = TOKEN } = {}) =>
  new Request(`https://push.example.workers.dev${path}`, {
    method,
    headers: { ...(origin ? { Origin: origin } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

test('the Shortcut posts with no Origin; the app lists and acknowledges; a newer reading survives an old ack', async () => {
  const { env } = fakeEnv();
  const today = new Date().toISOString().slice(0, 10);
  let res = await worker.fetch(call('POST', '/scale', { body: { date: today, weight: 72.3, bodyFat: 16.4 } }), env);
  assert.equal(res.status, 200);
  res = await worker.fetch(call('GET', '/scale', { origin: ORIGIN }), env);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  const { readings } = await res.json();
  assert.equal(readings.length, 1);
  assert.equal(readings[0].weightKg, 72.3);
  // The scale again before the app acknowledged: the ack names the old `at`, so the new one stays.
  await new Promise((r) => setTimeout(r, 2));
  await worker.fetch(call('POST', '/scale', { body: { date: today, weight: 72.1 } }), env);
  res = await worker.fetch(call('POST', '/scale/ack', { origin: ORIGIN, body: { readings: [{ date: today, at: readings[0].at }] } }), env);
  assert.equal((await res.json()).removed, 0);
  const again = (await (await worker.fetch(call('GET', '/scale', { origin: ORIGIN }), env)).json()).readings;
  assert.equal(again[0].weightKg, 72.1);
  res = await worker.fetch(call('POST', '/scale/ack', { origin: ORIGIN, body: { readings: [{ date: today, at: again[0].at }] } }), env);
  assert.equal((await res.json()).removed, 1);
  assert.equal((await (await worker.fetch(call('GET', '/scale', { origin: ORIGIN }), env)).json()).readings.length, 0);
});

test('a repeat of the same reading keeps its place, so the app does not take it as new', async () => {
  const { env, data } = fakeEnv();
  const t = new Date(Date.now() - 60_000).toISOString();
  const today = t.slice(0, 10);
  await worker.fetch(call('POST', '/scale', { body: { date: t, weight: 72.3, bodyFat: 0.164 } }), env);
  const first = data.get('inbox')[today];
  await new Promise((r) => setTimeout(r, 2));
  await worker.fetch(call('POST', '/scale', { body: { date: t, weight: '72.3 kg', bodyFat: '16.4%' } }), env);
  assert.equal(data.get('inbox')[today].at, first.at);
  assert.equal(first.measuredAt, Date.parse(t));
});

test('refuses a wrong token, reads from other origins, bad bodies and floods', async () => {
  const { env } = fakeEnv();
  const today = new Date().toISOString().slice(0, 10);
  assert.equal((await worker.fetch(call('POST', '/scale', { body: { date: today, weight: 70 }, token: 'x'.repeat(32) }), env)).status, 401);
  assert.equal((await worker.fetch(call('POST', '/scale', { body: { date: today, weight: 70 }, token: null }), env)).status, 401);
  assert.equal((await worker.fetch(call('GET', '/scale', { origin: 'https://evil.example' }), env)).status, 403);
  assert.equal((await worker.fetch(call('GET', '/scale'), env)).status, 403, 'listing needs the app origin');
  assert.equal((await worker.fetch(call('POST', '/scale', { body: { date: today, weight: 'x' } }), env)).status, 400);
  assert.equal((await worker.fetch(call('POST', '/scale', { body: { date: today, weight: 70, pad: 'x'.repeat(3000) } }), env)).status, 413);
  for (let i = 1; i < SCALE_RATE_PER_HOUR; i++) await worker.fetch(call('POST', '/scale', { body: { date: today, weight: 70 } }), env);
  assert.equal((await worker.fetch(call('POST', '/scale', { body: { date: today, weight: 70 } }), env)).status, 429);
});

test('an old deploy without the inbox says so', async () => {
  const env = { ALLOWED_ORIGIN: ORIGIN, COACH_TOKEN: TOKEN };
  assert.equal((await worker.fetch(call('POST', '/scale', { body: {} }), env)).status, 503);
});
