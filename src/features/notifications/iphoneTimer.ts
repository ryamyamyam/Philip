/**
 * Story 28 (D-051): the iPhone timer option. A web app cannot set Clock alarms or timers itself; a
 * Shortcut can. With the option on, each rest opens the owner's "Philip Rest" shortcut (Start Timer
 * for the seconds passed as text). iPhone switches to Shortcuts for a moment. Off by default; the
 * setting is per device (meta, not in backups). Must run inside the tap that starts the rest.
 *
 * Story 36 (OBS-909AD2): Shortcuts answered "Could not find the shortcut Philip Rest" - the scheme
 * works, the shortcut was simply not on the phone under that name. The name is his to set, so a
 * shortcut named in his own language works too.
 */
export const SHORTCUT_NAME = 'Philip Rest';
/** Story 36: meta key for the shortcut's name on this phone (absent = SHORTCUT_NAME). Device only. */
export const SHORTCUT_NAME_KEY = 'iphoneTimerName';
/** meta key: `{ on: boolean }` (device only). */
export const IPHONE_TIMER_KEY = 'iphoneTimer';

export const shortcutUrl = (sec: number, name: string = SHORTCUT_NAME): string =>
  `shortcuts://run-shortcut?name=${encodeURIComponent(name)}&input=text&text=${Math.max(1, Math.round(sec))}`;

/** Opens the shortcut. Returns false when there is no window (tests) or the open threw. */
export function startIphoneTimer(sec: number, name: string = SHORTCUT_NAME, nav: (url: string) => void = (u) => window.location.assign(u)): boolean {
  try {
    nav(shortcutUrl(sec, name));
    return true;
  } catch {
    return false;
  }
}
