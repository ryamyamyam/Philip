/**
 * TM progression when a cycle starts (Story 5 §4.5), shared by the cycle briefing and Story 11's
 * "goal reached → new cycle". Pure. Applied once, when the next cycle starts; a short cycle (ended
 * early because the goal was reached) uses the same rule: a lift whose key set wasn't logged holds.
 */
import type { CycleRecord, TmRecord, WorkoutSession } from '../../db/types';
import { DAY_LIFT, LIFTS, nextTm, nextTmBanked, ratedOrders, stepShare, type CycleOutcome, type LiftId, type LoggedMainSet, type StepShare, type TmReason } from './program';
import { cycleOutcomes, tmsForCycle } from './progress';
import { stepsAfterSkip } from './deload';

export interface Progression {
  /** Story 25 (PB-4.13): `outcome` says why (shown on the cycle briefing); 'skip' = held after a skipped deload. */
  rows: {
    lift: LiftId;
    tmKg: number;
    reason: TmReason;
    fromKg: number;
    outcome: CycleOutcome | 'skip';
    /** Story 37: the earnings bank after this cycle, and what the cycle earned towards a step. */
    bankKg: number;
    earnedKg: number;
    share: StepShare;
  }[];
  snapshot: Record<LiftId, number>;
}

/**
 * Story 20 (PB-9.2): after "Skip the deload" only the lifts in `deloadCall.stepLifts` (their + sets since
 * coming back hit) get the usual step; the others repeat their TM (reason 'cycle'). Appended, never edited.
 */
/** Story 37: the bank the newest row for this lift carries (rows written before Story 37 carry none). */
export function bankFor(tmHistory: readonly TmRecord[], lift: LiftId, cycle: number): number {
  // Story 38: bounded by `effectiveCycle` and tie-broken on `id`, exactly as `tmsForCycle` reads the weight.
  // Read by `createdAt` alone, the bank could come from a later cycle than the training max beside it.
  let best: TmRecord | undefined;
  for (const r of tmHistory) {
    if (r.lift !== lift || r.effectiveCycle > cycle) continue;
    if (!best || r.createdAt > best.createdAt || (r.createdAt === best.createdAt && (r.id ?? 0) > (best.id ?? 0))) best = r;
  }
  return best?.bankKg ?? 0;
}

/** The cycle's deciding main-lift sets for one lift, for `stepShare`. */
function decidingSets(sessions: readonly WorkoutSession[], cycle: number, lift: LiftId): LoggedMainSet[] {
  const out: LoggedMainSet[] = [];
  for (const s of sessions) {
    if (s.cycle !== cycle || s.status !== 'done' || DAY_LIFT[s.day] !== lift) continue;
    for (const ex of s.exercises) {
      if (ex.slot !== 'main') continue;
      const rated = ratedOrders(ex.prescription, s.block, s.week);
      for (const a of ex.actual) {
        const p = ex.prescription.find((x) => x.order === a.order);
        if (!p || p.kind === 'accessory') continue;
        out.push({
          kind: p.kind,
          targetReps: p.repMin,
          actualReps: a.reps,
          done: a.done,
          pain: a.pain,
          ...(rated.has(p.order) ? { rated: true } : {}),
          ...(a.rir !== undefined ? { rir: a.rir } : {}),
          orderedRir: p.rir,
        });
      }
    }
  }
  return out;
}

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
    // Story 37: the cycle's own deciding sets set the share, and the newest row carries the bank.
    const share = stepShare(decidingSets(sessions, last.index, lift));
    const bank = bankFor(tmHistory, lift, index - 1);
    const next =
      outcome !== 'skip'
        ? nextTmBanked(tm, lift, last.phase, outcome, prev[lift] === 'miss', share, bank)
        : { ...nextTm(tm, lift, last.phase, 'none', false), tmKg: tm, reason: 'cycle' as TmReason, bankKg: bank, earnedKg: 0 };
    rows.push({ lift, tmKg: next.tmKg, reason: next.reason, fromKg: tm, outcome, bankKg: next.bankKg, earnedKg: next.earnedKg, share });
    snapshot[lift] = next.tmKg;
  }
  return { rows, snapshot };
}
