/**
 * Philip's gym-trainer character (T-010, D-024, art v3 in D-057): data only, no React.
 * The art is one sprite atlas (`assets/character/philip-portraits.png`): owner-supplied dialog
 * portraits drawn at their final framing, 8 cells of 128x112 at density 2 (so one cell fills the
 * 64x56 CSS portrait box). Every pose is head-and-shoulders with the same head size and position,
 * so poses swap without layout jumps. New poses or outfits are new atlas cells + rows here, not
 * new code.
 */
export type PoseId =
  | 'wave'
  | 'cross-smug'
  | 'point-up'
  | 'flex'
  | 'cross-unimpressed'
  | 'phone'
  | 'point-down-smirk'
  | 'fist-pump';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Atlas {
  key: string;
  cellW: number;
  cellH: number;
  cells: number;
  /** Art pixels per CSS pixel at `scale` 1. */
  density: number;
  /** Cell index in the atlas (cells laid out left to right). */
  poses: Record<PoseId, number>;
}

export const ATLAS: Atlas = {
  key: 'philip-portraits',
  cellW: 128,
  cellH: 112,
  cells: 8,
  density: 2,
  poses: {
    'wave': 0,
    'cross-smug': 1,
    'point-up': 2,
    'flex': 3,
    'cross-unimpressed': 4,
    'phone': 5,
    'point-down-smirk': 6,
    'fist-pump': 7,
  },
};

/** The crop box (in atlas pixels) for a pose. */
export function frameBox(pose: PoseId, atlas: Atlas = ATLAS): Box {
  return { x: atlas.poses[pose] * atlas.cellW, y: 0, w: atlas.cellW, h: atlas.cellH };
}

/** Today's coach line → Philip's expression (owner brief, Nov 2026). */
export type CoachMood = 'left' | 'over' | 'toGo' | 'reached' | 'goalHit';
export const COACH_POSE: Record<CoachMood, PoseId> = {
  left: 'point-down-smirk',
  over: 'cross-unimpressed',
  toGo: 'flex',
  reached: 'cross-smug',
  goalHit: 'fist-pump',
};
