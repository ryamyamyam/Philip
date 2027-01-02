/**
 * D-066 (PB-4.9 update): "shoulders" in Focus is the side delt, and the overhead press now counts half a set
 * toward it. Counted in full, four press sets stood in for side-delt work, so a Grow-more shoulder plan gave
 * about 10 lateral-raise sets on 2 days (the owner logged 3 to 9 a week from Nov 9 to Dec 28). Plans are
 * also counted on the phase-in table, and a focus from the older planner is marked for a re-plan.
 */
import { describe, expect, it } from 'vitest';
import { countWeek, MAIN_SHARE, planFocus, settingFor } from './focus';
import { FOCUS_PLANNER, setFocus, type FocusLevels } from './focusSlots';
import { migrateFocus } from './focusMigrate';
import { focus as readFocus } from './backup/program';
import { buildSession } from './session';
import { PB_FOCUS } from '../playbook/rules';

// The owner's levels (Jan 2027): side delts, upper chest, lats and core on Grow more.
const LEVELS: FocusLevels = { upperChest: 'more', shoulders: 'more', core: 'more', lats: 'more', calves: 'maintain', quads: 'maintain', hamsGlutes: 'maintain', midBack: 'grow' };
const CTX = { phase: 'gain' as const, budgetMin: 70, daysPerWeek: 4 };
const TMS = { squat: 140, bench: 92.5, rdl: 104, ohp: 52 };
const LAT = /lateral-raise/;
const UPPER = new Set(['incline-db-press', 'incline-bb-press', 'incline-machine-press', 'low-to-high-cable-fly']);

/** The direct work one week of a block prescribes, with the plan in force. */
function direct(block: 'A' | 'B' | 'C' | 'D') {
  const plan = planFocus(LEVELS, CTX);
  setFocus({ levels: LEVELS, from: { cycle: 0, week: 1 }, slots: plan.slots, setAt: 0 });
  try {
    const cycle = { A: 1, B: 2, C: 3, D: 4 }[block];
    const out = { side: 0, sideDays: new Set<number>(), upper: 0, upperDays: new Set<number>() };
    for (const day of [1, 2, 3, 4] as const) {
      const s = buildSession({ cycle, week: 1, day, phase: 'gain', tms: TMS, budgetMin: 70, effort: 'phaseIn' });
      for (const e of s.exercises) {
        const n = e.prescription.filter((p) => p.kind !== 'warmup').length;
        if (LAT.test(e.exerciseId)) (out.side += n), out.sideDays.add(day);
        if (UPPER.has(e.exerciseId)) (out.upper += n), out.upperDays.add(day);
      }
    }
    return out;
  } finally {
    setFocus(null);
  }
}

describe('D-066 / PB-4.9 update: side delts and upper chest get their sets', () => {
  it('the press counts half toward shoulders, the other main lifts in full', () => {
    expect(MAIN_SHARE).toEqual({ squat: 1, bench: 1, rdl: 1, ohp: PB_FOCUS.pressShare });
    expect(PB_FOCUS.pressShare).toBe(0.5);
    const ohpDay = [buildSession({ cycle: 3, week: 1, day: 4, phase: 'gain', tms: TMS, effort: 'full' })];
    const c = countWeek(ohpDay, 'C', null);
    const press = ohpDay[0]!.exercises.find((e) => e.slot === 'main')!;
    const raises = ohpDay[0]!.exercises.filter((e) => LAT.test(e.exerciseId)).reduce((n, e) => n + e.prescription.length, 0);
    const hardPress = press.prescription.filter((p) => p.kind !== 'warmup' && p.rir <= 4).length;
    expect(c.sets.shoulders).toBe(raises + hardPress * 0.5);
  });

  for (const block of ['A', 'B', 'C', 'D'] as const) {
    it(`Block ${block}: at 70 min, 4 days, at least 13 lateral-raise sets on 3 days and 14 upper-chest sets`, () => {
      const d = direct(block);
      expect(d.side).toBeGreaterThanOrEqual(13);
      expect(d.sideDays.size).toBeGreaterThanOrEqual(3);
      expect(d.upper).toBeGreaterThanOrEqual(PB_FOCUS.growMore.min);
      expect(d.upperDays.size).toBeGreaterThanOrEqual(PB_FOCUS.growMore.minDays);
    });
  }

  it('the plan stays inside his minutes and misses no aim', () => {
    for (const b of planFocus(LEVELS, CTX).blocks) {
      expect(b.short).toEqual({});
      for (const m of Object.values(b.after.minutes)) expect(m).toBeLessThanOrEqual(70);
    }
  });
});

describe('D-066: a focus from the older planner asks to be re-planned', () => {
  const old = { levels: LEVELS, from: { cycle: 2, week: 2 as const }, slots: {}, setAt: 1 };

  it('marks it once, and leaves an all-Grow focus alone', () => {
    expect(migrateFocus(old)).toMatchObject({ replan: true });
    const marked = migrateFocus(old)!;
    expect(migrateFocus(marked)).toBe(marked);
    const allGrow = { ...old, levels: { shoulders: 'grow' as const } };
    expect(migrateFocus(allGrow)).toBe(allGrow);
  });

  it('a confirmed plan carries the current planner, so it is not marked again, and a backup keeps it', () => {
    const f = settingFor(planFocus(LEVELS, CTX), { cycle: 3, week: 2 }, 5);
    expect(f.planner).toBe(FOCUS_PLANNER);
    expect(migrateFocus(f)).toBe(f);
    expect(readFocus(JSON.parse(JSON.stringify(f)), 'focus').planner).toBe(FOCUS_PLANNER);
  });
});
