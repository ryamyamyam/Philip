/**
 * Story 28 (D-051): "Extra features". Owner feedback: the app looked overwhelming at the gym, so the
 * extras are hidden until switched on in Settings › App › Extra features. Off only hides the screens
 * and buttons: data, history and the engine's defaults stay as they are, and switching back on shows
 * everything again. Device setting (meta `extras`, not in backups). All off by default (owner's choice).
 */
import { useMeta } from '../../hooks/useData';

export const EXTRAS_KEY = 'extras';

export const EXTRA_IDS = ['strengthBoard', 'gyms', 'planTools', 'measurements', 'calibration', 'diagnostics'] as const;
export type ExtraId = (typeof EXTRA_IDS)[number];
export type Extras = Record<ExtraId, boolean>;

export const DEFAULT_EXTRAS: Extras = { strengthBoard: false, gyms: false, planTools: false, measurements: false, calibration: false, diagnostics: false };

export const readExtras = (stored: Partial<Extras> | null | undefined): Extras => ({ ...DEFAULT_EXTRAS, ...(stored ?? {}) });

/** The switches as they stand (defaults while the meta row loads or is absent). */
export function useExtras(): Extras {
  return readExtras(useMeta<Partial<Extras>>(EXTRAS_KEY));
}

/**
 * The switches and whether they have actually been read, from one read of the row.
 *
 * `useExtras` alone cannot say: it answers "all off" both for a user who has switched nothing on and for
 * the moment before the row arrives, and a caller that acts on the difference takes the wrong branch.
 * Story 37 found this on the machine button, which silently flagged "different machine today" instead of
 * opening the picker when tapped in that window.
 *
 * Both values come from the same `useMeta` on purpose. Two reads of the same key are two live queries
 * that settle on their own schedule, so `ready` could turn true a render before `extras` caught up —
 * which is the very gap this is here to close.
 */
export function useExtrasState(): { extras: Extras; ready: boolean } {
  const row = useMeta<Partial<Extras>>(EXTRAS_KEY);
  return { extras: readExtras(row), ready: row !== undefined };
}
