import { META } from '../db/repo';
import { readyFrom, type CoachReady } from '../lib/coachReady';
import { useMeta, useProfile } from './useData';

/** Story 11: this device is paired with Philip in the cloud (a Worker URL in the build + a token). */
export function useCloudPaired(): boolean {
  const token = useMeta<string>(META.coachCloudToken);
  const url = (import.meta.env.VITE_PUSH_URL as string | undefined)?.trim();
  return !!url && typeof token === 'string' && token.trim().length > 0;
}

/** Story 29 (D-052, item 6): coachReady() for screens: 'cloud', 'device' or 'off' (undefined while loading). */
export function useCoachReady(): CoachReady | undefined {
  const paired = useCloudPaired();
  const profile = useProfile();
  return profile === undefined ? undefined : readyFrom(paired, profile?.geminiKey ?? null);
}
