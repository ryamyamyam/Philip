/**
 * Story 29 (D-052, item 12): the Screen Wake Lock, so the phone doesn't lock during rests. Feature-detected;
 * every error is swallowed (no API, low battery mode, page hidden). The lock drops when the page is hidden,
 * so it is asked for again when the page comes back to view.
 */
interface Sentinel {
  release(): Promise<void>;
}
interface WakeLockApi {
  request(type: 'screen'): Promise<Sentinel>;
}

export interface WakeLockEnv {
  navigator: { wakeLock?: WakeLockApi };
  document: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;
}

/** Holds the screen on until the returned function is called. A no-op where the API is missing. */
export function holdScreenOn(env: WakeLockEnv = { navigator: navigator as WakeLockEnv['navigator'], document }): () => void {
  const api = env.navigator.wakeLock;
  if (!api) return () => undefined;
  let sentinel: Sentinel | null = null;
  let stopped = false;
  const request = () => {
    if (stopped || env.document.visibilityState !== 'visible') return;
    api
      .request('screen')
      .then((s) => {
        if (stopped) void s.release().catch(() => undefined);
        else sentinel = s;
      })
      .catch(() => undefined);
  };
  const onVisible = () => {
    if (env.document.visibilityState === 'visible') request();
  };
  request();
  env.document.addEventListener('visibilitychange', onVisible);
  return () => {
    stopped = true;
    env.document.removeEventListener('visibilitychange', onVisible);
    const s = sentinel;
    sentinel = null;
    if (s) void s.release().catch(() => undefined);
  };
}
