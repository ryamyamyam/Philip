/** Story 35 (D-058): paging Philip's dialog box. */
import { describe, expect, it } from 'vitest';
import { paginate, splitSentences } from './dialogPages';

/** Stand-in for the real measurement: a page fits while it stays under `max` characters. */
const upTo = (max: number) => (s: string) => s.length <= max;

describe('splitSentences', () => {
  it('keeps the punctuation and drops the gaps', () => {
    expect(splitSentences('One. Two! Three?')).toEqual(['One.', 'Two!', 'Three?']);
  });
  it('is empty for blank text', () => {
    expect(splitSentences('   ')).toEqual([]);
  });
});

describe('paginate', () => {
  it('leaves a short line as one page', () => {
    expect(paginate('720 kcal left.', upTo(40))).toEqual(['720 kcal left.']);
  });

  it('cuts between sentences, never mid-clause', () => {
    const text = 'Three straight weeks on plan. The training max goes up. Same on the food.';
    const pages = paginate(text, upTo(40));
    expect(pages).toEqual(['Three straight weeks on plan.', 'The training max goes up.', 'Same on the food.']);
  });

  it('packs as many whole sentences as fit', () => {
    const pages = paginate('One. Two. Three. Four.', upTo(12));
    expect(pages).toEqual(['One. Two.', 'Three. Four.']);
  });

  it('never cuts inside a sentence: an over-long one keeps its own page', () => {
    const pages = paginate('alpha bravo charlie delta echo foxtrot.', upTo(20));
    expect(pages).toEqual(['alpha bravo charlie delta echo foxtrot.']);
  });

  it('gives an over-long sentence its own page rather than sharing one', () => {
    const pages = paginate('Short one. alpha bravo charlie delta echo foxtrot. End.', upTo(20));
    expect(pages).toEqual(['Short one.', 'alpha bravo charlie delta echo foxtrot.', 'End.']);
  });

  it('never loses a word', () => {
    const text = 'Three straight weeks on plan. The training max goes up on squat and bench next cycle, and I want the same discipline on the food.';
    for (const max of [15, 24, 40, 60, 200]) {
      expect(paginate(text, upTo(max)).join(' ')).toBe(text);
    }
  });

  it('keeps a sentence whole even when no page could ever hold it', () => {
    const text = 'short Supercalifragilisticexpialidocious end.';
    expect(paginate(text, upTo(10))).toEqual([text]);
  });

  it('always returns at least one page', () => {
    expect(paginate('', upTo(10))).toEqual(['']);
    expect(paginate('x', () => false)).toEqual(['x']);
  });
});
