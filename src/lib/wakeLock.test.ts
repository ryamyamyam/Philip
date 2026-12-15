import { describe, expect, it, vi } from 'vitest';
import { holdScreenOn, type WakeLockEnv } from './wakeLock';

function doc(state: DocumentVisibilityState = 'visible') {
  const listeners = new Set<() => void>();
  const d = {
    visibilityState: state,
    addEventListener: (_: string, l: () => void) => void listeners.add(l),
    removeEventListener: (_: string, l: () => void) => void listeners.delete(l),
    fire: () => listeners.forEach((l) => l()),
    listeners,
  };
  return d;
}
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('wake lock (Story 29, item 12)', () => {
  it('does nothing, and throws nothing, where the API is missing', () => {
    const d = doc();
    const stop = holdScreenOn({ navigator: {}, document: d } as unknown as WakeLockEnv);
    expect(() => stop()).not.toThrow();
    expect(d.listeners.size).toBe(0);
  });

  it('asks for the lock, asks again on return to view, releases on stop', async () => {
    const release = vi.fn(() => Promise.resolve());
    const request = vi.fn(() => Promise.resolve({ release }));
    const d = doc();
    const stop = holdScreenOn({ navigator: { wakeLock: { request } }, document: d } as unknown as WakeLockEnv);
    await tick();
    expect(request).toHaveBeenCalledWith('screen');
    d.fire();
    await tick();
    expect(request).toHaveBeenCalledTimes(2);
    stop();
    expect(release).toHaveBeenCalled();
    expect(d.listeners.size).toBe(0);
  });

  it('swallows a refused request', async () => {
    const request = vi.fn(() => Promise.reject(new DOMException('denied', 'NotAllowedError')));
    const d = doc();
    const stop = holdScreenOn({ navigator: { wakeLock: { request } }, document: d } as unknown as WakeLockEnv);
    await tick();
    expect(() => stop()).not.toThrow();
  });

  it('does not ask while the page is hidden', async () => {
    const request = vi.fn(() => Promise.resolve({ release: () => Promise.resolve() }));
    holdScreenOn({ navigator: { wakeLock: { request } }, document: doc('hidden') } as unknown as WakeLockEnv);
    await tick();
    expect(request).not.toHaveBeenCalled();
  });
});
