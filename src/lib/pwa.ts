/** Service worker registration and persistent-storage request. */

/**
 * Story 29 (D-052, item 3; roadmap M3): a new worker waits instead of taking over on its own. `onWaiting`
 * gets `apply`, which tells it to take over and reloads the page once it controls it. The page decides when
 * (at once with no workout open, from the "New version ready" bar during one).
 */
export function registerServiceWorker(onWaiting?: (apply: () => void) => void): void {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  const register = () => {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then((reg) => {
        const announce = (sw: ServiceWorker | null) => {
          // Only an update: the first install has no controller and takes over without waiting.
          if (sw && navigator.serviceWorker.controller) onWaiting?.(() => applyUpdate(sw));
        };
        announce(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const sw = reg.installing;
          sw?.addEventListener('statechange', () => {
            if (sw.state === 'installed') announce(reg.waiting ?? sw);
          });
        });
        // A Home Screen app can stay open for days: look for a new version when it comes back to view.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') reg.update().catch(() => undefined);
        });
      })
      .catch(() => {
        /* offline support is best-effort */
      });
  };
  // boot() is async, so the load event may already have fired.
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}

let reloading = false;
function applyUpdate(sw: ServiceWorker): void {
  navigator.serviceWorker.addEventListener(
    'controllerchange',
    () => {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    },
    { once: true },
  );
  sw.postMessage({ type: 'SKIP_WAITING' });
}

/** Story 29: the waiting update, if any, for the "New version ready" bar. */
type UpdateListener = (apply: (() => void) | null) => void;
let pending: (() => void) | null = null;
const listeners = new Set<UpdateListener>();
export function setPendingUpdate(apply: () => void): void {
  pending = apply;
  listeners.forEach((l) => l(pending));
}
export function onPendingUpdate(listener: UpdateListener): () => void {
  listeners.add(listener);
  listener(pending);
  return () => listeners.delete(listener);
}

export type PersistState = 'granted' | 'denied' | 'unsupported';

/** Asks the browser not to evict our IndexedDB data under storage pressure. */
export async function requestPersistentStorage(): Promise<PersistState> {
  if (!navigator.storage?.persist) return 'unsupported';
  try {
    if (await navigator.storage.persisted()) return 'granted';
    return (await navigator.storage.persist()) ? 'granted' : 'denied';
  } catch {
    return 'unsupported';
  }
}

/** Story 8: how much this origin stores on the device (app cache + IndexedDB), in bytes. Null when unknown. */
export async function storageUsedBytes(): Promise<number | null> {
  try {
    const e = await navigator.storage?.estimate?.();
    return typeof e?.usage === 'number' ? e.usage : null;
  } catch {
    return null;
  }
}

/** Bytes → "0.9 MB" (one decimal, never "0.0"). */
export function formatMb(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb < 0.1 ? '< 0.1' : mb.toFixed(1);
}

export function isStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}
