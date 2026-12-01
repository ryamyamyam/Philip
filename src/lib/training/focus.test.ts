/** Story 20 (D-043, PB-4.9): Focus → menu changes. */
import { afterEach, describe, expect, it } from 'vitest';
import { PB_FOCUS } from '../playbook/rules';
import { exerciseFor, menuSlot, moreFor, slotKey } from './exercises';
import { BLOCKS, focusStart, planFocus, rangeStatus, settingFor } from './focus';
import { MUSCLES, setFocus, type FocusLevels } from './focusSlots';
import { buildSession, SESSION_BUDGET_MIN } from './session';
import type { Day, Phase, Week } from './program';

const TMS = { squat: 135, bench: 90, rdl: 103.5, ohp: 45 };
const RYAN: FocusLevels = { upperChest: 'more', core: 'more', back: 'grow', shoulders: 'grow', quads: 'maintain', hamsGlutes: 'maintain', calves: 'maintain' };
const PHASES: Phase[] = ['lose', 'maintain', 'gain'];
const week = (cycle: number, w: Week, phase: Phase) => ([1, 2, 3, 4] as Day[]).map((day) => buildSession({ cycle, week: w, day, phase, tms: TMS, weightUnit: 'kg' }));

afterEach(() => setFocus(null));

describe('PB-4.9 Grow everywhere = today’s menu', () => {
  it('no slot changes, and the stored setting builds the exact same sessions', () => {
    for (const phase of PHASES) {
      const p = planFocus({}, { phase });
      expect(p.slots).toEqual({});
      const before = week(1, 1, phase);
      setFocus(settingFor(p, { cycle: 1, week: 1 }, 1));
      expect(week(1, 1, phase)).toEqual(before);
    }
    expect(planFocus(Object.fromEntries(MUSCLES.map((m) => [m, 'grow'])), { phase: 'gain' }).slots).toEqual({});
  });
});

describe('PB-4.9 weekly sets per level', () => {
  for (const phase of PHASES) {
    it(`${phase}: Maintain lands in ${PB_FOCUS.maintain.min}–${PB_FOCUS.maintain.max} or stays where it was below it; Grow more rises toward ${PB_FOCUS.growMore.min}+ at 2x a week; the main lifts stay`, () => {
      const p = planFocus(RYAN, { phase });
      for (const b of p.blocks) {
        for (const m of ['quads', 'hamsGlutes', 'calves'] as const) {
          const a = b.after.sets[m];
          if (b.before.sets[m] > PB_FOCUS.maintain.max) expect(a).toBeGreaterThanOrEqual(PB_FOCUS.maintain.min);
          expect(a).toBeLessThanOrEqual(Math.max(PB_FOCUS.maintain.max, b.before.sets[m]));
          expect(a).toBeLessThanOrEqual(b.before.sets[m]);
        }
        for (const m of ['upperChest', 'core'] as const) {
          expect(b.after.sets[m]).toBeGreaterThan(b.before.sets[m]);
          expect(b.after.days[m]).toBeGreaterThanOrEqual(PB_FOCUS.growMore.minDays);
          expect(b.after.sets[m]).toBeLessThanOrEqual(PB_FOCUS.growMore.max);
        }
        // Grow muscles keep at least today's dose.
        for (const m of ['back', 'shoulders', 'rearDelts', 'arms'] as const) expect(b.after.sets[m]).toBeGreaterThanOrEqual(b.before.sets[m]);
      }
      // Blocks B–D: the main lifts cover the leg floor, so every leg accessory slot is freed and upper chest and core reach the range.
      for (const b of p.blocks.filter((x) => x.block !== 'A')) {
        expect(rangeStatus('more', b.after.sets.upperChest, b.after.days.upperChest)).toBe('ok');
        expect(rangeStatus('more', b.after.sets.core, b.after.days.core)).toBe('ok');
      }
    });
  }
  it('upper chest gets incline press or a cable fly, at least twice a week', () => {
    const p = planFocus(RYAN, { phase: 'gain' });
    setFocus(settingFor(p, { cycle: 1, week: 1 }, 1));
    for (const [i, block] of BLOCKS.entries()) {
      const ids = week(i + 1, 1, 'gain').flatMap((s) => s.exercises.map((e) => e.exerciseId));
      expect(ids.filter((id) => ['incline-db-press', 'incline-bb-press', 'incline-machine-press', 'cable-fly'].includes(id)).length, block).toBeGreaterThanOrEqual(2);
    }
  });
  it('the four Big 4 days, the wave and the main lifts never change', () => {
    const before = week(1, 2, 'gain');
    setFocus(settingFor(planFocus(RYAN, { phase: 'gain' }), { cycle: 1, week: 1 }, 1));
    const after = week(1, 2, 'gain');
    expect(after.map((s) => s.exercises.find((e) => e.slot === 'main'))).toEqual(before.map((s) => s.exercises.find((e) => e.slot === 'main')));
    expect(after.map((s) => s.lift)).toEqual(before.map((s) => s.lift));
  });
  it('the deload week keeps its 2 easy sets', () => {
    setFocus(settingFor(planFocus(RYAN, { phase: 'gain' }), { cycle: 1, week: 1 }, 1));
    for (const s of week(1, 4, 'gain')) for (const e of s.exercises.filter((x) => x.slot !== 'main')) expect(e.prescription).toHaveLength(2);
  });
});

describe('PB-4.9 session budget', () => {
  for (const budgetMin of [SESSION_BUDGET_MIN, 50, 45]) {
    it(`every day stays inside ${budgetMin} min when today's menu did`, () => {
      const p = planFocus(RYAN, { phase: 'gain', budgetMin });
      setFocus(settingFor(p, { cycle: 1, week: 1 }, 1));
      for (const [i, b] of p.blocks.entries()) {
        for (const day of [1, 2, 3, 4] as Day[]) {
          const before = b.before.minutes[day];
          const s = buildSession({ cycle: i + 1, week: 1, day, phase: 'gain', tms: TMS, weightUnit: 'kg', budgetMin });
          if (before <= budgetMin) expect(s.estMinutes, `${b.block} day ${day}`).toBeLessThanOrEqual(budgetMin);
          expect(s.estMinutes).toBe(b.after.minutes[day]);
        }
      }
    });
  }
});

describe('PB-4.9 menu wiring', () => {
  it('applies from its start week only (mid-cycle from the next week)', () => {
    const p = planFocus(RYAN, { phase: 'gain' });
    const before2 = week(1, 2, 'gain');
    const before3 = week(1, 3, 'gain');
    setFocus(settingFor(p, { cycle: 1, week: 3 }, 1));
    expect(week(1, 2, 'gain')).toEqual(before2);
    expect(week(1, 3, 'gain')).not.toEqual(before3);
  });
  it('focusStart: the first program week with nothing logged; after week 4, the next cycle', () => {
    const s = (cycle: number, week: Week, status = 'done') => ({ cycle, week, status });
    expect(focusStart([], 2)).toEqual({ cycle: 2, week: 1 });
    expect(focusStart([s(2, 1), s(2, 2)], 2)).toEqual({ cycle: 2, week: 3 });
    expect(focusStart([s(2, 3, 'in_progress')], 2)).toEqual({ cycle: 2, week: 4 });
    expect(focusStart([s(2, 4, 'skipped'), s(2, 3)], 2)).toEqual({ cycle: 2, week: 4 });
    expect(focusStart([s(2, 4)], 2)).toEqual({ cycle: 3, week: 1 });
  });
  it('a moved slot offers its own options; sticky swaps stay where they still fit, own exercises only in rows that keep their muscle', () => {
    const p = planFocus(RYAN, { phase: 'gain' });
    setFocus(settingFor(p, { cycle: 1, week: 1 }, 1));
    const key = Object.keys(p.slots).find((k) => p.slots[k]!.kind === 'moved' && k.endsWith('-B'))!;
    const f = p.slots[key]!;
    const [, d, slot, block] = /^D(\d)-(A1|A2|B)-([ABCD])$/.exec(key)!;
    const day = Number(d) as Day;
    const m = menuSlot(day, slot as 'A1', block as 'B');
    expect(m.pick).toBe(f.pick);
    expect([m.repMin, m.repMax]).toEqual([f.repMin, f.repMax]);
    // His old leg swap no longer fits → Philip's new pick; a swap among the new options sticks.
    expect(exerciseFor(day, slot as 'A1', block as 'B', { [slotKey(day, slot as 'A1', block as 'B')]: 'hack-squat' })).toBe(f.pick);
    expect(exerciseFor(day, slot as 'A1', block as 'B', { [slotKey(day, slot as 'A1', block as 'B')]: f.swaps![0] as 'leg-press' })).toBe(f.swaps![0]);
    expect(moreFor(day, slot as 'A1', block as 'B').some((id) => id.startsWith('custom-'))).toBe(false);
  });
});
