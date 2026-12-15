/**
 * Story 29 (D-052, item 6): one answer to "can Philip think right now?", the order coachJson uses:
 * the cloud when this phone is paired, else the Gemini key on this phone, else off.
 */
export type CoachReady = 'cloud' | 'device' | 'off';

export function readyFrom(paired: boolean, apiKey: string | null | undefined): CoachReady {
  if (paired) return 'cloud';
  return apiKey?.trim() ? 'device' : 'off';
}
