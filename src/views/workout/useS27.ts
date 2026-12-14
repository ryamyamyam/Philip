import { useEffect, useState } from 'react';

/** Story 27: the lazy Story 27 module for the session screen (D-030 / workout chunk budget). */
export type S27 = typeof import('./story27');
let cached: S27 | null = null;
export const loadS27 = (): Promise<S27> =>
  import('./story27').then((m) => {
    cached = m;
    return m;
  });
/** The module once loaded (null on the very first render; the card re-renders when it arrives). */
export function useS27(): S27 | null {
  const [m, setM] = useState<S27 | null>(cached);
  useEffect(() => {
    if (!m) void loadS27().then(setM);
  }, [m]);
  return m;
}
