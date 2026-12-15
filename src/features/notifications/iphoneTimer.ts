/**
 * Story 28 (D-051): the iPhone timer option. A web app cannot set Clock alarms or timers itself; a
 * Shortcut can. With the option on, each rest opens the owner's "Philip Rest" shortcut (Start Timer
 * for the seconds passed as text). iPhone switches to Shortcuts for a moment. Off by default; the
 * setting is per device (meta, not in backups). Must run inside the tap that starts the rest.
 */
export const SHORTCUT_NAME = 'Philip Rest';
/** meta key: `{ on: boolean }` (device only). */
export const IPHONE_TIMER_KEY = 'iphoneTimer';

export const shortcutUrl = (sec: number): string =>
  `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT_NAME)}&input=text&text=${Math.max(1, Math.round(sec))}`;

/** Opens the shortcut. Returns false when there is no window (tests) or the open threw. */
export function startIphoneTimer(sec: number, nav: (url: string) => void = (u) => window.location.assign(u)): boolean {
  try {
    nav(shortcutUrl(sec));
    return true;
  } catch {
    return false;
  }
}
