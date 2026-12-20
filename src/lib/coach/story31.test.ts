/** Story 31 (D-054): Talk to Philip reads today's intake (OBS-466B8D), never cuts a reply mid-word (OBS-DF7381). */
import { describe, expect, it } from 'vitest';
import { buildBrief, type BriefInput } from './brief';
import { askPrompt, fitReply, fixButtonName, parseAskReply } from './memory';
import { REPLAN_LABEL } from '../../i18n/labels';

const input = (food: BriefInput['food']): BriefInput => ({
  today: '2026-12-17',
  profile: { sex: 'male', birthDate: null, heightCm: null, bodyFatPct: null, targetWeightKg: null, targetBodyFatPct: null },
  weights: [],
  food,
  currentCycle: 0,
  cycles: [],
  tmHistory: [],
  sessions: [],
  notes: [],
  chat: [],
  name: (id) => id,
  unit: 'kg',
});
const target = { calories: 2800, proteinG: 160, fatG: 70, carbsG: 380 };

describe('OBS-466B8D: today so far', () => {
  it("today's kcal and macros against the target, and what is left", () => {
    const b = buildBrief(input({ days: [{ date: '2026-12-17', calories: 2100, proteinG: 120, fatG: 60, carbsG: 250, items: 3 }], target }));
    expect(b).toContain('Today so far (2026-12-17): 2100 of 2800 kcal, protein 120 of 160 g, fat 60 of 70 g, carbs 250 of 380 g from 3 logged items; left 700 kcal.');
  });
  it('nothing logged yet still gives the target', () => {
    expect(buildBrief(input({ days: [], target }))).toContain('Today so far (2026-12-17): nothing logged yet; target 2800 kcal');
  });
  it('the prompt names the button exactly and points to today\'s line', () => {
    const p = askPrompt('brief', [], 'q');
    expect(p).toContain(`named exactly "${REPLAN_LABEL}"`);
    expect(p).toContain('"Today so far"');
  });
  it('an old button name in a reply is replaced', () => {
    expect(fixButtonName('tap "Re-plan with Philip" above.')).toBe(`tap "${REPLAN_LABEL}" above.`);
  });
});

describe('OBS-DF7381: replies are not cut mid-word', () => {
  const sentence = 'Keep the reps clean and the rest honest. ';
  it('an 1100-character reply is kept whole', () => {
    const text = sentence.repeat(27).trim();
    expect(text.length).toBeGreaterThan(1000);
    expect(parseAskReply({ message: text })!.message).toBe(text);
  });
  it('a 1500-character reply ends at a full stop', () => {
    const out = fitReply(sentence.repeat(37).trim());
    expect(out.length).toBeLessThanOrEqual(1200);
    expect(out.endsWith('.')).toBe(true);
  });
});
