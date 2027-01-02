/** D-067: the definition layer follows body fat, and its lines sit on the torso of every render. */
import { describe, expect, it } from 'vitest';
import { blendLimbs, blendSide, definitionOf, definitionShapes, frontPoint, sideShapes, type DefGroup } from './definition';
import { RENDER_LIMBS, RENDER_SIDE, LIMB_Y, SIDE_Y } from './renderLimbs';
import { RENDER_RINGS } from './renderRings';

const LEAN: readonly DefGroup[] = ['shoulder', 'arm', 'quad', 'sartorius', 'knee', 'calf', 'taper', 'veins', 'cleft', 'alba', 'upper', 'lower', 'sides', 'vline', 'serratus'];

describe('how strongly each part shows', () => {
  it('every lean-side line grows as body fat drops, and none falls below a fatter reading', () => {
    const levels = [35, 28, 22, 18, 16, 14, 12, 10, 8, 6];
    for (const g of LEAN) {
      const v = levels.map((bf) => definitionOf(bf, 21)[g]);
      expect(v).toEqual([...v].sort((a, b) => a - b));
    }
    // The pec line too, until it comes back as a chest fold at a high body fat.
    const pec = [24, 20, 16, 12, 8].map((bf) => definitionOf(bf, 21).pec);
    expect(pec).toEqual([...pec].sort((a, b) => a - b));
    expect(definitionOf(34, 21).pec).toBeGreaterThan(definitionOf(24, 21).pec);
  });

  it('two readings a few points apart draw visibly apart, where one render would not', () => {
    const a = definitionOf(12, 21.5);
    const b = definitionOf(16.4, 21.5);
    expect(a.upper - b.upper).toBeGreaterThan(0.3);
    expect(a.sides - b.sides).toBeGreaterThan(0.3);
  });

  it('abs are gone at a high body fat, and the fat folds are gone when lean', () => {
    const fat = definitionOf(32, 21);
    const lean = definitionOf(9, 21);
    for (const g of ['upper', 'lower', 'sides', 'vline', 'serratus'] as const) expect(fat[g]).toBe(0);
    expect(lean.belly).toBe(0);
    expect(lean.handle).toBe(0);
    expect(fat.belly).toBeGreaterThan(0.5);
  });

  it('veins show only at the very lean end, and limbs keep their lines longer than the abs', () => {
    expect(definitionOf(8, 21).veins).toBeGreaterThan(0.5);
    expect(definitionOf(11, 21).veins).toBe(0);
    expect(definitionOf(17, 21).arm).toBeGreaterThan(definitionOf(17, 21).upper);
  });

  it('more muscle draws deeper lines at the same body fat', () => {
    expect(definitionOf(10, 23).upper).toBeGreaterThan(definitionOf(10, 17).upper);
  });

  it('stays between 0 and 1 for impossible readings', () => {
    for (const bf of [-5, 0, 3, 60, 99]) {
      for (const v of Object.values(definitionOf(bf, 40))) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('where the lines go', () => {
  it('puts the navel where it shows on the one render that has one', () => {
    // l17-f09, measured on the image: x 57.6, y 86.7.
    const [x, y] = frontPoint(RENDER_RINGS['l17-f09']!, 9, 0, 85.2);
    expect(Math.abs(x - 57.6)).toBeLessThan(1.5);
    expect(Math.abs(y - 86.7)).toBeLessThan(1.5);
  });

  it('keeps every line inside the torso of every render', () => {
    for (const [key, rings] of Object.entries(RENDER_RINGS)) {
      const fmi = Number(key.slice(5, 7));
      const { strokes, lights } = definitionShapes(rings, fmi);
      expect(strokes.length).toBeGreaterThan(20);
      const xs = strokes.flatMap((s) => [...s.d.matchAll(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)].map((m) => [Number(m[1]), Number(m[2])] as const));
      for (const [x, y] of xs) {
        expect(y).toBeGreaterThan(46);
        expect(y).toBeLessThan(106);
        expect(x).toBeGreaterThan(rings.hips[0] - rings.hips[2] - 1);
        expect(x).toBeLessThan(rings.hips[0] + rings.hips[2] + 1);
      }
      for (const l of lights) expect(l.rx).toBeGreaterThan(0);
    }
  });

  it('the midline turns with the body: it sits right of the torso middle, further on a rounder belly', () => {
    const lean = frontPoint(RENDER_RINGS['l21-f02']!, 2, 0, 80)[0] - RENDER_RINGS['l21-f02']!.waist[0];
    const fat = frontPoint(RENDER_RINGS['l21-f09']!, 9, 0, 80)[0] - RENDER_RINGS['l21-f09']!.waist[0];
    expect(lean).toBeGreaterThan(3);
    expect(fat).toBeGreaterThan(lean);
  });
});

describe('the arms and legs', () => {
  it('every render has both arms and both legs, each with a positive width at every height', () => {
    expect(Object.keys(RENDER_LIMBS).sort()).toEqual(Object.keys(RENDER_RINGS).sort());
    for (const set of Object.values(RENDER_LIMBS)) {
      for (const [k, ys] of [['nearArm', LIMB_Y.arm], ['farArm', LIMB_Y.arm], ['nearLeg', LIMB_Y.leg], ['farLeg', LIMB_Y.leg]] as const) {
        expect(set[k].length).toBe(ys.length);
        for (const [lo, hi] of set[k]) expect(hi - lo).toBeGreaterThan(3);
      }
    }
  });

  it('puts every limb line inside some limb or the torso, never on the backdrop', () => {
    for (const [key, rings] of Object.entries(RENDER_RINGS)) {
      const limbs = RENDER_LIMBS[key]!;
      const torsoOnly = definitionShapes(rings, Number(key.slice(5, 7))).strokes.length;
      const all = definitionShapes(rings, Number(key.slice(5, 7)), limbs).strokes;
      expect(all.length).toBeGreaterThan(torsoOnly + 10);
      for (const s of all.slice(torsoOnly)) {
        for (const m of s.d.matchAll(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)) {
          const x = Number(m[1]);
          expect(x).toBeGreaterThan(10);
          expect(x).toBeLessThan(100);
        }
      }
    }
  });

  it('a blend of two renders sits between them', () => {
    const a = RENDER_LIMBS['l19-f02']!;
    const b = RENDER_LIMBS['l19-f06']!;
    const mid = blendLimbs(a, b, 0.5);
    const [lo] = mid.nearLeg[0]!;
    expect(lo).toBeGreaterThanOrEqual(Math.min(a.nearLeg[0]![0], b.nearLeg[0]![0]));
    expect(lo).toBeLessThanOrEqual(Math.max(a.nearLeg[0]![0], b.nearLeg[0]![0]));
  });
});

describe('the side view', () => {
  it('has a profile for every build, deeper at the belly as fat goes up', () => {
    expect(Object.keys(RENDER_SIDE).sort()).toEqual(Object.keys(RENDER_RINGS).sort());
    const i = SIDE_Y.indexOf(84);
    const depth = (k: string) => RENDER_SIDE[k]![i]![1] - RENDER_SIDE[k]![i]![0];
    for (const l of ['17', '19', '21', '23']) {
      const d = ['02', '04', '06', '09'].map((f) => depth(`l${l}-f${f}`));
      expect(d[3]!).toBeGreaterThan(d[0]!);
    }
  });

  it('draws inside the profile, with no navel', () => {
    for (const edges of Object.values(RENDER_SIDE)) {
      const { strokes, navel } = sideShapes(edges);
      expect(navel).toBe(null);
      for (const st of strokes) {
        for (const m of st.d.matchAll(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)) {
          const x = Number(m[1]);
          expect(x).toBeGreaterThan(25);
          expect(x).toBeLessThan(75);
        }
      }
    }
  });

  it('mixes two profiles between them', () => {
    const mid = blendSide(RENDER_SIDE['l19-f02']!, RENDER_SIDE['l19-f09']!, 0.5);
    expect(mid[0]![1]).toBeGreaterThanOrEqual(Math.min(RENDER_SIDE['l19-f02']![0]![1], RENDER_SIDE['l19-f09']![0]![1]));
  });
});
