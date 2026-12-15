/** Story 29 (D-052): Philip's prompts and replies (setTm, brief). */
import { describe, expect, it } from 'vitest';
import { askPrompt, parseAskReply, parseSetTm } from './memory';
import { tmFromSet } from '../training/setupEstimate';
import { epley, tmFromOneRm } from '../training/program';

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
