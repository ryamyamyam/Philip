import type { CSSProperties } from 'react';
import atlasUrl from '../assets/character/philip-portraits.png';
import { ATLAS, frameBox, type PoseId } from '../lib/character';

export interface GymCharacterProps {
  pose: PoseId;
  /** Whole-number zoom of the 64x56 portrait box, so the pixels stay crisp. */
  scale?: 1 | 2 | 3;
  /** A gentle one-pixel bob while he talks. */
  talking?: boolean;
  className?: string;
}

/**
 * Philip's gym-trainer character (T-010, D-024, art v3 in D-057): one portrait from the sprite
 * atlas, drawn with `image-rendering: pixelated` at a whole-number scale, transparent background,
 * always decorative. The art is density 2, so `scale` 1 is 64x56 CSS with 2 art pixels per CSS
 * pixel. Sizes and offsets are sprite geometry, passed as custom properties.
 */
export function GymCharacter({ pose, scale = 1, talking = false, className }: GymCharacterProps) {
  const box = frameBox(pose);
  const css = scale / ATLAS.density;
  const style = {
    '--char-w': `${box.w * css}px`,
    '--char-h': `${box.h * css}px`,
    '--char-px': `${scale}px`,
    backgroundImage: `url(${atlasUrl})`,
    backgroundSize: `${ATLAS.cellW * ATLAS.cells * css}px ${ATLAS.cellH * css}px`,
    backgroundPosition: `${-box.x * css}px 0`,
  } as CSSProperties;
  return (
    <div
      className={`pm-char${talking ? ' is-talking' : ''}${className ? ` ${className}` : ''}`}
      style={style}
      aria-hidden="true"
      data-pose={pose}
    />
  );
}
