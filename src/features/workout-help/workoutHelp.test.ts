import { describe, expect, it } from 'vitest';
import type { WorkoutSession } from '../../db/types';
import { buildSession, estimateMinutes } from '../../lib/training/session';
import type { LiftId } from '../../lib/training/program';
import { lastSetMinutes, personalPace, realMinutes } from './pace';
import { fitPlan } from './fit';
import { feltOffLast, painStreak, tipFor } from './feel';
import { fitStrings } from './internal/i18n';

const TMS: Record<LiftId, number> = { squat: 135, bench: 90, rdl: 103.5, ohp: 45 };
const plan = buildSession({ cycle: 1, week: 1, day: 2, phase: 'gain', tms: TMS });

function done(i: number, est: number, realMin: number, extra: Partial<WorkoutSession> = {}): WorkoutSession {
  const start = 1_800_000_000_000 + i * 86_400_000;
  return {
    id: `s${i}`, date: `2026-12-${String(i).padStart(2, '0')}`, cycle: 1, block: 'A', week: 1, day: 2, status: 'done', estMinutes: est,
    startedAt: start, finishedAt: start + 5 * 3_600_000,
    exercises: [{ slot: 'main', exerciseId: 'bench', swappedFrom: null, note: '', prescription: [], actual: [{ order: 0, kg: 60, reps: 5, done: true, pain: false, doneAt: start + realMin * 60_000 }] }],
    ...extra,
  } as WorkoutSession;
}

describe('Story 32 pace (PB-5.8)', () => {
  it('reads the last ticked set, not a forgotten end time', () => {
    expect(lastSetMinutes(done(1, 50, 80))).toBeCloseTo(80);
  });
  it('needs 3 sessions, takes the median, clamps to 0.8–2', () => {
    expect(personalPace([done(1, 50, 80), done(2, 50, 70)])).toEqual({ factor: 1, sessions: 0 });
    expect(personalPace([done(1, 50, 80), done(2, 50, 70), done(3, 50, 75)])).toEqual({ factor: 1.5, sessions: 3 });
    expect(personalPace([done(1, 50, 140), done(2, 50, 140), done(3, 50, 140)]).factor).toBe(2);
    // A session left open for hours (ratio > 3) is ignored.
    expect(personalPace([done(1, 50, 80), done(2, 50, 70), done(3, 50, 75), done(4, 50, 400)]).sessions).toBe(3);
  });
  it('shows his own estimate until the pace is known, then rounds up to 5', () => {
    expect(realMinutes(54, { factor: 1, sessions: 0 })).toBe(54);
    expect(realMinutes(54, { factor: 1.46, sessions: 5 })).toBe(80);
  });
});

describe('Story 32 fit (PB-5.8)', () => {
  const pace = { factor: 1.5, sessions: 5 };
  const level = (e: { slot: string }) => (e.slot === 'A2' ? ('more' as const) : e.slot === 'B' ? ('maintain' as const) : ('grow' as const));
  it('never cuts the main lift and drops Maintain work first', () => {
    const f = fitPlan(plan, { minutes: 45 }, pace, level);
    expect(f.plan.exercises[0]).toEqual(plan.exercises[0]);
    expect(f.plan.exercises.some((e) => e.slot === 'B')).toBe(false);
    expect(f.minutes).toBeLessThanOrEqual(45);
    expect(f.over).toBe(false);
    expect(f.plan.estMinutes).toBe(estimateMinutes(f.plan.exercises));
  });
  it('a long window keeps the full plan', () => {
    const f = fitPlan(plan, { minutes: 240 }, pace, level);
    expect(f.plan.exercises).toHaveLength(plan.exercises.length);
    expect(f.dropped).toEqual([]);
  });
  it('Low battery keeps the main lift and the top Focus accessory', () => {
    const f = fitPlan(plan, { minutes: 35, low: true }, { factor: 1, sessions: 0 }, level);
    expect(f.plan.exercises.map((e) => e.slot)).toEqual(['main', 'A2']);
  });
  it('says when even the main lift runs over', () => {
    expect(fitPlan(plan, { minutes: 30 }, { factor: 2, sessions: 5 }, level).over).toBe(true);
  });
});

describe('Story 32 feel and pain', () => {
  const s = (i: number, ex: Partial<WorkoutSession['exercises'][number]>) =>
    done(i, 50, 60, { exercises: [{ slot: 'A2', exerciseId: 'incline-db-press', swappedFrom: null, note: '', prescription: [], actual: [{ order: 0, kg: 20, reps: 10, done: true, pain: false, copiedFromOrder: false }], ...ex }] });
  it('remembers "Didn\'t feel it here" from the last time only', () => {
    expect(feltOffLast([s(1, { feltOff: true })], 'incline-db-press')).toBe(true);
    expect(feltOffLast([s(1, { feltOff: true }), s(2, {})], 'incline-db-press')).toBe(false);
  });
  it('pain twice in the last three sessions raises the line', () => {
    const pain = { actual: [{ order: 0, kg: 20, reps: 10, done: true, pain: true, copiedFromOrder: false }] };
    expect(painStreak([s(1, pain), s(2, {}), s(3, {})], 'incline-db-press')).toBeNull();
    expect(painStreak([s(1, pain), s(2, pain), s(3, {})], 'incline-db-press')).toEqual({ hits: 2, of: 3 });
  });
  it('upper chest gets the incline fix', () => {
    expect(tipFor('upperChest')).toBe('tip.upperChest');
    expect(tipFor(null)).toBe('tip.default');
  });
  it('copy has no emoji', () => {
    for (const v of Object.values(fitStrings)) expect(v).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});
