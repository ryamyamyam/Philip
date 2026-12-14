import { describe, expect, it, vi } from 'vitest';
import { checkPush, type PushDeps } from './pushHealth';

const cfg = { url: 'https://w.example', vapidKey: 'BKEY_new' };
const stored = { endpoint: 'https://web.push.apple.com/old', keys: { p256dh: 'p', auth: 'a' } };
const live = (endpoint: string, serverKey: string | null = 'BKEY_new') => ({ endpoint, keys: { p256dh: 'p', auth: 'a' }, serverKey });
const deps = (o: Partial<PushDeps>): PushDeps => ({
  permission: () => 'granted',
  current: async () => null,
  subscribe: async () => null,
  unsubscribe: async () => {},
  ...o,
});

describe('Story 27 (OBS-7E4681): the push subscription is checked on every open', () => {
  it('ok when the phone still has the stored subscription', async () => {
    expect((await checkPush(cfg, stored, deps({ current: async () => live(stored.endpoint) }))).health).toBe('ok');
  });
  it('renews a subscription the phone dropped, and stores the new one', async () => {
    const r = await checkPush(cfg, stored, deps({ subscribe: async () => live('https://web.push.apple.com/new') }));
    expect(r).toEqual({ health: 'renewed', sub: { endpoint: 'https://web.push.apple.com/new', keys: { p256dh: 'p', auth: 'a' } } });
  });
  it('re-makes a subscription signed for an older Worker key', async () => {
    const unsubscribe = vi.fn(async () => {});
    const r = await checkPush(cfg, stored, deps({ current: async () => live(stored.endpoint, 'BKEY_old'), unsubscribe, subscribe: async () => live('https://web.push.apple.com/new') }));
    expect(unsubscribe).toHaveBeenCalled();
    expect(r.health).toBe('renewed');
  });
  it('blocked when iPhone settings deny it; lost when it cannot be renewed; off when alerts are off', async () => {
    expect((await checkPush(cfg, stored, deps({ permission: () => 'denied' }))).health).toBe('blocked');
    expect((await checkPush(cfg, stored, deps({ permission: () => 'default' }))).health).toBe('lost');
    expect((await checkPush(cfg, stored, deps({}))).health).toBe('lost');
    expect((await checkPush(cfg, null, deps({}))).health).toBe('off');
  });
});
