import { describe, expect, it } from 'vitest';
import { whyMuscle } from './whyLine';
import { EXERCISES } from './exercises';

describe('Story 27 (OBS-3E7166): the why line follows the exercise', () => {
  it('a row reads as mid back, a pulldown as lats, a kickback as triceps, a leg curl as hamstrings', () => {
    expect(whyMuscle('seated-cable-row')).toBe('midBack');
    expect(whyMuscle('lat-pulldown')).toBe('lats');
    expect(whyMuscle('db-kickback')).toBe('triceps');
    expect(whyMuscle('seated-leg-curl')).toBe('hamsGlutes');
    expect(whyMuscle('cable-curl')).toBe('biceps');
    expect(whyMuscle('low-to-high-cable-fly')).toBe('upperChest');
    expect(whyMuscle('cable-fly')).toBe('chest');
    expect(whyMuscle('single-leg-calf-raise')).toBe('calves');
    expect(whyMuscle('cable-lateral-raise')).toBe('shoulders');
    expect(whyMuscle('face-pull')).toBe('rearDelts');
    expect(whyMuscle('back-extension')).toBe('hamsGlutes');
    expect(whyMuscle('single-leg-seated-curl')).toBe('hamsGlutes');
    expect(whyMuscle('incline-db-curl')).toBe('biceps');
  });
  it('covers almost every exercise in the library', () => {
    const ids = Object.keys(EXERCISES).filter((id) => !['squat', 'bench', 'rdl', 'ohp'].includes(id) && !/^pause-|^tempo-/.test(id));
    const missing = ids.filter((id) => whyMuscle(id) === null);
    expect(missing).toEqual([]);
  });
});
