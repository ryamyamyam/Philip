/**
 * 0.42.6 (D-069): scale readings from Apple Health, picked up from the Worker's scale inbox.
 *
 * The scale (an Omron body composition monitor) syncs to its own app, which writes weight and body fat
 * into Apple Health. A web app can't read Apple Health, so an iPhone Shortcut does: it runs when the
 * scale app is closed and posts the newest reading to POST /scale on the owner's Worker. Here the app
 * fetches what is waiting, writes each day as a weigh-in through logWeight (so charts, the trend and the
 * goal checks see it like any other), and acknowledges it, which deletes it on the Worker.
 *
 * A day he weighed in on by hand after the scale measured stays his: the newer of the two wins. The
 * Shortcut sends the same newest reading each time the scale app closes, so this is also what keeps a
 * repeat from undoing a correction he typed in Philip.
 */
import { db, type PhilipDB } from '../../db/db';
import { logWeight } from '../../db/repo';
import type { YMD } from '../../db/types';
import { todayYmd } from '../../lib/date';
import { BODY_FAT_RANGE } from '../../lib/targets';
import { cloudToken, cloudUrl } from '../../services/coachCloud';

/** Receipt of the newest reading written, for the Settings line. */
export const SCALE_SYNC_KEY = 'scaleSync';
const TIMEOUT_MS = 15_000;
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface ScaleReading {
  date: YMD;
  weightKg: number;
  bodyFatPct: number | null;
  /** When the scale measured it (ms), from Apple Health's sample time; null when the Shortcut sent a bare date. */
  measuredAt?: number | null;
  /** When the Worker received it (ms). Sent back in the ack, so a newer one is never deleted by mistake. */
  at: number;
}

export interface ScaleStamp {
  at: number;
  date: YMD;
  weightKg: number;
  bodyFatPct: number | null;
}

export type PullResult =
  | { status: 'ok'; written: ScaleReading[] }
  | { status: 'notPaired' | 'oldWorker' | 'unauthorized' | 'network' };

type FetchLike = typeof fetch;

interface Opts {
  database?: PhilipDB;
  fetchImpl?: FetchLike;
  url?: string | null;
  token?: string | null;
  today?: YMD;
}

/** Only readings that make sense are written; anything else is left on the Worker to expire. */
export function validReading(r: unknown): r is ScaleReading {
  if (!r || typeof r !== 'object') return false;
  const o = r as Record<string, unknown>;
  if (typeof o.date !== 'string' || !YMD_RE.test(o.date)) return false;
  if (typeof o.weightKg !== 'number' || !(o.weightKg >= 20 && o.weightKg <= 400)) return false;
  if (typeof o.at !== 'number') return false;
  if (o.measuredAt != null && typeof o.measuredAt !== 'number') return false;
  const bf = o.bodyFatPct;
  return bf === null || (typeof bf === 'number' && bf >= BODY_FAT_RANGE.min && bf <= BODY_FAT_RANGE.max);
}

async function request(url: string, path: string, token: string, init: RequestInit, f: FetchLike): Promise<Response> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    return await f(`${url}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      signal: ctl.signal,
      referrerPolicy: 'no-referrer',
    });
  } finally {
    clearTimeout(timer);
  }
}

/** Fetches, writes and acknowledges the waiting readings. Never throws. */
export async function pullScale(opts: Opts = {}): Promise<PullResult> {
  const database = opts.database ?? db;
  const url = opts.url !== undefined ? opts.url : cloudUrl();
  const token = opts.token !== undefined ? opts.token : await cloudToken(database);
  if (!url || !token) return { status: 'notPaired' };
  const f = opts.fetchImpl ?? fetch;
  const today = opts.today ?? todayYmd();
  let readings: unknown[];
  try {
    const res = await request(url, '/scale', token, { method: 'GET' }, f);
    if (res.status === 401 || res.status === 403) return { status: 'unauthorized' };
    if (res.status === 404 || res.status === 503) return { status: 'oldWorker' };
    if (!res.ok) return { status: 'network' };
    const body = (await res.json()) as { readings?: unknown };
    readings = Array.isArray(body.readings) ? body.readings : [];
  } catch {
    return { status: 'network' };
  }

  const written: ScaleReading[] = [];
  const handled: { date: YMD; at: number }[] = [];
  const ok = readings.filter(validReading).sort((a, b) => a.date.localeCompare(b.date));
  for (const r of ok) {
    // The phone's date can be a day behind the Worker's clock; a reading for "tomorrow" waits.
    if (r.date > today) continue;
    const own = await database.weightEntries.get(r.date);
    const when = r.measuredAt ?? r.at;
    if (!own || own.updatedAt < when) {
      await logWeight(r.date, r.weightKg, database, r.bodyFatPct != null ? { bodyFatPct: r.bodyFatPct, bodyFatSource: 'scale' } : {});
      written.push(r);
    }
    handled.push({ date: r.date, at: r.at });
  }
  const newest = written.at(-1);
  if (newest) {
    const stamp: ScaleStamp = { at: Date.now(), date: newest.date, weightKg: newest.weightKg, bodyFatPct: newest.bodyFatPct };
    await database.meta.put({ key: SCALE_SYNC_KEY, value: stamp });
  }
  if (handled.length) {
    // The weigh-ins are saved either way; a failed ack only means the same readings come again next
    // time, and the newer-wins rule above makes that harmless.
    try {
      await request(url, '/scale/ack', token, { method: 'POST', body: JSON.stringify({ readings: handled }) }, f);
    } catch {
      /* next open */
    }
  }
  return { status: 'ok', written };
}
