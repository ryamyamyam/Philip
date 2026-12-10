/**
 * TM progression when a cycle starts (Story 5 §4.5), shared by the cycle briefing and Story 11's
 * "goal reached → new cycle". Pure. Applied once, when the next cycle starts; a short cycle (ended
 * early because the goal was reached) uses the same rule: a lift whose key set wasn't logged holds.
 */
import type { CycleRecord, TmRecord, WorkoutSession } from '../../db/types';
import { LIFTS, nextTm, type CycleOutcome, type LiftId, type TmReason } from './program';
import { cycleOutcomes, tmsForCycle } from './progress';
import { stepsAfterSkip } from './deload';

export interface Progression {
  /** Story 25 (PB-4.13): `outcome` says why (shown on the cycle briefing); 'skip' = held after a skipped deload. */
  rows: { lift: LiftId; tmKg: number; reason: TmReason; fromKg: number; outcome: CycleOutcome | 'skip' }[];
  snapshot: Record<LiftId, number>;
}

/**
 * Story 20 (PB-9.2): after "Skip the deload" only the lifts in `deloadCall.stepLifts` (their + sets since
 * coming back hit) get the usual step; the others repeat their TM (reason 'cycle'). Appended, never edited.
 */
export function progressionFor(tmHistory: readonly TmRecord[], sessions: readonly WorkoutSession[], last: (Pick<CycleRecord, 'index' | 'phase'> & Partial<Pick<CycleRecord, 'deloadCall'>>) | null, index: number): Progression {
  const before = tmsForCycle(tmHistory, index - 1);
  const snapshot = Object.fromEntries(LIFTS.map((l) => [l, before[l] ?? 0])) as Record<LiftId, number>;
  const rows: Progression['rows'] = [];
  if (!last) return { rows, snapshot };
  const now = cycleOutcomes(sessions, last.index);
  const prev = cycleOutcomes(sessions, last.index - 1);
  for (const lift of LIFTS) {
    const tm = before[lift];
    if (tm === null) continue;
    const steps = stepsAfterSkip(last.deloadCall, lift);
    const outcome: CycleOutcome | 'skip' = !steps ? 'skip' : last.deloadCall?.choice === 'skip' ? 'hit' : now[lift];
    const next = outcome !== 'skip' ? nextTm(tm, lift, last.phase, outcome, prev[lift] === 'miss') : { tmKg: tm, reason: 'cycle' as TmReason };
    rows.push({ lift, tmKg: next.tmKg, reason: next.reason, fromKg: tm, outcome });
    snapshot[lift] = next.tmKg;
  }
  return { rows, snapshot };
}
