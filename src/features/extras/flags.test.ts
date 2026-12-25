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

describe('readiness and the switches come from one row', () => {
  // useExtrasState is a hook, so this guards the shape it depends on: the three states a read can be in,
  // and that only the unread one is distinguishable from "off" by the row rather than by the flags.
  it('separates unread from read-and-empty, which the flags alone cannot', () => {
    const states = [undefined, null, {}, { gyms: true }];
    const ready = states.map((row) => row !== undefined);
    expect(ready).toEqual([false, true, true, true]);
    // Same flags, different readiness: the pair has to travel together.
    expect(readExtras(states[0])).toEqual(readExtras(states[2]));
  });
});
