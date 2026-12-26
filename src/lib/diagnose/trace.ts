/**
 * Story 37 (D-060): "Why isn't this moving?" — a read-only reconstruction of the three decisions behind the
 * numbers that look stuck: the training-max step at the end of a cycle (PB-4.13), every point on the
 * record line (PB-8.7) and the combined strength date (PB-8.2).
 *
 * Pure. It writes nothing, changes no behaviour and is never read by a planning path. Its verdicts come
 * from the very functions the app decides with (`cycleOutcome`, `nextTm`, `bestQualifyingSet`,
 * `combinedStrengthDate`), so a trace cannot disagree with the app; everything else here only records the
 * facts those functions were given. Its own module so the diagnostics never reach the first screen.
 */
import type { CycleRecord, TmRecord, WorkoutSession, YMD } from '../../db/types';
import { PB_LOADS, profileYears, weeklyGainPct } from '../playbook/rules';
import { recordLines, type RecordPoint } from '../training/recordLine';
import { mainAfterWork } from '../training/mainOrder';
import {
  cycleOutcome,
  DAY_LIFT,
  decidesProgress,
  nextTmBanked,
  ratedOrders,
  stepShare,
  PB_PROGRESS,
  tooHardForOrder,
  type Block,
  type CycleOutcome,
  type LiftId,
  type LoggedMainSet,
  type TmReason,
  type Week,
} from '../training/program';
import { tmsForCycle } from '../training/progress';
import { liftOf } from '../training/sessionLog';
import { combinedStrengthDate, linesFor, planSeries, projection, type StrengthDate } from '../strength/e1rm';

/** Why a logged set was left out of a decision. Each maps to one line of copy; never shown as a code. */
export type SetDrop =
  | 'warmup'
  | 'timed'
  | 'notDone'
  | 'noReps'
  | 'noLoad'
  | 'fatiguedShort'
  | 'notDeciding'
  | 'estimateBeaten'
  | 'orderTooEasy'
  | 'effortTooEasy'
  | 'lowerBound';

/* ---------------- 1. The training-max step (PB-4.13) ---------------- */

export interface TmSetTrace {
  date: YMD;
  week: Week;
  kind: string;
  targetReps: number;
  reps: number | null;
  orderedRir: number | undefined;
  /** His logged answer, or null when he did not log one on this set. */
  rir: number | null;
  rated: boolean;
  counted: boolean;
  drop?: SetDrop;
  /** Short of its ordered reps: a miss on its own (PB-4.13). */
  short: boolean;
  /** Ground out `tolerance`+ RIR harder than ordered: also a miss. */
  tooHard: boolean;
  pain: boolean;
}

export interface TmCycleTrace {
  cycle: number;
  block: Block;
  /** Absent in the record = started before Story 25 and still on the legacy loads. */
  effort: 'legacy' | 'phaseIn' | 'full';
  /** A later cycle exists, so progression has actually run for this one. */
  closed: boolean;
  sets: TmSetTrace[];
  /** Deciding sets that counted, and how many of those carried his logged RIR. */
  deciding: number;
  logged: number;
  minRated: number;
  outcome: CycleOutcome;
  fromKg: number | null;
  /** What the rule says the next cycle's TM should be. */
  wouldStepToKg: number | null;
  /** Story 37: what the cycle earned towards a step, and the bank it leaves behind. */
  earnedKg: number;
  bankKg: number;
  share: 'full' | 'half';
  /**
   * Story 38: what one cycle hit clean would earn from this cycle's training max (PB-4.15), before the
   * bank. A projection of the rule, not a record of anything: it answers "how much does a good cycle
   * move this" without the reader working the percentage out himself. Half that when a deciding set is
   * ground out (`stepShare`).
   */
  earnsIfHitKg: number;
  reason: TmReason | null;
  /** What `tmHistory` actually recorded for the next cycle, and why. */
  appliedKg: number | null;
  appliedReason: TmReason | null;
  /** The rule and the record disagree — a bookkeeping fault, not a training one. */
  mismatch: boolean;
}

const liftSets = (sessions: readonly WorkoutSession[], cycle: number, lift: LiftId): TmSetTrace[] => {
  const out: TmSetTrace[] = [];
  for (const s of [...sessions].sort((a, b) => a.date.localeCompare(b.date))) {
    if (s.cycle !== cycle || s.status !== 'done' || DAY_LIFT[s.day] !== lift) continue;
    const fatigued = mainAfterWork(s);
    for (const ex of s.exercises) {
      if (ex.slot !== 'main') continue;
      const ratedSet = ratedOrders(ex.prescription, s.block, s.week);
      for (const a of ex.actual) {
        const p = ex.prescription.find((x) => x.order === a.order);
        if (!p || p.kind === 'accessory') continue;
        const isRated = ratedSet.has(p.order);
        const decides = decidesProgress({ kind: p.kind, ...(isRated ? { rated: true } : {}) });
        const set: LoggedMainSet = {
          kind: p.kind,
          targetReps: p.repMin,
          actualReps: a.reps,
          done: a.done,
          pain: a.pain,
          ...(isRated ? { rated: true } : {}),
          ...(a.rir !== undefined ? { rir: a.rir } : {}),
          orderedRir: p.rir,
        };
        // Story 22 (PB-5.4): a main lift done after other work does not count a short deciding set as a miss.
        const fatiguedShort = fatigued && decides && a.done && a.reps !== null && a.reps < p.repMin;
        const drop: SetDrop | undefined = fatiguedShort
          ? 'fatiguedShort'
          : !decides
            ? 'notDeciding'
            : !a.done
              ? 'notDone'
              : a.reps === null
                ? 'noReps'
                : undefined;
        out.push({
          date: s.date,
          week: s.week,
          kind: p.kind,
          targetReps: p.repMin,
          reps: a.reps,
          orderedRir: p.rir,
          rir: a.rir ?? null,
          rated: isRated,
          counted: drop === undefined,
          ...(drop ? { drop } : {}),
          short: a.done && a.reps !== null && a.reps < p.repMin,
          tooHard: tooHardForOrder(set),
          pain: a.pain,
        });
      }
    }
  }
  return out;
};

/** The sets `cycleOutcome` is given: the same filter `cycleOutcomes` applies, kept in one place. */
const outcomeInput = (sessions: readonly WorkoutSession[], cycle: number, lift: LiftId): LoggedMainSet[] => {
  const out: LoggedMainSet[] = [];
  for (const s of sessions) {
    if (s.cycle !== cycle || s.status !== 'done' || DAY_LIFT[s.day] !== lift) continue;
    const fatigued = mainAfterWork(s);
    for (const ex of s.exercises) {
      if (ex.slot !== 'main') continue;
      const ratedSet = ratedOrders(ex.prescription, s.block, s.week);
      for (const a of ex.actual) {
        const p = ex.prescription.find((x) => x.order === a.order);
        if (!p || p.kind === 'accessory') continue;
        const isRated = ratedSet.has(p.order);
        const decides = decidesProgress({ kind: p.kind, ...(isRated ? { rated: true } : {}) });
        if (fatigued && decides && a.done && a.reps !== null && a.reps < p.repMin) continue;
        out.push({
          kind: p.kind,
          targetReps: p.repMin,
          actualReps: a.reps,
          done: a.done,
          pain: a.pain,
          ...(isRated ? { rated: true } : {}),
          ...(a.rir !== undefined ? { rir: a.rir } : {}),
          orderedRir: p.rir,
        });
      }
    }
  }
  return out;
};

export interface TmTraceInput {
  sessions: readonly WorkoutSession[];
  cycles: readonly CycleRecord[];
  tmHistory: readonly TmRecord[];
  lift: LiftId;
}

/** Every cycle's training-max decision for one lift, newest first. */
export function traceTm(input: TmTraceInput): TmCycleTrace[] {
  const { sessions, cycles, tmHistory, lift } = input;
  const ordered = [...cycles].sort((a, b) => a.index - b.index);
  const rows: TmCycleTrace[] = [];
  let prevOutcome: CycleOutcome | null = null;
  for (const c of ordered) {
    const outcome = cycleOutcome(outcomeInput(sessions, c.index, lift));
    const sets = liftSets(sessions, c.index, lift);
    const counted = sets.filter((s) => s.counted);
    const fromKg = tmsForCycle(tmHistory, c.index)[lift];
    const input = outcomeInput(sessions, c.index, lift);
    const share = stepShare(input);
    const bankBefore = [...tmHistory].filter((r) => r.lift === lift && r.effectiveCycle <= c.index).sort((a, b) => a.createdAt - b.createdAt).pop()?.bankKg ?? 0;
    const step = fromKg === null ? null : nextTmBanked(fromKg, lift, c.phase, outcome, prevOutcome === 'miss', share, bankBefore);
    const applied = [...tmHistory]
      .filter((r) => r.lift === lift && r.effectiveCycle === c.index + 1)
      .sort((a, b) => a.createdAt - b.createdAt)
      .pop();
    rows.push({
      cycle: c.index,
      block: c.block,
      effort: c.effort ?? 'legacy',
      closed: ordered.some((x) => x.index === c.index + 1),
      sets,
      deciding: counted.length,
      logged: counted.filter((s) => s.rir !== null).length,
      minRated: PB_PROGRESS.minRated,
      outcome,
      fromKg,
      wouldStepToKg: step?.tmKg ?? null,
      reason: step?.reason ?? null,
      earnedKg: step?.earnedKg ?? 0,
      bankKg: step?.bankKg ?? bankBefore,
      share,
      earnsIfHitKg: fromKg === null ? 0 : nextTmBanked(fromKg, lift, c.phase, 'hit', false, 'full', 0).earnedKg,
      appliedKg: applied?.tmKg ?? null,
      appliedReason: applied?.reason ?? null,
      mismatch: !!step && !!applied && Math.abs(applied.tmKg - step.tmKg) > 1e-6,
    });
    prevOutcome = outcome;
  }
  return rows.reverse();
}

/* ---------------- 2. The record line, which is the chart on screen (PB-8.7) ---------------- */

export interface RecordTrace {
  points: readonly RecordPoint[];
  /** Finished sessions that trained this lift. */
  sessions: number;
  /** Points the bar itself produced: a hard set that beat the line, or two that fell below it. */
  evidence: number;
  /** Sessions where he answered the reps-left question on the main lift. */
  loggedAnswers: number;
  /** His training age and the modelled weekly gain it implies, in % of 1RM. */
  years: number | null;
  weeklyPct: number;
}

/**
 * Story 31.2 replaced the old e1RM chart with the record line, so this is the one that answers "why is my
 * estimated PR flat". Every point already carries its own `why`; the app simply never showed it.
 */
export function traceRecord(input: {
  lift: LiftId;
  sessions: readonly WorkoutSession[];
  tmHistory: readonly TmRecord[];
  /**
   * Null before the first cycle exists. The chart has no points then, but the section still answers
   * ("nothing logged yet") rather than vanishing, so the panel reads the same before and after setup.
   */
  program: Parameters<typeof recordLines>[0]['program'] | null;
  profile: Parameters<typeof recordLines>[0]['profile'];
  today: YMD;
}): RecordTrace {
  const { lift, sessions, tmHistory, program, profile, today } = input;
  const points = program === null ? [] : recordLines({ sessions, tmHistory, program, profile, liftOf })[lift];
  const mine = sessions.filter((s) => s.status === 'done' && s.exercises.some((e) => e.slot === 'main' && liftOf(e.exerciseId) === lift));
  const years = profileYears(profile, today);
  return {
    points,
    sessions: mine.length,
    evidence: points.filter((p) => p.why.kind === 'hard' || p.why.kind === 'low').length,
    loggedAnswers: mine.filter((s) => s.exercises.some((e) => e.slot === 'main' && e.actual.some((a) => a.done && a.rir !== undefined))).length,
    years,
    weeklyPct: weeklyGainPct(years),
  };
}

/* ---------------- 3. The combined strength date (PB-8.2) ---------------- */

export interface StrengthDateLiftTrace {
  lift: LiftId;
  /** Sessions with a usable achieved-vs-ordered ratio. */
  points: number;
  /** Of those, the ones the projection reads (the last `trendSessions`). */
  recent: number;
  needed: number;
  hasLine: boolean;
  ratio: number | null;
  /** Why this lift has no date: the condition that is missing. */
  drop?: 'noLine' | 'tooFewSessions' | 'offPace';
}

export interface StrengthDateTrace {
  verdict: StrengthDate;
  lifts: StrengthDateLiftTrace[];
}

/** Why the strength date reads as it does: per lift, what the gate wants against what the history has. */
export function traceStrengthDate(
  sessions: readonly WorkoutSession[],
  cycles: readonly CycleRecord[],
  current: CycleRecord,
  today?: YMD,
): StrengthDateTrace {
  const lines = linesFor(current);
  const lifts = (Object.keys(lines) as LiftId[]).map((lift): StrengthDateLiftTrace => {
    const line = lines[lift];
    const pts = planSeries(sessions, lift, cycles);
    const recent = pts.slice(-PB_LOADS.trendSessions);
    const on = today ?? pts[pts.length - 1]?.date ?? line?.startDate;
    const pr = line && on ? projection(pts, line, on) : null;
    const base = {
      lift,
      points: pts.length,
      recent: recent.length,
      needed: PB_LOADS.minSessionsForDate,
      hasLine: !!line,
      ratio: pr?.ratio ?? null,
    };
    if (!line) return { ...base, drop: 'noLine' };
    if (!pr) return { ...base, drop: 'tooFewSessions' };
    if (line.perWeek <= 0 && pr.ratio < 1 - PB_LOADS.onTrackBand) return { ...base, drop: 'offPace' };
    return base;
  });
  return { verdict: combinedStrengthDate(sessions, cycles, current, today), lifts };
}
