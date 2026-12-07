// Story 23 (D-046 addendum): reminders. Pure, tested. The app sends its settings and Philip's lines; the
// Reminders Durable Object (index.js) keeps them with which meals were logged and when the last set
// was ticked, and sends one push per due reminder. Stores no food or lift data: only "breakfast was
// logged on 2026-12-06" and a time.
import { BadRequest, checkSubscription, MAX_TEXT } from './timer.js';

export const MEALS = ['breakfast', 'lunch', 'dinner'];
/** The second, pushier reminder comes this long after the first (owner: one hour). */
export const NAG_MS = 60 * 60 * 1000;
/** "Workout still open" after this long without a ticked set (owner, 2026-12-06: 30 min). */
export const WORKOUT_IDLE_MS = 30 * 60 * 1000;
/** A reminder found this late (the Worker was asleep or busy) is skipped rather than sent late. */
export const LATE_MS = 20 * 60 * 1000;

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
const YMD = /^\d{4}-\d{2}-\d{2}$/;

const text = (v, fallback) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, MAX_TEXT) : fallback);
const line = (v, path) => {
  if (!v || typeof v !== 'object') throw new BadRequest(`${path} missing`);
  return { title: text(v.title, 'Philip'), body: text(v.body, '') };
};

/** A valid IANA time zone (the Worker's Intl knows it), else BadRequest. */
export function checkTz(tz) {
  if (typeof tz !== 'string' || tz.length > 64) throw new BadRequest('bad tz');
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(0);
  } catch {
    throw new BadRequest('bad tz');
  }
  return tz;
}

/**
 * PUT /reminders: the device's settings and the lines to send (in Philip's voice, from the app's
 * string packs). Meals off or workout off simply never fire.
 */
export function checkConfig(body) {
  if (!body || typeof body !== 'object') throw new BadRequest('body missing');
  const b = /** @type {any} */ (body);
  const subscription = checkSubscription(b.subscription);
  const tz = checkTz(b.tz);
  const m = b.meals ?? {};
  const times = {};
  const lines = {};
  for (const meal of MEALS) {
    const t = m.times?.[meal];
    if (typeof t !== 'string' || !HHMM.test(t)) throw new BadRequest(`bad time for ${meal}`);
    times[meal] = t;
    lines[meal] = { first: line(m.lines?.[meal]?.first, `${meal}.first`), nag: line(m.lines?.[meal]?.nag, `${meal}.nag`) };
  }
  return {
    subscription,
    tz,
    silent: b.silent === true,
    meals: { on: m.on === true, nag: m.nag !== false, times, lines },
    workout: { on: b.workout?.on === true, line: line(b.workout?.line ?? {}, 'workout') },
  };
}

/** Local date and clock time of an instant in a time zone. */
export function zoned(ms, tz) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(ms)
      .map((p) => [p.type, p.value]),
  );
  return { ymd: `${parts.year}-${parts.month}-${parts.day}`, hhmm: `${parts.hour}:${parts.minute}` };
}

/** The instant a local date and clock time happen in a time zone (DST-safe for normal times). */
export function atLocal(ymd, hhmm, tz) {
  const [y, mo, d] = ymd.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  let t = wall;
  for (let i = 0; i < 3; i++) {
    const z = zoned(t, tz);
    const [zy, zmo, zd] = z.ymd.split('-').map(Number);
    const [zh, zmi] = z.hhmm.split(':').map(Number);
    const seen = Date.UTC(zy, zmo - 1, zd, zh, zmi);
    if (seen === wall) return t;
    t += wall - seen;
  }
  return t;
}

const addDay = (ymd, n) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

/** Meal reminders around now (yesterday, today, tomorrow in his time zone), each {at, date, meal, kind}. */
export function mealEvents(config, now) {
  if (!config.meals.on) return [];
  const today = zoned(now, config.tz).ymd;
  const out = [];
  for (const date of [addDay(today, -1), today, addDay(today, 1)]) {
    for (const meal of MEALS) {
      const at = atLocal(date, config.meals.times[meal], config.tz);
      out.push({ at, date, meal, kind: 'first' });
      if (config.meals.nag) out.push({ at: at + NAG_MS, date, meal, kind: 'nag' });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

export const eventKey = (e) => `${e.date}|${e.meal}|${e.kind}`;

/**
 * What to send now and when to wake next. `logged` = {date: meal[]}; `sent` = event keys already sent;
 * `workoutAt` = when the "still open" reminder is due (null = none).
 */
export function due(config, state, now) {
  const logged = state.logged ?? {};
  const sent = new Set(state.sent ?? []);
  const send = [];
  let next = null;
  const wake = (t) => (next = next === null ? t : Math.min(next, t));
  for (const e of mealEvents(config, now)) {
    if (sent.has(eventKey(e)) || (logged[e.date] ?? []).includes(e.meal)) continue;
    if (e.at > now) {
      wake(e.at);
      continue;
    }
    if (now - e.at <= LATE_MS) send.push({ key: eventKey(e), ...config.meals.lines[e.meal][e.kind], tag: `meal-${e.meal}`, url: './#/meals' });
  }
  const w = state.workoutAt ?? null;
  if (w !== null && config.workout.on) {
    if (w <= now) send.push({ key: 'workout', ...config.workout.line, tag: 'workout', url: './#/workout' });
    else wake(w);
  }
  return { send, next };
}

/** POST /reminders/meal {endpoint, date, meal}: a meal was logged. */
export function checkMeal(body) {
  const b = /** @type {any} */ (body ?? {});
  if (typeof b.date !== 'string' || !YMD.test(b.date)) throw new BadRequest('bad date');
  if (!MEALS.includes(b.meal)) throw new BadRequest('bad meal');
  return { date: b.date, meal: b.meal };
}

/** PUT /reminders/workout {endpoint, lastSetAt}: the last ticked set (null = workout over). */
export function checkWorkout(body, now) {
  const b = /** @type {any} */ (body ?? {});
  if (b.lastSetAt === null) return null;
  if (typeof b.lastSetAt !== 'number' || !Number.isFinite(b.lastSetAt) || b.lastSetAt > now + 60_000 || b.lastSetAt < now - 6 * 3600_000) throw new BadRequest('bad lastSetAt');
  return b.lastSetAt + WORKOUT_IDLE_MS;
}

/** Keeps the logged map and the sent list small: only the last few days. */
export function prune(state, now, tz) {
  const keep = new Set([-2, -1, 0, 1].map((n) => addDay(zoned(now, tz).ymd, n)));
  const logged = Object.fromEntries(Object.entries(state.logged ?? {}).filter(([d]) => keep.has(d)));
  const sent = (state.sent ?? []).filter((k) => k === 'workout' || keep.has(k.slice(0, 10)));
  return { ...state, logged, sent };
}
