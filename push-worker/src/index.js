// Philip rest-alert Worker (Story 6 §8.2, T-022) and Philip in the cloud (Story 11 §5.2, T-028).
// PUT /timer {subscription, fireAt, title, body} → one Durable Object per device sets an alarm;
// at fireAt it sends one Web Push. DELETE /timer {endpoint} cancels. Stores only the push
// subscription and the pending timer: no account, food or lift data (scale readings wait in ScaleInbox, below).
// POST /coach {prompt, queue, subscription} (Bearer COACH_TOKEN) → Gemini with the Worker's key; when
// every free model is rate limited and `queue` is set, the request waits in the CoachQueue object and
// is retried by alarm, with a push when it's ready. GET /coach/job?id= hands the answer over once.
// GET /coach/ping checks the token. Prompts and replies are never logged; a queued one is deleted
// when fetched, after 48 h at most.
// Story 23 (D-046 addendum): PUT /reminders {subscription, tz, silent, meals, workout} keeps this device's reminder
// settings; POST /reminders/meal {endpoint, date, meal} marks a meal logged; PUT /reminders/workout
// {endpoint, lastSetAt} arms "workout still open" 30 min after the last set (null clears); DELETE
// /reminders {endpoint} forgets everything. One Reminders object per device, like the rest timer.
// 0.42.6 (D-069): POST /scale {date, weight, weightUnit?, bodyFat?, bodyFatDate?} (Bearer COACH_TOKEN, no
// Origin needed: an iPhone Shortcut sends none) keeps the day's scale reading from Apple Health; GET
// /scale hands the waiting ones to the app, POST /scale/ack {readings: [{date, at}]} deletes the ones it
// wrote. Only date, weight and body fat are kept, at most 30 days, in one ScaleInbox object.
import { BadRequest, checkSubscription, checkTimer, cors, deviceName, rateLimit } from './timer.js';
import { sendPush } from './webpush.js';
import { checkConfig, checkMeal, checkWorkout, due, prune } from './reminders.js';
import { checkCoach, COACH_RATE_PER_HOUR, GEMINI, generate, GIVE_UP_MS, JOB_TTL_MS, MAX_BODY, newJobId, nextRetryDelay, tokenOk } from './coach.js';
import { checkAck, checkScale, pruneInbox, sameReading, SCALE_MAX_BODY, SCALE_RATE_PER_HOUR } from './scale.js';

const json = (status, data, headers) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...headers } });

export default {
  /** @param {Request} request @param {any} env */
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const headers = cors(origin, env.ALLOWED_ORIGIN);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const url0 = new URL(request.url);
    if (url0.pathname === '/health' && request.method === 'GET') return health(origin, env);
    // 0.42.6: the Shortcut's POST carries no Origin. The token is what lets it in.
    if (url0.pathname === '/scale' && request.method === 'POST') return scaleRoute(request, env, url0, headers);
    if (origin !== env.ALLOWED_ORIGIN) return json(403, { error: 'origin not allowed' }, headers);
    const url = new URL(request.url);
    if (url.pathname.startsWith('/coach')) return coachRoute(request, env, url, headers);
    if (url.pathname.startsWith('/scale')) return scaleRoute(request, env, url, headers);
    if (url.pathname === '/food' && request.method === 'POST') return foodRoute(request, env, headers);
    if (url.pathname.startsWith('/reminders')) return remindersRoute(request, env, url, headers);
    if (url.pathname !== '/timer' || (request.method !== 'PUT' && request.method !== 'DELETE')) return json(404, { error: 'not found' }, headers);
    if (Number(request.headers.get('Content-Length') ?? 0) > 4096) return json(413, { error: 'too large' }, headers);
    let body;
    try {
      body = await request.json();
    } catch {
      return json(400, { error: 'bad json' }, headers);
    }
    try {
      const endpoint = request.method === 'PUT' ? checkTimer(body, Date.now()).subscription.endpoint : checkSubscription({ endpoint: body?.endpoint, keys: { p256dh: '', auth: '' } }).endpoint;
      const stub = env.REST_TIMER.get(env.REST_TIMER.idFromName(await deviceName(endpoint)));
      const res = await stub.fetch('https://do/timer', { method: request.method, body: JSON.stringify(body) });
      return new Response(res.body, { status: res.status, headers: { 'Content-Type': 'application/json', ...headers } });
    } catch (e) {
      if (e instanceof BadRequest) return json(400, { error: e.message }, headers);
      throw e;
    }
  },
};

/** Worker version (Story 28): bump when the API changes, so the app can tell an old deploy. */
export const WORKER_VERSION = 29;

/**
 * Story 28 (D-051): GET /health for the app's "Check notifications". Any origin may read it (public
 * facts only, no data): the version and routes this deploy has, whether the caller's origin is the
 * allowed one, and the start of the public VAPID key (the app compares it with its own build's key;
 * a mismatch means every push is refused by Apple). The private key is only reported as set or not.
 */
export function health(origin, env) {
  const pub = typeof env.VAPID_PUBLIC_KEY === 'string' ? env.VAPID_PUBLIC_KEY.trim() : '';
  return new Response(
    JSON.stringify({
      ok: true,
      version: WORKER_VERSION,
      routes: ['timer', 'reminders', 'coach', 'scale'],
      origin: { received: origin ?? null, allowed: env.ALLOWED_ORIGIN ?? null, match: !!origin && origin === env.ALLOWED_ORIGIN },
      vapid: { publicStart: pub ? pub.slice(0, 12) : null, privateSet: typeof env.VAPID_PRIVATE_KEY === 'string' && env.VAPID_PRIVATE_KEY.length > 0 },
      reminders: !!env.REMINDERS,
      scale: !!env.SCALE_INBOX,
    }),
    { status: 200, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' } },
  );
}

/** One per device (named by the endpoint hash). Holds at most one pending timer. */
export class RestTimer {
  /** @param {any} state @param {any} env */
  constructor(state, env) {
    this.storage = state.storage;
    this.env = env;
    // Story 39 (W-B4): the send goes through the object, as Reminders already does, so a test can put
    // a push service having a bad minute in front of it.
    this.push = sendPush;
  }

  /** @param {Request} request */
  async fetch(request) {
    const now = Date.now();
    const body = await request.json();
    if (request.method === 'DELETE') {
      await this.storage.delete('timer');
      await this.storage.deleteAlarm();
      return json(200, { ok: true });
    }
    let timer;
    try {
      timer = checkTimer(body, now);
    } catch (e) {
      if (e instanceof BadRequest) return json(400, { error: e.message });
      throw e;
    }
    const rl = rateLimit((await this.storage.get('stamps')) ?? [], now);
    await this.storage.put('stamps', rl.stamps);
    if (!rl.ok) return json(429, { error: 'slow down' });
    await this.storage.put('timer', timer);
    await this.storage.setAlarm(timer.fireAt);
    return json(200, { ok: true, fireAt: timer.fireAt });
  }

  async alarm() {
    const timer = await this.storage.get('timer');
    if (!timer) return;
    const status = await this.push(
      timer.subscription,
      { type: 'rest', title: timer.title, body: timer.body, silent: !!timer.silent },
      { publicKey: this.env.VAPID_PUBLIC_KEY, privateKey: this.env.VAPID_PRIVATE_KEY, subject: this.env.VAPID_SUBJECT },
    );
    // Story 39 (W-B4): the timer is deleted AFTER the send, not before it. Deleting first meant the
    // retry this throw asks for found no timer and returned at once, so a 5xx from the push service
    // silently swallowed the alert instead of sending it a moment later.
    if (status >= 500) throw new Error(`push service ${status}`); // let the runtime retry the alarm
    // Gone subscriptions (404/410): nothing else to clean up; the app re-subscribes when turned on again.
    await this.storage.delete('timer');
  }
}

/** Story 31.2: largest photo request relayed (up to 6 downscaled photos as base64). */
export const MAX_FOOD_BODY = 6 * 1024 * 1024;
const FOOD_MODEL_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,80}$/;

/**
 * Story 31.2: POST /food (token-checked). Relays one food-photo generateContent request to Google with the
 * Worker's own key, for when the phone's network can't reach Google (a Hong Kong eSIM: Gemini isn't offered
 * there). Body: { model, body } where body is the generateContent JSON the app would send. Google's reply
 * is returned as-is (status and JSON), so the app reads it the same way. Nothing is stored or logged.
 */
export async function foodRoute(request, env, headers, fetchImpl = fetch) {
  if (!tokenOk(request.headers.get('Authorization'), env.COACH_TOKEN)) return json(401, { error: 'not paired' }, headers);
  if (!env.GEMINI_API_KEY) return json(503, { error: 'no key' }, headers);
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_FOOD_BODY) return json(413, { error: 'too large' }, headers);
  let req;
  try {
    req = await request.json();
  } catch {
    return json(400, { error: 'bad json' }, headers);
  }
  if (!req || typeof req.model !== 'string' || !FOOD_MODEL_RE.test(req.model) || typeof req.body !== 'object' || !Array.isArray(req.body?.contents)) {
    return json(400, { error: 'bad request' }, headers);
  }
  let res;
  try {
    res = await fetchImpl(`${GEMINI}/models/${encodeURIComponent(req.model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify(req.body),
    });
  } catch {
    return json(502, { error: { message: 'Gemini unreachable from the Worker' } }, headers);
  }
  return new Response(res.body, { status: res.status, headers: { 'Content-Type': 'application/json', ...headers } });
}

/** Story 11: the /coach routes (token-checked), all handled by one CoachQueue object for the owner. */
async function coachRoute(request, env, url, headers) {
  if (!tokenOk(request.headers.get('Authorization'), env.COACH_TOKEN)) return json(401, { error: 'not paired' }, headers);
  const stub = env.COACH_QUEUE.get(env.COACH_QUEUE.idFromName('owner'));
  const forward = async (path, init) => {
    const res = await stub.fetch(`https://do${path}`, init);
    return new Response(res.body, { status: res.status, headers: { 'Content-Type': 'application/json', ...headers } });
  };
  if (url.pathname === '/coach/ping' && request.method === 'GET') return json(200, { ok: true }, headers);
  if (url.pathname === '/coach/job' && request.method === 'GET') return forward(`/job?id=${encodeURIComponent(url.searchParams.get('id') ?? '')}`, { method: 'GET' });
  if (url.pathname !== '/coach' || request.method !== 'POST') return json(404, { error: 'not found' }, headers);
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BODY) return json(413, { error: 'too large' }, headers);
  let body;
  try {
    body = checkCoach(await request.json());
  } catch (e) {
    return json(400, { error: e instanceof BadRequest ? e.message : 'bad json' }, headers);
  }
  return forward('/run', { method: 'POST', body: JSON.stringify(body) });
}

/** The owner's coach requests: rate limit, Gemini calls, and the retry queue (alarm). */
export class CoachQueue {
  /** @param {any} state @param {any} env */
  constructor(state, env) {
    this.storage = state.storage;
    this.env = env;
    this.fetchImpl = (...a) => fetch(...a);
  }

  /** @param {Request} request */
  async fetch(request) {
    const now = Date.now();
    const url = new URL(request.url);
    if (url.pathname === '/job') {
      const id = url.searchParams.get('id') ?? '';
      const job = /^[0-9a-f]{24}$/.test(id) ? await this.storage.get(`job:${id}`) : null;
      if (!job) return json(404, { error: 'gone' });
      if (job.status === 'done') {
        await this.storage.delete(`job:${id}`);
        return json(200, { status: 'done', text: job.text, model: job.model });
      }
      if (job.status === 'failed') {
        await this.storage.delete(`job:${id}`);
        return json(200, { status: 'failed' });
      }
      return json(200, { status: 'waiting' });
    }
    const body = await request.json();
    const recent = ((await this.storage.get('stamps')) ?? []).filter((t) => t > now - 3600_000);
    if (recent.length >= COACH_RATE_PER_HOUR) return json(429, { error: 'slow down' });
    await this.storage.put('stamps', [...recent, now]);
    const r = await generate(body.prompt, this.env, this.fetchImpl);
    if (r.ok) return json(200, { text: r.text, model: r.model });
    if (r.code === 'config') return json(502, { error: 'worker not configured' });
    if (!body.queue) return json(r.code === 'rateLimited' ? 429 : 502, { error: r.code });
    const id = newJobId();
    const nextAt = now + nextRetryDelay(0);
    await this.storage.put(`job:${id}`, { prompt: body.prompt, subscription: body.subscription ?? null, attempts: 0, createdAt: now, nextAt, status: 'waiting' });
    await this.schedule(nextAt);
    return json(202, { jobId: id });
  }

  async schedule(at) {
    const cur = await this.storage.getAlarm?.();
    if (!cur || at < cur) await this.storage.setAlarm(at);
  }

  async alarm() {
    const now = Date.now();
    const all = await this.storage.list({ prefix: 'job:' });
    let next = null;
    for (const [key, job] of all) {
      if (now - job.createdAt > JOB_TTL_MS) {
        await this.storage.delete(key);
        continue;
      }
      if (job.status !== 'waiting') continue;
      if (job.nextAt > now) {
        next = next === null ? job.nextAt : Math.min(next, job.nextAt);
        continue;
      }
      const r = await generate(job.prompt, this.env, this.fetchImpl);
      if (r.ok) {
        await this.storage.put(key, { status: 'done', text: r.text, model: r.model, createdAt: job.createdAt });
        if (job.subscription) await this.notify(job.subscription, 'Philip has your plan.', 'Open the app to review it.');
      } else if (r.code === 'config' || now - job.createdAt > GIVE_UP_MS) {
        await this.storage.put(key, { status: 'failed', createdAt: job.createdAt });
        if (job.subscription) await this.notify(job.subscription, 'Philip could not answer.', 'Open the app to ask him in Claude instead.');
      } else {
        const attempts = job.attempts + 1;
        const nextAt = now + nextRetryDelay(attempts);
        await this.storage.put(key, { ...job, attempts, nextAt });
        next = next === null ? nextAt : Math.min(next, nextAt);
      }
    }
    if (next !== null) await this.storage.setAlarm(next);
  }

  async notify(subscription, title, body) {
    try {
      await sendPush(subscription, { type: 'coach', title, body }, { publicKey: this.env.VAPID_PUBLIC_KEY, privateKey: this.env.VAPID_PRIVATE_KEY, subject: this.env.VAPID_SUBJECT });
    } catch {
      /* the app polls on open anyway */
    }
  }
}

/** Story 23: the /reminders routes. The device is named by its endpoint hash, as for /timer. */
async function remindersRoute(request, env, url, headers) {
  const routes = { '/reminders': ['PUT', 'DELETE'], '/reminders/meal': ['POST'], '/reminders/workout': ['PUT'] };
  if (!routes[url.pathname]?.includes(request.method)) return json(404, { error: 'not found' }, headers);
  if (Number(request.headers.get('Content-Length') ?? 0) > 8192) return json(413, { error: 'too large' }, headers);
  let body;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'bad json' }, headers);
  }
  try {
    const endpoint = checkSubscription(body?.subscription ?? { endpoint: body?.endpoint, keys: { p256dh: '', auth: '' } }).endpoint;
    const stub = env.REMINDERS.get(env.REMINDERS.idFromName(await deviceName(endpoint)));
    const res = await stub.fetch(`https://do${url.pathname}`, { method: request.method, body: JSON.stringify(body) });
    return new Response(res.body, { status: res.status, headers: { 'Content-Type': 'application/json', ...headers } });
  } catch (e) {
    if (e instanceof BadRequest) return json(400, { error: e.message }, headers);
    throw e;
  }
}

/** Story 23: one device's reminders (settings, meals logged, the open workout) and its one alarm. */
export class Reminders {
  /** @param {any} state @param {any} env */
  constructor(state, env) {
    this.storage = state.storage;
    this.env = env;
    this.push = sendPush;
  }

  /** @param {Request} request */
  async fetch(request) {
    const now = Date.now();
    const path = new URL(request.url).pathname;
    const body = await request.json();
    try {
      const rl = rateLimit((await this.storage.get('stamps')) ?? [], now);
      await this.storage.put('stamps', rl.stamps);
      if (!rl.ok) return json(429, { error: 'slow down' });
      if (request.method === 'DELETE') {
        await this.storage.delete('config');
        await this.storage.delete('state');
        await this.storage.deleteAlarm();
        return json(200, { ok: true });
      }
      const state = (await this.storage.get('state')) ?? { logged: {}, sent: [], workoutAt: null };
      if (path === '/reminders') {
        await this.storage.put('config', checkConfig(body));
      } else if (path === '/reminders/meal') {
        const m = checkMeal(body);
        state.logged = { ...state.logged, [m.date]: [...new Set([...(state.logged[m.date] ?? []), m.meal])] };
      } else {
        state.workoutAt = checkWorkout(body, now);
        state.sent = (state.sent ?? []).filter((k) => k !== 'workout');
      }
      await this.storage.put('state', state);
      return json(200, { ok: true, next: await this.reschedule(now) });
    } catch (e) {
      if (e instanceof BadRequest) return json(400, { error: e.message });
      throw e;
    }
  }

  /** Sets the alarm for the next due reminder (or clears it). Returns that time. */
  async reschedule(now) {
    const config = await this.storage.get('config');
    if (!config) {
      await this.storage.deleteAlarm();
      return null;
    }
    const { send, next: later } = due(config, (await this.storage.get('state')) ?? {}, now);
    // Something already due (e.g. settings sent a few minutes after 11:00): wake now.
    const next = send.length ? now : later;
    if (next === null) await this.storage.deleteAlarm();
    else await this.storage.setAlarm(next);
    return next;
  }

  async alarm() {
    const now = Date.now();
    const config = await this.storage.get('config');
    if (!config) return;
    let state = (await this.storage.get('state')) ?? { logged: {}, sent: [], workoutAt: null };
    const { send } = due(config, state, now);
    const keys = { publicKey: this.env.VAPID_PUBLIC_KEY, privateKey: this.env.VAPID_PRIVATE_KEY, subject: this.env.VAPID_SUBJECT };
    let gone = false;
    for (const r of send) {
      const status = await this.push(config.subscription, { type: 'reminder', title: r.title, body: r.body, tag: r.tag, url: r.url, silent: config.silent }, keys);
      if (status === 404 || status === 410) gone = true;
      state.sent = [...(state.sent ?? []), r.key];
      if (r.key === 'workout') state.workoutAt = null;
    }
    if (gone) {
      // The subscription is gone (app removed or alerts off): stop until the app sends settings again.
      await this.storage.delete('config');
      await this.storage.delete('state');
      return;
    }
    state = prune(state, now, config.tz);
    await this.storage.put('state', state);
    await this.reschedule(now + 1);
  }
}

/**
 * 0.42.6 (D-069): the /scale routes (token-checked), all in one ScaleInbox object for the owner.
 * POST /scale comes from the Shortcut (any Origin or none); GET /scale and POST /scale/ack come from the
 * app and have already passed the Origin check.
 */
export async function scaleRoute(request, env, url, headers) {
  if (!tokenOk(request.headers.get('Authorization'), env.COACH_TOKEN)) return json(401, { error: 'not paired' }, headers);
  if (!env.SCALE_INBOX) return json(503, { error: 'scale inbox not deployed' }, headers);
  const stub = env.SCALE_INBOX.get(env.SCALE_INBOX.idFromName('owner'));
  const forward = async (path, init) => {
    const res = await stub.fetch(`https://do${path}`, init);
    return new Response(res.body, { status: res.status, headers: { 'Content-Type': 'application/json', ...headers } });
  };
  if (url.pathname === '/scale' && request.method === 'GET') return forward('/list', { method: 'GET' });
  const post = url.pathname === '/scale' || url.pathname === '/scale/ack';
  if (!post || request.method !== 'POST') return json(404, { error: 'not found' }, headers);
  if (Number(request.headers.get('Content-Length') ?? 0) > SCALE_MAX_BODY) return json(413, { error: 'too large' }, headers);
  const text = await request.text();
  if (text.length > SCALE_MAX_BODY) return json(413, { error: 'too large' }, headers);
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return json(400, { error: 'bad json' }, headers);
  }
  return forward(url.pathname === '/scale' ? '/add' : '/ack', { method: 'POST', body: JSON.stringify(body) });
}

/** The owner's waiting scale readings: date -> { date, weightKg, bodyFatPct, at }. */
export class ScaleInbox {
  /** @param {any} state @param {any} env */
  constructor(state, env) {
    this.storage = state.storage;
    this.env = env;
  }

  /** @param {Request} request */
  async fetch(request) {
    const now = Date.now();
    const url = new URL(request.url);
    const inbox = pruneInbox((await this.storage.get('inbox')) ?? {}, now);
    if (url.pathname === '/list') {
      await this.storage.put('inbox', inbox);
      return json(200, { readings: Object.values(inbox).sort((a, b) => a.date.localeCompare(b.date)) });
    }
    const body = await request.json();
    try {
      if (url.pathname === '/add') {
        const stamps = ((await this.storage.get('stamps')) ?? []).filter((t) => now - t < 3600_000);
        if (stamps.length >= SCALE_RATE_PER_HOUR) return json(429, { error: 'slow down' });
        await this.storage.put('stamps', [...stamps, now]);
        const reading = checkScale(body, now);
        if (!sameReading(inbox[reading.date], reading)) inbox[reading.date] = reading;
        await this.storage.put('inbox', pruneInbox(inbox, now));
        return json(200, { ok: true, date: reading.date, weightKg: reading.weightKg, bodyFatPct: reading.bodyFatPct });
      }
      if (url.pathname === '/ack') {
        let removed = 0;
        for (const { date, at } of checkAck(body)) {
          if (inbox[date]?.at === at) {
            delete inbox[date];
            removed++;
          }
        }
        await this.storage.put('inbox', inbox);
        return json(200, { ok: true, removed });
      }
    } catch (e) {
      if (e instanceof BadRequest) return json(400, { error: e.message });
      throw e;
    }
    return json(404, { error: 'not found' });
  }
}
