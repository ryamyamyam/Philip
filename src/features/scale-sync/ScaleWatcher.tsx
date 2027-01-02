import { useEffect } from 'react';
import { useToast } from '../../components/Toast';
import { fmtNum } from '../../lib/format';
import { ts } from './internal/i18n';
import { pullScale, type ScaleReading } from './pull';

/** Don't ask the Worker more than this often when the app flips in and out of view. */
const MIN_GAP_MS = 30_000;

/** The toast for what just came in: the newest reading, or a count when several waited. */
export function savedText(written: readonly ScaleReading[]): string | null {
  const newest = written.at(-1);
  if (!newest) return null;
  const kg = fmtNum(newest.weightKg);
  if (written.length > 1) return ts('savedMany', { n: written.length, kg });
  return newest.bodyFatPct != null ? ts('savedBf', { kg, bf: fmtNum(newest.bodyFatPct) }) : ts('saved', { kg });
}

/**
 * 0.42.6 (D-069): background only. Picks up waiting scale readings when the app opens and each time it
 * comes back into view (he weighs in, the Shortcut sends the reading, he switches to Philip).
 */
export default function ScaleWatcher() {
  const toast = useToast();
  useEffect(() => {
    let last = 0;
    let running = false;
    const run = async () => {
      if (running || document.visibilityState !== 'visible' || Date.now() - last < MIN_GAP_MS) return;
      running = true;
      last = Date.now();
      try {
        const r = await pullScale();
        const text = r.status === 'ok' ? savedText(r.written) : null;
        if (text) toast(text);
      } finally {
        running = false;
      }
    };
    void run();
    const onVisible = () => void run();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
    };
  }, [toast]);
  return null;
}
