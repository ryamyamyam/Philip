/**
 * Story 27 (OBS-7E4681): "Not getting notifications even though all settings are on". The app kept the
 * push subscription it made once and never looked again. iOS can drop or replace a web app's
 * subscription (an iOS update, Safari revoking a push that showed nothing, a new VAPID key on the
 * Worker); the Worker then gets 404/410 and stops, while Settings still says "on" and every app open
 * re-sent the dead subscription. Now each app open (and Settings) checks the live subscription against
 * the stored one and renews it when it can, so reminders and rest alerts reach the phone again.
 */
import type { PushConfig, StoredSubscription } from './restPush';

export type PushHealth =
  /** Live subscription matches what the Worker has. */
  | 'ok'
  /** The phone had a new (or no) subscription; renewed and stored. The Worker gets it on resync. */
  | 'renewed'
  /** Notifications are not allowed for Philip (iPhone Settings). */
  | 'blocked'
  /** The subscription is gone and could not be renewed without a tap. */
  | 'lost'
  /** Alerts are off in Philip, or this device can't do push. */
  | 'off';

interface LiveSub {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  /** The VAPID key it was made with, base64url (null when the browser doesn't say). */
  serverKey: string | null;
}

export interface PushDeps {
  permission: () => NotificationPermission | 'unsupported';
  current: () => Promise<LiveSub | null>;
  subscribe: (vapidKey: string) => Promise<LiveSub | null>;
  unsubscribe: () => Promise<void>;
}

const strip = (s: string) => s.replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

/** Pure decision with the browser passed in (tested). */
export async function checkPush(cfg: PushConfig | null, stored: StoredSubscription | null, deps: PushDeps): Promise<{ health: PushHealth; sub: StoredSubscription | null }> {
  if (!cfg || !stored) return { health: 'off', sub: stored };
  const perm = deps.permission();
  if (perm === 'unsupported') return { health: 'off', sub: stored };
  if (perm === 'denied') return { health: 'blocked', sub: stored };
  // Not decided any more (iOS can reset it): only a tap can ask again, so Reconnect.
  if (perm !== 'granted') return { health: 'lost', sub: stored };
  try {
    let live = await deps.current();
    // Made with an older VAPID key: Apple refuses every push signed with the new one.
    if (live && live.serverKey && strip(live.serverKey) !== strip(cfg.vapidKey)) {
      await deps.unsubscribe();
      live = null;
    }
    if (!live) live = await deps.subscribe(cfg.vapidKey);
    if (!live) return { health: 'lost', sub: stored };
    const sub = { endpoint: live.endpoint, keys: live.keys };
    const same = sub.endpoint === stored.endpoint && sub.keys.p256dh === stored.keys.p256dh && sub.keys.auth === stored.keys.auth;
    return { health: same ? 'ok' : 'renewed', sub };
  } catch {
    return { health: 'lost', sub: stored };
  }
}

const b64url = (buf: ArrayBuffer | null | undefined): string | null => {
  if (!buf) return null;
  let s = '';
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return strip(btoa(s));
};

function toLive(sub: PushSubscription | null): LiveSub | null {
  if (!sub) return null;
  const j = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  if (!j.endpoint || !j.keys?.p256dh || !j.keys.auth) return null;
  return { endpoint: j.endpoint, keys: { p256dh: j.keys.p256dh, auth: j.keys.auth }, serverKey: b64url(sub.options?.applicationServerKey) };
}

function bytes(s: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** The real browser. */
export const browserPush: PushDeps = {
  permission: () => (typeof Notification === 'undefined' || !('serviceWorker' in navigator) ? 'unsupported' : Notification.permission),
  current: async () => toLive(await (await navigator.serviceWorker.ready).pushManager.getSubscription()),
  subscribe: async (key) => {
    try {
      const reg = await navigator.serviceWorker.ready;
      return toLive(await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }));
    } catch {
      return null;
    }
  },
  unsubscribe: async () => {
    await (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe();
  },
};
