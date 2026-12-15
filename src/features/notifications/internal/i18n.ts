/**
 * Story 23 reminder strings (D-046 addendum): reminders. Philip's push lines are sent to the Worker with the settings.
 * The second meal reminder teases about the missing log, never about body, weight or appearance.
 * Words only (no emoji); plain words for settings and errors.
 */
import type { Vars } from '../../../i18n';

export const s23reminderStrings = {
  // Rest: 10 s left (push)
  'rest.soon': '10 seconds.',
  'rest.soonBody': 'Up next: {name}, set {n}. Chalk up.',
  // Meals: first reminder
  'meal.breakfast.1': 'Breakfast is not in the log yet.',
  'meal.breakfast.1b': 'Snap it now and I can steer the rest of your day.',
  'meal.lunch.1': 'Lunch is not in the log yet.',
  'meal.lunch.1b': 'Thirty seconds and a photo. Your afternoon plan depends on it.',
  'meal.dinner.1': 'Dinner is not in the log yet.',
  'meal.dinner.1b': 'Log it and I can close out today properly.',
  // Meals: one hour later, pushier
  'meal.breakfast.2': 'Still no breakfast. Really?',
  'meal.breakfast.2b': 'I cannot coach a plate I never saw. One photo. Go.',
  'meal.lunch.2': 'Lunch went missing, darling.',
  'meal.lunch.2b': 'An hour later and the log is still empty. Champions log. Prove me right.',
  'meal.dinner.2': 'Dinner, unlogged. Bold move.',
  'meal.dinner.2b': 'Tomorrow\'s plan is built on today\'s numbers. Give me the numbers.',
  // Workout still open
  'workout': 'Still lifting?',
  'workout.b': 'No set ticked for 30 minutes. If you left, tap and tell me when.',
  // Settings
  'set.title': 'Reminders',
  'set.needAlerts': 'Turn on rest alerts above first. Reminders use the same notifications.',
  'set.offline': 'Could not reach Philip in the cloud. Your choices are saved and will be sent next time the app opens.',
  'set.saved': 'Reminders saved.',
  'set.rest': 'Rest: alert 10 seconds before the end (rest alerts above)',
  'set.workout': 'Workout still open: alert when no set is ticked for 30 minutes',
  'set.meals': 'Meals: alert when a meal is not logged by its time',
  'set.nag': 'Follow up an hour later if it is still not logged',
  'set.breakfast': 'Breakfast by',
  'set.lunch': 'Lunch by',
  'set.dinner': 'Dinner by',
  'set.sound': 'Sound and vibration',
  'set.soundHint': 'Off = silent notifications. On an iPhone, sound and vibration for web apps also follow Settings › Notifications › Philip, and iOS may ignore this choice.',
} as const;

export type S23RKey = keyof typeof s23reminderStrings;

export function t23r(key: S23RKey, vars?: Vars): string {
  const s: string = s23reminderStrings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
