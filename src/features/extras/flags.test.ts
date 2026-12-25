/**
 * Story 37: "all off" and "not read yet" are the same answer from readExtras, which is why callers that
 * branch on a switch need useExtrasReady as well. The machine button branched without it and, tapped in
 * that window, flagged "different machine today" instead of opening the picker.
 */
import { describe, expect, it } from 'vitest';
import { DEFAULT_EXTRAS, EXTRA_IDS, readExtras } from './flags';

describe('reading the switches', () => {
  it('cannot tell an unread row from one with nothing switched on', () => {
    expect(readExtras(undefined)).toEqual(readExtras({}));
    expect(readExtras(undefined)).toEqual(DEFAULT_EXTRAS);
    expect(readExtras(null).gyms).toBe(false);
  });

  it('keeps a row written before a switch existed readable', () => {
    expect(readExtras({ gyms: true })).toMatchObject({ gyms: true, diagnostics: false });
  });

  it('gives every switch a default, so none can read as undefined', () => {
    const all = readExtras({});
    for (const id of EXTRA_IDS) expect(typeof all[id]).toBe('boolean');
  });
});
