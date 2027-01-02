/**
 * Story 21 (D-044, PB-4.9 update): no fixed exercise count. Days fill up to his minutes, only toward each
 * muscle's weekly aim (per calendar week at his days a week), within the per-muscle caps; Maintain is
 * raised to its floor; suggestions are re-runs of the planner.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { PB_FOCUS } from '../playbook/rules';
import { isExtraSlot } from './exercises';
import { planBlock, planFocus, settingFor, suggestFor, weekFactor, weeklyShortfall } from './focus';
import { MUSCLES, setFocus, type FocusLevels, type Muscle } from './focusSlots';
import { buildSession } from './session';
import { DAY_LIFT, type Day } from './program';

const TMS = { squat: 135, bench: 90, rdl: 103.5, ohp: 45 };
/** His Focus on 1 Dec 2026 (screenshots). */
const RYAN: FocusLevels = { upperChest: 'more', chest: 'maintain', lats: 'grow', midBack: 'grow', shoulders: 'more', rearDelts: 'grow', arms: 'more', core: 'more', quads: 'maintain', hamsGlutes: 'maintain', calves: 'maintain' };
const MORE = MUSCLES.filter((m) => RYAN[m] === 'more');
const wk = (n: number, f: number) => n * f;

afterEach(() => setFocus(null));

describe('Story 21: weekly = calendar week at his days a week', () => {
  it('days ÷ 4 rotations a week', () => {
    expect(weekFactor(3)).toBe(0.75);
    expect(weekFactor(4)).toBe(1);
    expect(weekFactor(5)).toBe(1.25);
    expect(weekFactor(undefined)).toBe(1);
  });
  // D-066: at 60 min this no longer fits. The press now counts half for shoulders, so the plan adds the side-delt
  // sets it used to skip, and B and D run short on time. 65 min fits every aim again.
  it('at 5 days × 65 min every Grow more aim is met per calendar week, twice a week or more', () => {
    for (const b of planFocus(RYAN, { phase: 'gain', budgetMin: 65, daysPerWeek: 5 }).blocks) {
      for (const m of MORE) {
        expect(wk(b.after.sets[m], b.factor), `${b.block} ${m}`).toBeGreaterThanOrEqual(PB_FOCUS.growMore.min);
        expect(wk(b.after.days[m], b.factor), `${b.block} ${m}`).toBeGreaterThanOrEqual(PB_FOCUS.growMore.minDays);
      }
      expect(b.short).toEqual({});
    }
  });
  it('fewer days a week needs more per session: at 3 days some aims stay short, and say why', () => {
    const b = planBlock(RYAN, 'B', { phase: 'gain', budgetMin: 60, daysPerWeek: 3 });
    expect(Object.keys(b.short).length).toBeGreaterThan(0);
    for (const r of Object.values(b.short)) expect(['time', 'cap']).toContain(r);
    expect(weeklyShortfall(RYAN, b)).toBeGreaterThan(0);
  });
});

describe('Story 21: time decides the number of exercises, never padding', () => {
  for (const min of [45, 60, 75]) {
    it(`every day stays inside ${min} min (as built, with no trims)`, () => {
      const p = planFocus(RYAN, { phase: 'gain', budgetMin: min, daysPerWeek: 4 });
      for (const [i, b] of p.blocks.entries()) {
        setFocus(settingFor(p, { cycle: 1, week: 1 }, 1));
        for (const day of [1, 2, 3, 4] as Day[]) {
          const s = buildSession({ cycle: i + 1, week: 1, day, phase: 'gain', tms: TMS, weightUnit: 'kg', budgetMin: min });
          expect(s.estMinutes, `${b.block} day ${day}`).toBeLessThanOrEqual(min);
          expect(s.trims.filter((x) => x === 'dropExtra'), `${b.block} day ${day}`).toEqual([]);
        }
      }
    });
  }
  it('more minutes add exercises only while an aim is unmet; past that nothing is added', () => {
    const at = (min: number) => planBlock(RYAN, 'B', { phase: 'gain', budgetMin: min, daysPerWeek: 4 });
    const extras = (b: ReturnType<typeof at>) => Object.keys(b.slots).filter((k) => /-C\d-/.test(k)).length;
    expect(extras(at(60))).toBeGreaterThanOrEqual(extras(at(45)));
    const a = at(80);
    const b = at(90);
    expect(weeklyShortfall(RYAN, a)).toBe(0);
    expect(extras(b)).toBe(extras(a));
    expect(b.after.sets).toEqual(a.after.sets);
    // Extra exercises only ever train a Grow more muscle or a Maintain floor.
    for (const [k, f] of Object.entries(b.slots)) if (/-C\d-/.test(k)) expect(['more', 'maintain']).toContain(RYAN[f.muscle]);
  });
  it('at most 10 hard sets for one muscle in one session; 2 to 5 sets an exercise', () => {
    const p = planFocus(RYAN, { phase: 'gain', budgetMin: 90, daysPerWeek: 3 });
    setFocus(settingFor(p, { cycle: 1, week: 1 }, 1));
    for (const [i, b] of p.blocks.entries()) {
      for (const day of [1, 2, 3, 4] as Day[]) {
        const s = buildSession({ cycle: i + 1, week: 1, day, phase: 'gain', tms: TMS, weightUnit: 'kg', budgetMin: 90 });
        for (const e of s.exercises.filter((x) => x.slot !== 'main')) {
          const n = e.prescription.length;
          expect(n, `${b.block} D${day} ${e.slot}`).toBeGreaterThanOrEqual(PB_FOCUS.minSlotSets);
          expect(n, `${b.block} D${day} ${e.slot}`).toBeLessThanOrEqual(PB_FOCUS.maxSlotSets);
        }
        const per: Partial<Record<Muscle, number>> = {};
        for (const [k, f] of Object.entries(b.slots)) {
          const [d] = k.split('-');
          if (d === `D${day}`) per[f.muscle] = (per[f.muscle] ?? 0) + f.sets;
        }
        void DAY_LIFT;
        for (const m of MORE) expect(per[m] ?? 0, `${b.block} D${day} ${m}`).toBeLessThanOrEqual(PB_FOCUS.maxPerSession);
      }
    }
  });
});

describe('Story 21: Maintain floor and extra slots in sessions', () => {
  it('Maintain raises a muscle to its floor (calves 3 → 4 a week), or says it is out of time', () => {
    for (const b of planFocus(RYAN, { phase: 'gain', budgetMin: 60, daysPerWeek: 4 }).blocks) {
      if (b.short.calves) expect(b.short.calves).toBe('time');
      else expect(b.after.sets.calves, b.block).toBeGreaterThanOrEqual(PB_FOCUS.maintain.min);
    }
    // With the time for it, every block reaches the floor.
    for (const b of planFocus(RYAN, { phase: 'gain', budgetMin: 75, daysPerWeek: 4 }).blocks) expect(b.after.sets.calves, b.block).toBeGreaterThanOrEqual(PB_FOCUS.maintain.min);
  });
  it('extra slots show up in the session after B, and never in the deload week', () => {
    const p = planFocus(RYAN, { phase: 'gain', budgetMin: 60, daysPerWeek: 4 });
    setFocus(settingFor(p, { cycle: 1, week: 1 }, 1));
    const all = ([1, 2, 3, 4] as Day[]).flatMap((day) => buildSession({ cycle: 2, week: 1, day, phase: 'gain', tms: TMS, weightUnit: 'kg' }).exercises);
    expect(all.some((e) => isExtraSlot(e.slot))).toBe(true);
    const deload = ([1, 2, 3, 4] as Day[]).flatMap((day) => buildSession({ cycle: 2, week: 4, day, phase: 'gain', tms: TMS, weightUnit: 'kg' }).exercises);
    expect(deload.some((e) => isExtraSlot(e.slot))).toBe(false);
  });
  it('less time than the plan was made for drops extra exercises, last first', () => {
    const p = planFocus(RYAN, { phase: 'gain', budgetMin: 75, daysPerWeek: 4 });
    setFocus(settingFor(p, { cycle: 1, week: 1 }, 1));
    const s = buildSession({ cycle: 2, week: 1, day: 2, phase: 'gain', tms: TMS, weightUnit: 'kg', budgetMin: 40 });
    expect(s.trims).toContain('dropExtra');
  });
});

describe('Story 21: suggestions are re-runs of the planner', () => {
  it('at 3 days × 60 min Philip offers changes that help, each with its own plan', () => {
    const ctx = { phase: 'gain' as const, budgetMin: 60, daysPerWeek: 3 };
    const cur = planBlock(RYAN, 'B', ctx);
    const list = suggestFor(RYAN, ctx, 'B', cur);
    expect(list.length).toBeGreaterThan(0);
    for (const s of list) {
      expect(s.left).toBeLessThan(weeklyShortfall(RYAN, cur));
      if (s.kind === 'minutes') expect(s.plan).toEqual(planBlock(RYAN, 'B', { ...ctx, budgetMin: s.to }));
      if (s.kind === 'days') expect(s.plan).toEqual(planBlock(RYAN, 'B', { ...ctx, daysPerWeek: s.to }));
    }
  });
  it('nothing to suggest when every aim is met', () => {
    const ctx = { phase: 'gain' as const, budgetMin: 65, daysPerWeek: 5 };
    expect(suggestFor(RYAN, ctx, 'B', planBlock(RYAN, 'B', ctx))).toEqual([]);
  });
});
