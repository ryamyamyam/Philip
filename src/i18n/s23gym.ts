/**
 * Story 23 strings for Settings › Training › Gyms (D-046), apart from s23.ts so each chunk carries only
 * its own strings. Same rules as en.ts: words only, plain words for delete text.
 */
import type { Vars } from './index';

export const s23gymStrings = {
  'gym.add': 'Add a gym',
  'gym.name': 'Gym name',
  'gym.save': 'Save',
  'gym.cancel': 'Cancel',
  'gym.title': 'Gyms',
  'gym.hint': 'Free weights carry over everywhere. Machines keep your usual numbers until you tap Different machine.',
  'gym.none': 'No gyms yet. Workouts use your usual setup.',
  'gym.plates': 'Plates here',
  'gym.platesSame': 'Same as usual',
  'gym.remove': 'Remove',
  'gym.removeTitle': 'Remove this gym?',
  'gym.removeBody': 'Its machines stay in your list, and past workouts keep their numbers.',
  'gym.machineCount': '{n} machines',
  'gym.machineRemove': 'Remove machine',
  'gym.machineRemoveTitle': 'Remove this machine?',
  'gym.machineRemoveBody': 'Its photo and calibration are deleted. Past workouts keep their numbers.',
} as const;

export type S23GymKey = keyof typeof s23gymStrings;

export function t23g(key: S23GymKey, vars?: Vars): string {
  const s: string = s23gymStrings[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
}
