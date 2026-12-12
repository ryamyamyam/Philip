import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { todayYmd } from '../lib/date';

/**
 * Story 26 (PB-2.4): keeps this week's calorie-check offer current. Runs on open, when the app comes
 * back into view, and when weigh-ins, food or plans change (2 s after, so it never competes with the
 * first taps). The check itself loads lazily.
 */
export function useCalibrationRefresh(): void {
  const sig = useLiveQuery(async () => `${await db.weightEntries.count()}|${await db.targetPlans.count()}|${await db.foodEntries.count()}`, []);
  useEffect(() => {
    if (sig === undefined) return;
    const run = () => void import('../db/calibrateRepo').then((m) => m.refreshCalibration(todayYmd()));
    const onVis = () => document.visibilityState === 'visible' && run();
    // After the app has settled, so the check never competes with his first taps.
    const timer = window.setTimeout(run, 2000);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [sig]);
}
