/**
 * Story 28 (D-051): words for Settings › Notifications (rest timer, rest alerts, the check, the iPhone
 * timer). Moved here from `en.ts` (training.rest*) and `s27.ts` (push.*), so they load with the
 * settings chunk. Plain words: these are settings, errors and fixes. No emoji.
 */
import type { Vars } from '../../../i18n';

export const notifSettingsStrings = {
  'rest.title': 'Rest timer',
  'rest.sound': 'Beep when rest is over',
  'alerts.label': 'Rest alerts (screen off)',
  'alerts.hint': 'A notification when rest is over, even with the phone locked. Needs a connection.',
  'alerts.install': 'Add Philip to your Home Screen first, then turn this on there.',
  'alerts.on': 'Rest alerts are on.',
  'alerts.off': 'Rest alerts are off.',
  'alerts.denied': 'Notifications are blocked. Allow them for Philip in iPhone Settings › Notifications.',
  'alerts.error': 'Couldn’t turn on rest alerts. Try again with a connection.',
  'alerts.testBody': 'This is what the end of a rest looks like.',
  'push.lost': 'This phone lost its notification connection. Tap Reconnect to renew it.',
  'push.blocked': 'Notifications are blocked for Philip. Allow them in iPhone Settings › Notifications › Philip.',
  'push.reconnect': 'Reconnect',
  'push.reconnected': 'Reconnected. Run the check again.',

  'check.button': 'Check notifications',
  'check.running': 'Checking…',
  'check.intro': 'Checks each link from this phone to the notification server and back, then sends a test.',
  'check.allGood': 'All good. A test notification reached this phone.',
  'check.step.setup': 'App built with the notification server',
  'check.step.installed': 'Opened from the Home Screen',
  'check.step.permission': 'Notifications allowed',
  'check.step.subscription': 'This phone is connected',
  'check.step.reach': 'Server reachable',
  'check.step.version': 'Server up to date',
  'check.step.origin': 'Server accepts this app',
  'check.step.key': 'Push keys match',
  'check.step.send': 'Test sent',
  'check.step.arrive': 'Test reached this phone',
  'check.ok': 'OK',
  'check.failed': 'Failed',
  'fix.noConfig': 'This build has no notification server set. In GitHub › Settings › Secrets and variables › Actions › Variables, set VITE_PUSH_URL and VITE_PUSH_VAPID_KEY, then deploy again.',
  'fix.notInstalled': 'iPhone only sends notifications to web apps opened from the Home Screen. Open Philip from its icon and run the check there.',
  'fix.denied': 'Notifications are off for Philip. Turn them on in iPhone Settings › Notifications › Philip, then run the check again.',
  'fix.askAgain': 'iPhone has not been asked yet. Tap Reconnect to allow notifications.',
  'fix.noSub': 'Rest alerts are off on this phone. Turn them on above.',
  'fix.lostSub': 'This phone lost its connection to the server. Tap Reconnect.',
  'fix.offline': 'This phone is offline. Connect to the internet and run the check again.',
  'fix.timeout': 'The server ({host}) did not answer within 8 seconds. Try again on a better connection. If it keeps happening, check the Worker in your Cloudflare dashboard.',
  'fix.unreachable': 'Can’t reach the server ({host}). Either the Worker is not deployed at this address, or it refused this app. On the Mac: cd push-worker, then npm run deploy, and check that VITE_PUSH_URL in GitHub is the address Wrangler prints.',
  'fix.oldWorker': 'The server is an older version than this app (from before Story 28). On the Mac: cd push-worker, then npm run deploy.',
  'fix.badHealth': 'The server answered with an error ({status}). Check the Worker’s logs in your Cloudflare dashboard.',
  'fix.origin': 'The server only accepts {allowed}, but this app runs at {app}. Set ALLOWED_ORIGIN in push-worker/wrangler.toml to {app}, then npm run deploy.',
  'fix.keyMismatch': 'The server’s push key is not the one this app was built with, so Apple refuses every notification. Set VITE_PUSH_VAPID_KEY in GitHub to the Worker’s VAPID_PUBLIC_KEY, deploy the app, then tap Reconnect.',
  'fix.noPrivate': 'The server has no private push key. On the Mac: cd push-worker, then npx wrangler@4 secret put VAPID_PRIVATE_KEY.',
  'fix.rate': 'Too many tests this hour. Try again later.',
  'fix.refused': 'The server refused the test ({status}: {error}).',
  'fix.serverError': 'The server failed ({status}). Check the Worker’s logs in your Cloudflare dashboard.',
  'fix.notArrived': 'Sent, but it never reached this phone. Tap Reconnect and run the check again. If it still doesn’t arrive, check Focus modes and iPhone Settings › Notifications › Philip.',

  'timer.title': 'iPhone timer',
  'timer.toggle': 'Also start the iPhone timer at each rest',
  'timer.hint': 'Rings like the Clock app, even on silent. iPhone switches to Shortcuts for a moment, then you swipe back to Philip.',
  'timer.setupTitle': 'One-time setup',
  'timer.step1': 'Open the Shortcuts app and tap + to make a new shortcut.',
  'timer.step2': 'Add the action Start Timer.',
  'timer.step3': 'Tap the time in the action, choose Shortcut Input, and set the unit to seconds.',
  'timer.step4': 'Name the shortcut exactly: {name}',
  'timer.test': 'Test with 10 seconds',
  'timer.name': 'Shortcut name',
  'timer.nameHint': 'Must match the shortcut on this phone exactly, letter for letter.',
  'timer.nameSave': 'Save name',
  'timer.after': 'Shortcuts should have opened. If it said it could not find {name}, the name here and the name on your phone are not the same.',
  'timer.start': 'iPhone timer',
} as const;

export type NotifSettingsKey = keyof typeof notifSettingsStrings;

export function tn(key: NotifSettingsKey, vars?: Vars): string {
  const s: string = notifSettingsStrings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
