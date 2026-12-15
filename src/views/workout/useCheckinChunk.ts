import { useEffect, useState } from 'react';

/** Story 27: the lazy Story 27 module for the session screen (D-030 / workout chunk budget). */
export type CheckinChunk = typeof import('./checkinChunk');
let cached: CheckinChunk | null = null;
export const loadCheckinChunk = (): Promise<CheckinChunk> =>
  import('./checkinChunk').then((m) => {
    cached = m;
    return m;
  });
/** The module once loaded (null on the very first render; the card re-renders when it arrives). */
export function useCheckinChunk(): CheckinChunk | null {
  const [m, setM] = useState<CheckinChunk | null>(cached);
  useEffect(() => {
    if (!m) void loadCheckinChunk().then(setM);
  }, [m]);
  return m;
}
