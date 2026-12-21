/**
 * Story 33: the one line the live workout screen itself shows (PB-4.14's test-set instruction). Apart
 * from s33.ts so the workout chunk doesn't carry the panels' words too (D-030 budgets).
 */
export const s33SessionStrings = {
  'cal.set.ask':
    'Test set today: take the last set to where the next clean rep is not there. No grinding. Log what you get, and I will tell you what your "two left" is really worth.',
} as const;

export type S33SessionKey = keyof typeof s33SessionStrings;

export const t33s = (key: S33SessionKey): string => s33SessionStrings[key];
