/**
 * D-066 (0.42.3): the training max tracks measured strength.
 * 1. PB-9.2 update: after a skipped deload, a Block B lift with one clean session since the break steps
 *    when the whole cycle hit (the owner's cycle 2 → 3 held squat and bench at 140 / 92.5 for this reason).
 * 2. PB-4.17: the day review proposes a higher TM when his measured sets support a full step more.
 * The numbers mirror the owner's logs (Dec 2026), not his backup, which stays out of the repo.
 */
import { describe, expect, it } from 'vitest';
import type { ActualSet, SessionExercise, TmRecord, WorkoutSession } from '../../db/types';
import { reviewSession } from './checkin';
import { stepLiftsSince } from './deload';
import { progressionFor } from './nextCycle';
import type { Block, Day, LiftId, MainKind, Week } from './program';
import { evidenceSince, measuredE1rm, recentPeak, sessionEvidence, tmRaise } from './tmEvidence';

const LIFT_DAY: Record<LiftId, Day> = { squat: 1, bench: 2, rdl: 3, ohp: 4 };

interface SetSpec {
  kind?: MainKind;
  kg: number;
  target: number;
  reps: number;
  rir?: number;
  orderedRir?: number;
  rated?: boolean;
  pain?: boolean;
  flag?: ActualSet['flag'];
}

function main(lift: LiftId, sets: readonly SetSpec[]): SessionExercise {
  return {
    slot: 'main',
    exerciseId: lift,
    swappedFrom: null,
    note: '',
    prescription: sets.map((s, order) => ({
      order,
      kind: s.kind ?? 'main',
      kg: s.kg,
      pct: null,
      repMin: s.target,
      repMax: s.target,
      timed: false,
      perSide: false,
      rir: s.orderedRir ?? 2,
      restSec: 180,
      ...(s.rated ? { rated: true } : {}),
    })),
    actual: sets.map((s, order) => ({
      order,
      kg: s.kg,
      reps: s.reps,
      done: true,
      pain: s.pain ?? false,
      copiedFromOrder: false,
      ...(s.rir !== undefined ? { rir: s.rir } : {}),
      ...(s.flag ? { flag: s.flag } : {}),
    })),
  } as unknown as SessionExercise;
}

function session(id: string, date: string, cycle: number, block: Block, week: Week, lift: LiftId, sets: readonly SetSpec[], extra: Partial<WorkoutSession> = {}): WorkoutSession {
  return { id, date, cycle, block, week, day: LIFT_DAY[lift], status: 'done', estMinutes: 45, startedAt: 1, finishedAt: 2, exercises: [main(lift, sets)], ...extra } as unknown as WorkoutSession;
}

/** A Block B session: four straight sets, the last one rated (PB-4.13). */
const blockB = (id: string, date: string, week: Week, lift: LiftId, kg: number, target: number, reps: number, rir?: number): WorkoutSession =>
  session(id, date, 2, 'B', week, lift, [0, 1, 2, 3].map((i) => ({ kg, target, reps: i === 3 ? reps : target, ...(i === 3 ? { rated: true, orderedRir: 5, ...(rir !== undefined ? { rir } : {}) } : { orderedRir: 5 }) })));

// The owner's cycle 2: weeks 1-2 before the Dec 10-14 break, one session per lift in week 3 after it.
const BREAK_END = '2026-12-14';
const CYCLE2 = [
  blockB('sq1', '2026-12-02', 1, 'squat', 90, 8, 8),
  blockB('be1', '2026-12-03', 1, 'bench', 60, 8, 8),
  blockB('rd1', '2026-12-05', 1, 'rdl', 67.5, 8, 8),
  blockB('oh1', '2026-12-06', 1, 'ohp', 32.5, 8, 8),
  blockB('sq2', '2026-12-07', 2, 'squat', 97.5, 7, 7),
  blockB('be2', '2026-12-09', 2, 'bench', 65, 7, 7),
  blockB('rd2', '2026-12-15', 2, 'rdl', 72.5, 7, 7, 0),
  blockB('oh2', '2026-12-17', 2, 'ohp', 37.5, 7, 5, 0), // short of its reps: a miss after the break
  blockB('be3', '2026-12-20', 3, 'bench', 72.5, 6, 6, 4),
  blockB('sq3', '2026-12-21', 3, 'squat', 105, 6, 6, 2),
  blockB('oh3', '2026-12-23', 3, 'ohp', 40, 6, 6, 2),
  blockB('rd3', '2026-12-25', 3, 'rdl', 80, 6, 6, 3),
];

describe('D-066 / PB-9.2 update: a skipped deload after a break', () => {
  it('steps a lift whose one session since the break was clean, when the whole cycle hit', () => {
    expect(stepLiftsSince(CYCLE2, 2, BREAK_END)).toEqual(['squat', 'bench', 'rdl']);
  });

  it('still holds a lift that missed after the break', () => {
    expect(stepLiftsSince(CYCLE2, 2, BREAK_END)).not.toContain('ohp');
  });

  it('still holds a lift that missed before the break, even with a clean session after it', () => {
    const missedEarly = CYCLE2.map((s) => (s.id === 'sq2' ? blockB('sq2', '2026-12-07', 2, 'squat', 97.5, 7, 5) : s));
    expect(stepLiftsSince(missedEarly, 2, BREAK_END)).not.toContain('squat');
  });

  it('holds a lift with nothing logged since the break', () => {
    const noBench = CYCLE2.filter((s) => s.id !== 'be3');
    expect(stepLiftsSince(noBench, 2, BREAK_END)).not.toContain('bench');
  });

  it('gives the owner cycle 3 the step the old rule held: squat 142.5, bench banks 2.3 toward its next step', () => {
    const history: TmRecord[] = (
      [
        ['squat', 140],
        ['bench', 92.5],
        ['rdl', 104],
        ['ohp', 52],
      ] as const
    ).map(([lift, tmKg], i) => ({ id: i + 1, lift, tmKg, effectiveCycle: 2, reason: 'cycle', createdAt: 100 }));
    const call = { choice: 'skip' as const, at: 1, since: BREAK_END, stepLifts: stepLiftsSince(CYCLE2, 2, BREAK_END), skippedIds: [] };
    const p = progressionFor(history, CYCLE2, { index: 2, phase: 'gain', deloadCall: call }, 3);
    const row = (l: LiftId) => p.rows.find((r) => r.lift === l);
    expect(row('squat')).toMatchObject({ fromKg: 140, tmKg: 142.5, outcome: 'hit', bankKg: 1 });
    expect(row('bench')).toMatchObject({ fromKg: 92.5, tmKg: 92.5, outcome: 'hit', bankKg: 2.3 });
    expect(row('ohp')).toMatchObject({ fromKg: 52, tmKg: 52, outcome: 'skip' });
  });
});

// Block C: a top set and three back-offs, the last back-off rated by his answer.
const blockC = (id: string, date: string, lift: LiftId, top: SetSpec, back: SetSpec, extra: Partial<WorkoutSession> = {}): WorkoutSession =>
  session(id, date, 3, 'C', 1, lift, [{ kind: 'top', ...top }, { kind: 'backoff', ...back, rir: undefined }, { kind: 'backoff', ...back, rir: undefined }, { kind: 'backoff', ...back }], extra);

describe('D-066 / PB-4.17: measured strength', () => {
  it('reads only sets he answered, with the fatigue of earlier straight sets added back', () => {
    // 72.5 x 6 logged at 4 reps left after one earlier set at 72.5: 72.5 x (1 + (6 + 4 + 1) / 30).
    const ex = main('bench', [
      { kg: 70, target: 6, reps: 6 },
      { kg: 72.5, target: 6, reps: 6 },
      { kg: 72.5, target: 6, reps: 6, rir: 4 },
    ]);
    expect(measuredE1rm(ex)).toBeCloseTo(99.1, 1);
  });

  it('ignores sets without his answer: an estimate from the order only returns the TM it came from', () => {
    expect(measuredE1rm(main('bench', [{ kind: 'top', kg: 77.5, target: 5, reps: 5, orderedRir: 4 }]))).toBeNull();
  });

  it('counts a + set he beat without an answer as taken to failure (a floor), and not one he only met', () => {
    expect(measuredE1rm(main('squat', [{ kind: 'amrap', kg: 128.75, target: 1, reps: 4 }]))).toBeCloseTo(145.9, 1);
    expect(measuredE1rm(main('squat', [{ kind: 'amrap', kg: 128.75, target: 1, reps: 1 }]))).toBeNull();
  });

  it('never counts a short set, pain or a struggle flag', () => {
    expect(measuredE1rm(main('bench', [{ kg: 80, target: 5, reps: 4, rir: 0 }]))).toBeNull();
    expect(measuredE1rm(main('bench', [{ kg: 80, target: 5, reps: 5, rir: 2, pain: true }]))).toBeNull();
    expect(measuredE1rm(main('bench', [{ kg: 80, target: 5, reps: 5, rir: 2, flag: 'heavy' }]))).toBeNull();
  });

  it('never reads a deload or a main lift done after other work', () => {
    const s = session('d', '2026-12-28', 3, 'C', 4, 'bench', [{ kg: 80, target: 5, reps: 5, rir: 2 }]);
    expect(sessionEvidence(s, 'bench')).toBeNull();
    const late = session('l', '2026-12-28', 3, 'C', 1, 'bench', [{ kg: 80, target: 5, reps: 5, rir: 2 }]);
    late.exercises = [{ ...late.exercises[0]!, slot: 'A1', exerciseId: 'cable-fly' } as SessionExercise, late.exercises[0]!];
    expect(sessionEvidence(late, 'bench')).toBeNull();
  });
});

describe('D-066 / PB-4.17: the training max catches up, carefully', () => {
  // Top sets he answered; back-offs left unanswered so each session's number is its top set.
  const strongA = blockC('c1', '2027-01-04', 'bench', { kg: 87.5, target: 5, reps: 5, rir: 2 }, { kg: 80, target: 5, reps: 5 });
  const strongB = blockC('c2', '2027-01-11', 'bench', { kg: 90, target: 3, reps: 3, rir: 3 }, { kg: 82.5, target: 4, reps: 4 });

  it("leaves the owner's TMs alone: his measured sets support squat 140 and bench 92.5 already", () => {
    const dec = [
      blockB('be3', '2026-12-20', 3, 'bench', 72.5, 6, 6, 4),
      blockC('cb', '2026-12-28', 'bench', { kg: 77.5, target: 5, reps: 5, orderedRir: 4 }, { kg: 70, target: 5, reps: 5, rir: 5, orderedRir: 5 }),
      blockB('sq3', '2026-12-21', 3, 'squat', 105, 6, 6, 2),
      blockC('cs', '2026-12-30', 'squat', { kg: 120, target: 5, reps: 5, orderedRir: 4 }, { kg: 107.5, target: 5, reps: 5, rir: 3, orderedRir: 5 }),
    ];
    const last = (id: string) => dec.find((s) => s.id === id)!;
    expect(tmRaise({ lift: 'bench', tmKg: 92.5, sessions: dec, session: last('cb'), since: BREAK_END })).toBeNull();
    expect(tmRaise({ lift: 'squat', tmKg: 140, sessions: dec, session: last('cs'), since: BREAK_END })).toBeNull();
  });

  it('proposes the TM two measured sessions support, at 90 % of the weaker one, rounded down', () => {
    // 87.5 x 5 at 2 left = 107.9 and 90 x 3 at 3 left = 108.0; the weaker, 107.9, x 0.9 = 97.1 → 97.
    const r = tmRaise({ lift: 'bench', tmKg: 92.5, sessions: [strongA, strongB], session: strongB });
    expect(r).toMatchObject({ lift: 'bench', fromKg: 92.5, toKg: 97, sessions: 2 });
    expect(r?.evidenceKg).toBeCloseTo(107.9, 1);
  });

  it('never from one session', () => {
    expect(tmRaise({ lift: 'bench', tmKg: 85, sessions: [strongB], session: strongB })).toBeNull();
  });

  it('moves a TM at most 5 % in one proposal', () => {
    // 85 x 1.05 = 89.25 → 89, though the sets support 97.
    expect(tmRaise({ lift: 'bench', tmKg: 85, sessions: [strongA, strongB], session: strongB })?.toKg).toBe(89);
  });

  it('needs at least a full 2.5 kg step', () => {
    expect(tmRaise({ lift: 'bench', tmKg: 95, sessions: [strongA, strongB], session: strongB })).toBeNull();
    expect(tmRaise({ lift: 'bench', tmKg: 94.5, sessions: [strongA, strongB], session: strongB })?.toKg).toBe(97);
  });

  it('only after the latest break, only within six weeks, and only after a session that carries evidence itself', () => {
    expect(tmRaise({ lift: 'bench', tmKg: 92.5, sessions: [strongA, strongB], session: strongB })).not.toBeNull();
    expect(tmRaise({ lift: 'bench', tmKg: 92.5, sessions: [strongA, strongB], session: strongB, since: '2027-01-05' })).toBeNull();
    const old = { ...strongA, id: 'old', date: '2026-11-20' };
    expect(tmRaise({ lift: 'bench', tmKg: 92.5, sessions: [old, strongB], session: strongB })).toBeNull();
    const unanswered = blockC('c3', '2027-01-18', 'bench', { kg: 85, target: 2, reps: 2 }, { kg: 77.5, target: 3, reps: 3 });
    expect(tmRaise({ lift: 'bench', tmKg: 92.5, sessions: [strongA, strongB, unanswered], session: unanswered })).toBeNull();
  });

  it('PB-4.18: regaining a recent tested max may move it 7.5 % instead of 5 %, still no further than the sets show', () => {
    // 85 x 1.05 = 89.25 → 89 without a peak; with bench 110 tested within the year, 85 x 1.075 = 91.375 → 91.
    const r = tmRaise({ lift: 'bench', tmKg: 85, sessions: [strongA, strongB], session: strongB, peakKg: 110 });
    expect(r).toMatchObject({ toKg: 91, regaining: true });
    // The peak never sets the TM on its own: with the sets supporting 97, a TM of 94.5 still goes only to 97.
    expect(tmRaise({ lift: 'bench', tmKg: 94.5, sessions: [strongA, strongB], session: strongB, peakKg: 110 })?.toKg).toBe(97);
    // No measured sessions, no raise, whatever the peak.
    expect(tmRaise({ lift: 'bench', tmKg: 85, sessions: [strongB], session: strongB, peakKg: 110 })).toBeNull();
    // A TM already at 90 % of the peak is not regaining.
    expect(tmRaise({ lift: 'bench', tmKg: 85, sessions: [strongA, strongB], session: strongB, peakKg: 94 })).toMatchObject({ toKg: 89, regaining: false });
  });

  it('PB-4.18: a tested max counts as recent for a year', () => {
    const prs = [
      { lift: 'bench' as const, kg: 110, date: '2026-07-30' },
      { lift: 'bench' as const, kg: 103, date: '2025-02-15' },
      { lift: 'ohp' as const, kg: 58, date: '2025-08-02' },
    ];
    expect(recentPeak(prs, 'bench', '2027-01-02')).toBe(110);
    expect(recentPeak(prs, 'ohp', '2027-01-02')).toBeNull();
    expect(recentPeak(prs, 'bench', '2027-08-01')).toBeNull();
  });

  it('takes the latest break that has ended', () => {
    expect(evidenceSince([{ end: '2026-11-26' }, { end: '2026-12-14' }, { end: '2027-02-01' }], '2027-01-02')).toBe('2026-12-14');
    expect(evidenceSince(undefined, '2027-01-02')).toBeNull();
  });
});

describe('D-066: the day review', () => {
  const s = blockC('c2', '2027-01-11', 'bench', { kg: 87.5, target: 3, reps: 3, rir: 2 }, { kg: 80, target: 4, reps: 4, rir: 3 });

  it('proposes the raise as a training max change he can untick', () => {
    const items = reviewSession(s, { tmRaise: () => ({ fromKg: 90, toKg: 94 }) });
    const tm = items.find((i) => i.kind === 'tm');
    expect(tm).toMatchObject({ kind: 'tm', lift: 'bench', why: 'strong' });
    expect(tm && tm.kind === 'tm' ? Math.round(90 * tm.factor * 2) / 2 : null).toBe(94);
  });

  it('never proposes a raise on a day he missed or struggled', () => {
    const missed = blockC('m', '2027-01-11', 'bench', { kg: 87.5, target: 3, reps: 2, rir: 0 }, { kg: 80, target: 4, reps: 4, rir: 3 });
    expect(reviewSession(missed, { tmRaise: () => ({ fromKg: 90, toKg: 94 }) }).find((i) => i.kind === 'tm')).toMatchObject({ why: 'miss' });
  });

  it('without a raise the review is as before', () => {
    expect(reviewSession(s, { tmRaise: () => null }).some((i) => i.kind === 'tm')).toBe(false);
    expect(reviewSession(s).some((i) => i.kind === 'tm')).toBe(false);
  });
});
