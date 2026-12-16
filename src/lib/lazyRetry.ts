/**
 * Story 29 (D-052, item 3): lazy screens that survive a deploy. After a deploy an open page can ask for
 * chunk names that no longer exist. The first failed import reloads the page once (a fresh page asks for
 * the new names); if the flag is already set, the error goes to the nearest ErrorBoundary instead of a loop.
 * The flag is cleared by the next chunk that loads, so a later deploy gets its own reload.
 */
import { lazy, type LazyExoticComponent } from 'react';

export const CHUNK_RELOAD_FLAG = 'philip-chunk-reload';

interface FlagStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function session(): FlagStore | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}

/** True when this failure should reload the page (first time); false when it already did (show the error). */
export function reloadOnce(store: FlagStore | null = session(), reload: () => void = () => window.location.reload(), online: boolean = typeof navigator === 'undefined' || navigator.onLine !== false): boolean {
  // Offline, a reload can't fetch it either (a screen not opened online yet, D-052): show the boundary.
  if (!store || !online) return false;
  try {
    if (store.getItem(CHUNK_RELOAD_FLAG)) return false;
    store.setItem(CHUNK_RELOAD_FLAG, '1');
  } catch {
    return false;
  }
  reload();
  return true;
}

export function clearChunkReload(store: FlagStore | null = session()): void {
  try {
    store?.removeItem(CHUNK_RELOAD_FLAG);
  } catch {
    /* storage unavailable: nothing to clear */
  }
}

/** Wraps a dynamic import: clears the flag on success, reloads once on failure. Exported for tests. */
export function retryLoad<T>(load: () => Promise<T>, store: FlagStore | null = session(), reload?: () => void): Promise<T> {
  return load().then(
    (mod) => {
      clearChunkReload(store);
      return mod;
    },
    (err: unknown) => {
      // The page is reloading: never settle, so nothing renders an error in the meantime.
      if (reloadOnce(store, reload)) return new Promise<T>(() => undefined);
      throw err;
    },
  );
}

/** Whatever React.lazy accepts as a component (read from React's own signature, so no `any` here). */
type LazyComponent = Parameters<typeof lazy>[0] extends () => Promise<{ default: infer C }> ? C : never;

/** React.lazy with one reload on a failed chunk. `T` is the component itself, as React.lazy types it. */
export function lazyRetry<T extends LazyComponent>(load: () => Promise<{ default: T }>): LazyExoticComponent<T> {
  return lazy(() => retryLoad(load));
}
