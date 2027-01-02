/** 0.42.6 (D-069): scale readings from the Worker's inbox become weigh-ins, and are acknowledged. */
import { describe, expect, it } from 'vitest';
import { logWeight } from '../../db/repo';
import { freshDb } from '../../test/helpers';
import { pullScale, SCALE_SYNC_KEY, validReading, type ScaleReading } from './pull';
import { savedText } from './ScaleWatcher';

const BASE = 'https://philip-push.example.workers.dev';

function worker(readings: unknown[], status = 200) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    if (url.endsWith('/scale/ack')) return new Response('{"ok":true}', { status: 200 });
    return new Response(JSON.stringify({ readings }), { status });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

const reading = (over: Partial<ScaleReading> = {}): ScaleReading => ({ date: '2027-01-02', weightKg: 72.3, bodyFatPct: 16.4, at: Date.now(), ...over });

describe('pullScale', () => {
  it('is quiet until paired', async () => {
    const database = await freshDb();
    const { calls, fetchImpl } = worker([]);
    expect(await pullScale({ database, fetchImpl, url: BASE, token: null })).toEqual({ status: 'notPaired' });
    expect(calls).toEqual([]);
  });

  it('writes a reading as the day’s weigh-in with its body fat from the scale, then acknowledges it', async () => {
    const database = await freshDb();
    const r = reading();
    const { calls, fetchImpl } = worker([r]);
    const out = await pullScale({ database, fetchImpl, url: BASE, token: 'tok', today: '2027-01-02' });
    expect(out).toEqual({ status: 'ok', written: [r] });
    const entry = await database.weightEntries.get('2027-01-02');
    expect(entry).toMatchObject({ weightKg: 72.3, bodyFatPct: 16.4, bodyFatSource: 'scale' });
    expect(calls[0]?.init.headers).toMatchObject({ Authorization: 'Bearer tok' });
    expect(calls[1]?.url).toBe(`${BASE}/scale/ack`);
    expect(JSON.parse(String(calls[1]?.init.body))).toEqual({ readings: [{ date: r.date, at: r.at }] });
    expect((await database.meta.get(SCALE_SYNC_KEY))?.value).toMatchObject({ date: '2027-01-02', weightKg: 72.3 });
  });

  it('keeps a weigh-in he logged after the reading arrived, but still clears the reading', async () => {
    const database = await freshDb();
    const r = reading({ at: Date.now() - 60_000 });
    await logWeight('2027-01-02', 71.9, database);
    const { calls, fetchImpl } = worker([r]);
    const out = await pullScale({ database, fetchImpl, url: BASE, token: 'tok', today: '2027-01-02' });
    expect(out).toEqual({ status: 'ok', written: [] });
    expect((await database.weightEntries.get('2027-01-02'))?.weightKg).toBe(71.9);
    expect(calls).toHaveLength(2);
  });

  it('a repeat of a reading already saved, or one measured before his own weigh-in, changes nothing', async () => {
    const database = await freshDb();
    const measuredAt = Date.now() - 3600_000;
    await logWeight('2027-01-02', 71.9, database);
    const { fetchImpl } = worker([reading({ measuredAt, at: Date.now() + 1000 })]);
    const out = await pullScale({ database, fetchImpl, url: BASE, token: 'tok', today: '2027-01-02' });
    expect(out).toEqual({ status: 'ok', written: [] });
    expect((await database.weightEntries.get('2027-01-02'))?.weightKg).toBe(71.9);
  });

  it('a reading without body fat keeps the day’s earlier body fat; a day ahead waits; junk is skipped', async () => {
    const database = await freshDb();
    await logWeight('2027-01-01', 72.8, database, { bodyFatPct: 16.6, bodyFatSource: 'scale' });
    const later = Date.now() + 1000;
    const { calls, fetchImpl } = worker([reading({ date: '2027-01-01', bodyFatPct: null, at: later }), reading({ date: '2027-01-03' }), { date: 'x', weightKg: 1 }]);
    const out = await pullScale({ database, fetchImpl, url: BASE, token: 'tok', today: '2027-01-02' });
    expect(out.status === 'ok' && out.written.map((w) => w.date)).toEqual(['2027-01-01']);
    expect(await database.weightEntries.get('2027-01-01')).toMatchObject({ weightKg: 72.3, bodyFatPct: 16.6 });
    expect(JSON.parse(String(calls[1]?.init.body)).readings.map((x: { date: string }) => x.date)).toEqual(['2027-01-01']);
  });

  it('says when the Worker is old, refuses the token or cannot be reached', async () => {
    const database = await freshDb();
    expect((await pullScale({ database, fetchImpl: worker([], 503).fetchImpl, url: BASE, token: 'tok' })).status).toBe('oldWorker');
    expect((await pullScale({ database, fetchImpl: worker([], 401).fetchImpl, url: BASE, token: 'tok' })).status).toBe('unauthorized');
    const offline = (async () => {
      throw new TypeError('offline');
    }) as unknown as typeof fetch;
    expect((await pullScale({ database, fetchImpl: offline, url: BASE, token: 'tok' })).status).toBe('network');
  });
});

describe('scale text', () => {
  it('checks readings and words the toast with numbers only', () => {
    expect(validReading(reading())).toBe(true);
    expect(validReading(reading({ bodyFatPct: 90 }))).toBe(false);
    expect(validReading({ ...reading(), at: 'now' })).toBe(false);
    expect(savedText([])).toBeNull();
    expect(savedText([reading()])).toContain('72.3 kg');
    expect(savedText([reading()])).toContain('16.4 %');
    expect(savedText([reading({ bodyFatPct: null })])).not.toContain('body fat');
    expect(savedText([reading({ date: '2027-01-01' }), reading()])).toMatch(/^2 scale readings/);
  });
});
