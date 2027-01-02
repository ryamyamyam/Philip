// 0.42.6 (D-069): scale readings from Apple Health. The owner's Omron scale writes weight and body fat %
// into Apple Health through the OMRON connect app. An iPhone Shortcut (run when OMRON connect is closed)
// reads the newest ones and POSTs them here; the app fetches them on open, writes them as weigh-ins and
// acknowledges them, and the acknowledged ones are deleted. Nothing else about him is stored.
import { BadRequest } from './timer.js';

/** Largest POST /scale body (one reading is well under 300 bytes). */
export const SCALE_MAX_BODY = 2048;
/** A reading the app never picks up is dropped after this long. */
export const SCALE_KEEP_MS = 30 * 24 * 3600_000;
/** At most this many days wait in the inbox (one reading per day: the newest wins). */
export const SCALE_MAX_DAYS = 60;
/** Shortcut posts an hour: far more than any real use, low enough that a leaked token can't flood it. */
export const SCALE_RATE_PER_HOUR = 30;

const KG_PER_LB = 0.45359237;
const WEIGHT_KG = { min: 20, max: 400 };
/** Matches BODY_FAT_RANGE in src/lib/targets.ts (what can be logged). */
const BODY_FAT = { min: 3, max: 60 };
const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})/;

/**
 * A number from whatever Shortcuts sends: 72.3, "72.3", "72.3 kg", "72,3", "16.4 %". Null when there's none.
 * @param {unknown} v
 */
export function toNumber(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const m = /-?\d+(?:[.,]\d+)?/.exec(v);
  return m ? Number(m[0].replace(',', '.')) : null;
}

/** "2027-01-02", or the date part of an ISO 8601 time the Shortcut formatted in the phone's own zone. */
function toYmd(v) {
  if (typeof v !== 'string') return null;
  const m = YMD_RE.exec(v.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

/**
 * When the scale measured it, from an ISO 8601 time with its offset ("2027-01-02T07:41:00-06:00").
 * Null for a bare date, or a time that can't be right (over 40 days old, or ahead of now).
 */
function toMeasuredAt(v, now) {
  if (typeof v !== 'string' || !/T\d{2}:\d{2}/.test(v)) return null;
  const t = Date.parse(v.trim());
  if (!Number.isFinite(t) || t > now + 5 * 60_000 || now - t > 40 * 24 * 3600_000) return null;
  return t;
}

/**
 * Checks one POST /scale body and returns the reading to keep.
 * Body: { date, weight, weightUnit?, bodyFat?, bodyFatDate? }. `date` is the weight sample's start as
 * the Shortcut formats it (ISO 8601 in the phone's own zone, so its first ten characters are his date);
 * a bare "2027-01-02" also works. With a time, `measuredAt` lets the app tell a reading from a later
 * weigh-in he typed himself.
 * - weight in kg, or in lb when `weightUnit` (or the weight text itself) says lb.
 * - bodyFat as a percent (16.4) or the fraction Health stores (0.164). Kept only when it is from the same
 *   day as the weight, so an old body fat reading never lands on a new weigh-in.
 * @param {any} body @param {number} now
 */
export function checkScale(body, now) {
  if (!body || typeof body !== 'object') throw new BadRequest('bad body');
  const date = toYmd(body.date);
  if (!date) throw new BadRequest('bad date');
  // A day ahead of UTC at most: the phone's own date can be a day past the Worker's.
  const latest = new Date(now + 36 * 3600_000).toISOString().slice(0, 10);
  if (date > latest) throw new BadRequest('date in the future');
  let kg = toNumber(body.weight);
  if (kg == null) throw new BadRequest('bad weight');
  const unit = `${typeof body.weightUnit === 'string' ? body.weightUnit : ''} ${typeof body.weight === 'string' ? body.weight : ''}`;
  if (/\b(?:lbs?|pounds?)\b|磅/i.test(unit)) kg *= KG_PER_LB;
  if (kg < WEIGHT_KG.min || kg > WEIGHT_KG.max) throw new BadRequest('weight out of range');
  /** @type {{date: string, weightKg: number, bodyFatPct: number | null, measuredAt: number | null, at: number}} */
  const reading = { date, weightKg: Math.round(kg * 10) / 10, bodyFatPct: null, measuredAt: toMeasuredAt(body.date, now), at: now };
  let bf = toNumber(body.bodyFat);
  if (bf != null && bf > 0 && bf < 1) bf *= 100;
  const bfDate = body.bodyFatDate == null || body.bodyFatDate === '' ? date : toYmd(body.bodyFatDate);
  if (bf != null && bfDate === date && bf >= BODY_FAT.min && bf <= BODY_FAT.max) reading.bodyFatPct = Math.round(bf * 10) / 10;
  return reading;
}

/**
 * The ack body from the app: [{ date, at }] for each reading it wrote. A reading is only deleted when
 * its `at` matches, so one that arrived while the app was writing the last one waits for the next open.
 * @param {any} body
 */
export function checkAck(body) {
  const list = body?.readings;
  if (!Array.isArray(list) || list.length > SCALE_MAX_DAYS) throw new BadRequest('bad ack');
  return list.map((r) => {
    const date = toYmd(r?.date);
    if (!date || typeof r?.at !== 'number') throw new BadRequest('bad ack');
    return { date, at: r.at };
  });
}

/**
 * The inbox itself: a plain object of date -> reading. Drops expired days and keeps the newest
 * SCALE_MAX_DAYS, so it can never grow past a few kilobytes.
 * @param {Record<string, any>} inbox @param {number} now
 */
export function pruneInbox(inbox, now) {
  const kept = Object.values(inbox ?? {})
    .filter((r) => r && typeof r.at === 'number' && now - r.at < SCALE_KEEP_MS)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, SCALE_MAX_DAYS);
  return Object.fromEntries(kept.map((r) => [r.date, r]));
}

/**
 * The Shortcut runs every time the scale app closes, so the same reading comes again and again. A repeat
 * keeps the first one's `at`, so it is not handed to the app as new.
 */
export function sameReading(a, b) {
  return !!a && !!b && a.date === b.date && a.weightKg === b.weightKg && a.bodyFatPct === b.bodyFatPct && a.measuredAt === b.measuredAt;
}
