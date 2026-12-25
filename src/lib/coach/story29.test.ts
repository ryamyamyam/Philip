/** Story 29 (D-052): Philip's prompts and replies (setTm, brief). */
import { describe, expect, it } from 'vitest';
import { askPrompt, parseAskReply, parseSetTm } from './memory';
import { buildBrief, type BriefInput } from './brief';
import { tmFromSet } from '../training/setupEstimate';
import { epley, tmFromOneRm } from '../training/program';
import { tg } from '../../i18n/goal';
import { insightPrompt, type Insight } from '../../features/insights/insights';

const ctx = { blank: ['bench' as const], question: 'my bench is stuck at 100 kg for 5' };

describe('Story 29 item 8: setTm from chat', () => {
  it('a valid proposal for a blank lift, computed as setup computes it', () => {
    const r = parseAskReply({ message: 'Put it up for you.', setTm: [{ lift: 'bench', kg: 100, reps: 5 }] }, ctx)!;
    expect(r.setTm).toHaveLength(1);
    expect(r.setTm[0]).toMatchObject({ lift: 'bench', kg: 100, reps: 5 });
    // SetupView: a recent hard set → Epley → the TM share, rounded to 0.5 kg.
    expect(r.setTm[0]!.tmKg).toBe(tmFromSet(100, 5)!.tm);
    expect(r.setTm[0]!.tmKg).toBe(tmFromOneRm(epley(100, 5)));
  });

  it('a lift that is already set is ignored', () => {
    expect(parseSetTm({ setTm: [{ lift: 'squat', kg: 100, reps: 5 }] }, { blank: ['bench'], question: 'squat 100 kg for 5' })).toEqual([]);
  });

  it('out of setup ranges is ignored', () => {
    expect(parseSetTm({ setTm: [{ lift: 'bench', kg: 100, reps: 40 }] }, { blank: ['bench'], question: 'bench 100 for 40' })).toEqual([]);
    expect(parseSetTm({ setTm: [{ lift: 'bench', kg: -100, reps: 5 }] }, { blank: ['bench'], question: 'bench -100 for 5' })).toEqual([]);
    expect(parseSetTm({ setTm: [{ lift: 'bench', kg: 100, reps: 2.5 }] }, { blank: ['bench'], question: 'bench 100 for 2.5' })).toEqual([]);
  });

  it('numbers he did not type are ignored; lb he typed is fine', () => {
    expect(parseSetTm({ setTm: [{ lift: 'bench', kg: 110, reps: 5 }] }, ctx)).toEqual([]);
    expect(parseSetTm({ setTm: [{ lift: 'bench', kg: 100, reps: 3 }] }, ctx)).toEqual([]);
    const lb = parseSetTm({ setTm: [{ lift: 'bench', kg: 102.06, reps: 5 }] }, { blank: ['bench'], question: 'bench 225 lb x 5' });
    expect(lb).toHaveLength(1);
  });

  it('unknown lifts, junk and no context give nothing', () => {
    expect(parseSetTm({ setTm: [{ lift: 'curl', kg: 20, reps: 5 }] }, { blank: ['bench'], question: 'curl 20 for 5' })).toEqual([]);
    expect(parseSetTm({ setTm: 'bench' }, ctx)).toEqual([]);
    expect(parseAskReply({ message: 'Hi', setTm: [{ lift: 'bench', kg: 100, reps: 5 }] })!.setTm).toEqual([]);
  });

  it('the prompt allows setTm only for lifts listed as not set yet', () => {
    const p = askPrompt('Training maxes now (kg): bench not set yet (calibrated on its day).', [], 'my bench is stuck at 100 kg for 5');
    expect(p).toContain('"setTm"');
    expect(p).toContain('not set yet');
  });
});

describe('Story 29 item 7: prompts name buttons by their current labels', () => {
  const insight: Insight = { period: 'week', from: '2026-12-08', to: '2026-12-14', days: 7, food: null, training: { done: 2, planned: 4 }, lifts: [], weight: null, rest: null };
  const prompts = { ask: askPrompt('brief', [], 'Should I eat more?'), insight: insightPrompt(insight, 'brief') };
  it.each(Object.entries(prompts))('%s prompt: "Update goals" is the replan button label', (_name, p) => {
    expect(p).toContain(`"${tg('replan.button')}"`);
    expect(p).not.toContain('Re-plan with Philip');
  });
});

describe('Story 29 item 14: brief in the lifter\'s unit; his numbers in the answer', () => {
  const brief = (unit: 'kg' | 'lb') => {
    const input: BriefInput = {
      today: '2026-12-15',
      profile: null,
      weights: [],
      food: null,
      currentCycle: 1,
      cycles: [],
      tmHistory: [
        { lift: 'bench', tmKg: 100, effectiveCycle: 1, reason: 'setup', createdAt: 1 },
        { lift: 'squat', tmKg: 140, effectiveCycle: 1, reason: 'setup', createdAt: 1 },
        { lift: 'rdl', tmKg: 120, effectiveCycle: 1, reason: 'unrated', createdAt: 1 },
      ],
      sessions: [],
      notes: [],
      chat: [],
      name: (id) => id,
      unit,
    };
    return buildBrief(input);
  };

  it('loads in lb with the unit on every value; a blank lift reads "not set yet"', () => {
    const b = brief('lb');
    expect(b).toContain('Lifting loads are in lb');
    expect(b).toContain('bench 220.5 lb');
    expect(b).toContain('squat 308.6 lb');
    expect(b).toContain('ohp not set yet (calibrated on its day)');
    expect(b).not.toContain('(kg)');
    expect(b).not.toContain('bench ?');
    // Item 1: a TM held for want of a logged RIR says so.
    expect(b).toContain("weren't logged (not a stall): rdl");
  });

  it('the prompt from a stored brief carries his number, his unit and the right button label', () => {
    const q = 'Can I bench 225 for 5 next week?';
    const p = askPrompt(brief('lb'), [], q);
    expect(p).toContain('225');
    expect(p).toContain('lb');
    expect(p).toContain('If the lifter gives a number in this message, your answer must use it.');
    expect(p).toContain(`"${tg('replan.button')}"`);
    expect(p.trim().endsWith(`Lifter: ${q}`)).toBe(true);
  });

  it('kg lifters keep kg', () => {
    expect(brief('kg')).toContain('bench 100 kg');
  });
});
