import { describe, expect, it } from 'vitest';
import { ATLAS, COACH_POSE, frameBox, type PoseId } from './character';

const poses = Object.keys(ATLAS.poses) as PoseId[];

describe('character atlas', () => {
  it('gives every pose its own cell inside the atlas', () => {
    const cells = poses.map((p) => ATLAS.poses[p]);
    expect(new Set(cells).size).toBe(poses.length);
    for (const c of cells) expect(c).toBeLessThan(ATLAS.cells);
  });

  it('offsets frames by whole cells', () => {
    expect(frameBox('wave')).toEqual({ x: 0, y: 0, w: 128, h: 112 });
    expect(frameBox('fist-pump')).toEqual({ x: 7 * 128, y: 0, w: 128, h: 112 });
  });

  it('fills the 64x56 portrait box at scale 1 (D-057: density 2)', () => {
    expect(ATLAS.cellW / ATLAS.density).toBe(64);
    expect(ATLAS.cellH / ATLAS.density).toBe(56);
  });

  it('maps every coach mood to a pose', () => {
    for (const p of Object.values(COACH_POSE)) expect(poses).toContain(p);
  });
});
