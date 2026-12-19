import { describe, expect, it, vi } from 'vitest';
import { CHUNK_RELOAD_FLAG, reloadOnce, retryLoad } from './lazyRetry';

function memoryStore() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

describe('lazyRetry (Story 29, item 3)', () => {
  it('reloads once on a failed chunk, then lets the error through (no loop)', async () => {
    const store = memoryStore();
    const reload = vi.fn();
    const failing = () => Promise.reject(new Error('Failed to fetch dynamically imported module'));

    // First failure: one reload, the promise stays pending while the page reloads.
    let settled = false;
    void retryLoad(failing, store, reload).then(
      () => (settled = true),
      () => (settled = true),
    );
    await new Promise((r) => setTimeout(r, 0));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(settled).toBe(false);
    expect(store.getItem(CHUNK_RELOAD_FLAG)).toBe('1');

    // After the reload the chunk still fails: the error reaches the error boundary, no second reload.
    await expect(retryLoad(failing, store, reload)).rejects.toThrow('dynamically imported');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('a chunk that loads clears the flag, so a later deploy gets its own reload', async () => {
    const store = memoryStore();
    store.setItem(CHUNK_RELOAD_FLAG, '1');
    const mod = { default: () => null };
    await expect(retryLoad(() => Promise.resolve(mod), store)).resolves.toBe(mod);
    expect(store.getItem(CHUNK_RELOAD_FLAG)).toBeNull();
  });

  it('offline it does not reload (a reload could not fetch it either)', async () => {
    const reload = vi.fn();
    expect(reloadOnce(memoryStore(), reload, false)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it('a chunk cancelled because the page is leaving neither reloads nor errors (no double reload)', async () => {
    const store = memoryStore();
    const reload = vi.fn();
    let settled = false;
    void retryLoad(() => Promise.reject(new TypeError('Importing a module script failed.')), store, reload, () => true).then(
      () => (settled = true),
      () => (settled = true),
    );
    await new Promise((r) => setTimeout(r, 0));
    expect(reload).not.toHaveBeenCalled();
    expect(settled).toBe(false);
    // The one reload stays available for a real deploy.
    expect(store.getItem(CHUNK_RELOAD_FLAG)).toBeNull();
  });

  it('without storage it never reloads', async () => {
    const reload = vi.fn();
    await expect(retryLoad(() => Promise.reject(new Error('x')), null, reload)).rejects.toThrow('x');
    expect(reload).not.toHaveBeenCalled();
  });
});
