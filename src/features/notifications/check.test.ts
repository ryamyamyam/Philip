import { describe, expect, it } from 'vitest';
import { healthSteps, NEEDS_WORKER_VERSION, runCheck, sendStep, workerFetch, type CheckDeps, type Reply, type Step } from './check';
import { SHORTCUT_NAME, shortcutUrl, startIphoneTimer } from './iphoneTimer';

const KEY = 'BKEY-public-0123456789abcdef';
const goodHealth: Reply = {
  kind: 'ok',
  status: 200,
  json: { version: NEEDS_WORKER_VERSION, origin: { received: 'https://a.github.io', allowed: 'https://a.github.io', match: true }, vapid: { publicStart: KEY.slice(0, 12), privateSet: true } },
};
const sub = { endpoint: 'https://web.push.apple.com/x', keys: { p256dh: 'p', auth: 'a' } };

describe('Story 28 notification check', () => {
  it('names each broken Worker link', () => {
    expect(healthSteps({ kind: 'network' }, KEY, true, 'h')).toEqual([{ id: 'reach', ok: false, fix: 'unreachable', vars: { host: 'h' } }]);
    expect(healthSteps({ kind: 'timeout' }, KEY, false, 'h')[0]?.fix).toBe('offline');
    // A deploy from before Story 28 has no /health.
    expect(healthSteps({ kind: 'http', status: 404, error: 'not found' }, KEY, true, 'h').at(-1)).toMatchObject({ id: 'version', ok: false, fix: 'oldWorker' });
    expect(healthSteps({ ...goodHealth, json: { ...(goodHealth as { json: object }).json, version: 27 } }, KEY, true, 'h').at(-1)?.fix).toBe('oldWorker');
    const wrongOrigin = { ...goodHealth, json: { ...(goodHealth as { json: object }).json, origin: { received: 'https://b.io', allowed: 'https://a.github.io', match: false } } };
    expect(healthSteps(wrongOrigin, KEY, true, 'h').at(-1)).toMatchObject({ fix: 'origin', vars: { app: 'https://b.io', allowed: 'https://a.github.io' } });
    expect(healthSteps(goodHealth, 'OTHER-KEY', true, 'h').at(-1)?.fix).toBe('keyMismatch');
    expect(healthSteps(goodHealth, KEY, true, 'h').every((s) => s.ok)).toBe(true);
  });

  it('reads the test send', () => {
    expect(sendStep({ kind: 'ok', status: 200, json: null }, true, 'h').ok).toBe(true);
    expect(sendStep({ kind: 'http', status: 429, error: null }, true, 'h').fix).toBe('rate');
    expect(sendStep({ kind: 'http', status: 503, error: null }, true, 'h').fix).toBe('serverError');
    expect(sendStep({ kind: 'http', status: 400, error: 'bad keys' }, true, 'h')).toMatchObject({ fix: 'refused', vars: { error: 'bad keys' } });
  });

  const deps = (over: Partial<CheckDeps> = {}): CheckDeps => ({
    configured: { url: 'https://w.workers.dev', vapidKey: KEY },
    installed: true,
    permission: 'granted',
    online: true,
    sub,
    lost: false,
    fetch: async (url) => (url.endsWith('/health') ? goodHealth : { kind: 'ok', status: 200, json: { ok: true } }),
    waitArrive: async () => true,
    title: 'T',
    body: 'B',
    now: () => 0,
    ...over,
  });

  it('runs the whole chain and stops at the first failure', async () => {
    const seen: Step[] = [];
    const all = await runCheck(deps(), (s) => seen.push(s));
    expect(all.map((s) => s.id)).toEqual(['setup', 'installed', 'permission', 'subscription', 'reach', 'version', 'origin', 'key', 'send', 'arrive']);
    expect(all.every((s) => s.ok)).toBe(true);
    expect(seen).toEqual(all);
    expect((await runCheck(deps({ configured: null }), () => {})).at(-1)?.fix).toBe('noConfig');
    expect((await runCheck(deps({ installed: false }), () => {})).at(-1)?.fix).toBe('notInstalled');
    expect((await runCheck(deps({ permission: 'denied' }), () => {})).at(-1)?.fix).toBe('denied');
    expect((await runCheck(deps({ sub: null }), () => {})).at(-1)?.fix).toBe('noSub');
    expect((await runCheck(deps({ lost: true }), () => {})).at(-1)?.fix).toBe('lostSub');
    expect((await runCheck(deps({ waitArrive: async () => false }), () => {})).at(-1)?.fix).toBe('notArrived');
    // The exact failure he saw ("Rest alerts need a connection."): now named.
    const r = await runCheck(deps({ fetch: async () => ({ kind: 'network' }) }), () => {});
    expect(r.at(-1)).toMatchObject({ id: 'reach', fix: 'unreachable', vars: { host: 'w.workers.dev' } });
  });

  it('workerFetch tells a timeout, a network failure and an HTTP error apart', async () => {
    const http = (async () => new Response(JSON.stringify({ error: 'nope' }), { status: 403 })) as unknown as typeof fetch;
    expect(await workerFetch('https://x', {}, 1000, http)).toEqual({ kind: 'http', status: 403, error: 'nope' });
    const down = (async () => {
      throw new TypeError('Load failed');
    }) as unknown as typeof fetch;
    expect(await workerFetch('https://x', {}, 1000, down)).toEqual({ kind: 'network' });
    const slow = ((_u: string, init: RequestInit) =>
      new Promise((_r, rej) => init.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))))) as unknown as typeof fetch;
    expect(await workerFetch('https://x', {}, 10, slow)).toEqual({ kind: 'timeout' });
  });

  it('iPhone timer opens the Philip Rest shortcut with the seconds', () => {
    expect(shortcutUrl(90)).toBe('shortcuts://run-shortcut?name=Philip%20Rest&input=text&text=90');
    const opened: string[] = [];
    expect(startIphoneTimer(0.2, SHORTCUT_NAME, (u) => opened.push(u))).toBe(true);
    expect(opened).toEqual(['shortcuts://run-shortcut?name=Philip%20Rest&input=text&text=1']);
    // Story 36 (OBS-909AD2): his own name for the shortcut.
    expect(shortcutUrl(60, '休息計時')).toBe('shortcuts://run-shortcut?name=%E4%BC%91%E6%81%AF%E8%A8%88%E6%99%82&input=text&text=60');
  });
});
