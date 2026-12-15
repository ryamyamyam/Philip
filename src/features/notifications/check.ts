/**
 * Story 28 (D-051): "Check notifications". The old test only said "Rest alerts need a connection." for
 * every failure of the PUT /timer call, so a Worker that was down, renamed, out of date, on the wrong
 * origin or holding another VAPID key all looked the same. This walks the chain one link at a time and
 * names the first broken one with its fix. The decisions are pure (tested); `runCheck` does the I/O.
 */
import type { PushConfig, StoredSubscription } from './restPush';

/** The Worker version this app expects (`push-worker/src/index.js#WORKER_VERSION`). */
export const NEEDS_WORKER_VERSION = 28;

export type Reply = { kind: 'ok'; status: number; json: unknown } | { kind: 'http'; status: number; error: string | null } | { kind: 'timeout' } | { kind: 'network' };

/** fetch with a timeout, telling apart a timeout, a network/CORS failure and an HTTP error. */
export async function workerFetch(url: string, init: RequestInit = {}, ms = 8000, f: typeof fetch = fetch): Promise<Reply> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await f(url, { ...init, signal: ctl.signal, cache: 'no-store' });
    let json: unknown = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }
    if (res.ok) return { kind: 'ok', status: res.status, json };
    const error = json && typeof json === 'object' && typeof (json as { error?: unknown }).error === 'string' ? (json as { error: string }).error : null;
    return { kind: 'http', status: res.status, error };
  } catch {
    return ctl.signal.aborted ? { kind: 'timeout' } : { kind: 'network' };
  } finally {
    clearTimeout(timer);
  }
}

export type StepId = 'setup' | 'installed' | 'permission' | 'subscription' | 'reach' | 'version' | 'origin' | 'key' | 'send' | 'arrive';
export type FixId =
  | 'noConfig'
  | 'notInstalled'
  | 'denied'
  | 'askAgain'
  | 'noSub'
  | 'lostSub'
  | 'offline'
  | 'timeout'
  | 'unreachable'
  | 'oldWorker'
  | 'badHealth'
  | 'origin'
  | 'keyMismatch'
  | 'noPrivate'
  | 'rate'
  | 'refused'
  | 'serverError'
  | 'notArrived';

export interface Step {
  id: StepId;
  ok: boolean;
  fix?: FixId;
  vars?: Record<string, string | number>;
}

export interface Health {
  version: number;
  origin: { received: string | null; allowed: string | null; match: boolean };
  vapid: { publicStart: string | null; privateSet: boolean };
}

function asHealth(json: unknown): Health | null {
  if (!json || typeof json !== 'object') return null;
  const j = json as Partial<Health>;
  if (typeof j.version !== 'number' || !j.origin || !j.vapid) return null;
  return j as Health;
}

const strip = (s: string) => s.replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

/** The Worker links (reach, version, origin, key) from GET /health. Stops at the first broken one. */
export function healthSteps(reply: Reply, vapidKey: string, online: boolean, host: string): Step[] {
  if (reply.kind === 'timeout') return [{ id: 'reach', ok: false, fix: online ? 'timeout' : 'offline', vars: { host } }];
  if (reply.kind === 'network') return [{ id: 'reach', ok: false, fix: online ? 'unreachable' : 'offline', vars: { host } }];
  // A deploy from before Story 28 has no /health: it answers 404 (or 403 for another origin, unreadable = network).
  if (reply.kind === 'http') return [{ id: 'reach', ok: true }, { id: 'version', ok: false, fix: reply.status === 404 ? 'oldWorker' : 'badHealth', vars: { status: reply.status } }];
  const h = asHealth(reply.json);
  if (!h) return [{ id: 'reach', ok: true }, { id: 'version', ok: false, fix: 'oldWorker', vars: { status: reply.status } }];
  const steps: Step[] = [{ id: 'reach', ok: true }];
  if (h.version < NEEDS_WORKER_VERSION) return [...steps, { id: 'version', ok: false, fix: 'oldWorker', vars: { status: h.version } }];
  steps.push({ id: 'version', ok: true, vars: { status: h.version } });
  if (!h.origin.match) return [...steps, { id: 'origin', ok: false, fix: 'origin', vars: { app: h.origin.received ?? '?', allowed: h.origin.allowed ?? '?' } }];
  steps.push({ id: 'origin', ok: true });
  if (!h.vapid.privateSet) return [...steps, { id: 'key', ok: false, fix: 'noPrivate' }];
  if (!h.vapid.publicStart || !strip(vapidKey).startsWith(strip(h.vapid.publicStart))) return [...steps, { id: 'key', ok: false, fix: 'keyMismatch' }];
  return [...steps, { id: 'key', ok: true }];
}

/** The test push (PUT /timer): sent, or why not. */
export function sendStep(reply: Reply, online: boolean, host: string): Step {
  if (reply.kind === 'ok') return { id: 'send', ok: true };
  if (reply.kind === 'timeout') return { id: 'send', ok: false, fix: online ? 'timeout' : 'offline', vars: { host } };
  if (reply.kind === 'network') return { id: 'send', ok: false, fix: online ? 'unreachable' : 'offline', vars: { host } };
  if (reply.status === 429) return { id: 'send', ok: false, fix: 'rate' };
  if (reply.status >= 500) return { id: 'send', ok: false, fix: 'serverError', vars: { status: reply.status } };
  return { id: 'send', ok: false, fix: 'refused', vars: { status: reply.status, error: reply.error ?? '' } };
}

export interface CheckDeps {
  configured: PushConfig | null;
  installed: boolean;
  permission: NotificationPermission | 'unsupported';
  online: boolean;
  /** The stored subscription after the Story 27 heal (null = none). `lost` = it could not be renewed. */
  sub: StoredSubscription | null;
  lost: boolean;
  fetch: (url: string, init?: RequestInit) => Promise<Reply>;
  /** Resolves true when the test push reaches this phone (service worker `push-seen`). */
  waitArrive: () => Promise<boolean>;
  title: string;
  body: string;
  now: () => number;
}

/** The whole chain, in order; `onStep` gets each link as it is checked. Stops at the first failure. */
export async function runCheck(d: CheckDeps, onStep: (s: Step) => void): Promise<Step[]> {
  const out: Step[] = [];
  const add = (s: Step) => {
    out.push(s);
    onStep(s);
    return s.ok;
  };
  if (!add(d.configured ? { id: 'setup', ok: true } : { id: 'setup', ok: false, fix: 'noConfig' })) return out;
  const cfg = d.configured as PushConfig;
  if (!add(d.installed ? { id: 'installed', ok: true } : { id: 'installed', ok: false, fix: 'notInstalled' })) return out;
  if (d.permission === 'unsupported') {
    // No Notification API: on an iPhone that means Safari, not the Home Screen app.
    add({ id: 'permission', ok: false, fix: 'notInstalled' });
    return out;
  }
  if (!add(d.permission === 'granted' ? { id: 'permission', ok: true } : { id: 'permission', ok: false, fix: d.permission === 'denied' ? 'denied' : 'askAgain' })) return out;
  if (!add(d.sub && !d.lost ? { id: 'subscription', ok: true } : { id: 'subscription', ok: false, fix: d.sub ? 'lostSub' : 'noSub' })) return out;
  const host = new URL(cfg.url).host;
  for (const s of healthSteps(await d.fetch(`${cfg.url}/health`), cfg.vapidKey, d.online, host)) if (!add(s)) return out;
  const put = await d.fetch(`${cfg.url}/timer`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subscription: d.sub, fireAt: d.now() + 4000, title: d.title, body: d.body }),
  });
  if (!add(sendStep(put, d.online, host))) return out;
  add((await d.waitArrive()) ? { id: 'arrive', ok: true } : { id: 'arrive', ok: false, fix: 'notArrived' });
  return out;
}
