/** Story 36 (OBS-10BEA6): "Keep it, nothing changes" has to clear Home's line. */
import { describe, expect, it } from 'vitest';
import { isResolved } from './replan';

const row = (status: string, event: string, reason: string) => ({ status, event, reason }) as never;

describe('keeping the plan resolves the event', () => {
  it('a dismissed row for the same event and reason clears it', () => {
    expect(isResolved([row('dismissed', 'offtrack', 'bfCeiling')], 'offtrack', 'bfCeiling')).toBe(true);
  });
  it('a waiting row does not clear it: that was the old behaviour he reported', () => {
    expect(isResolved([row('waiting', 'offtrack', 'bfCeiling')], 'offtrack', 'bfCeiling')).toBe(false);
  });
  it('another reason is still its own event, so he is not silenced for the cycle', () => {
    expect(isResolved([row('dismissed', 'offtrack', 'bfCeiling')], 'offtrack', 'stalled')).toBe(false);
  });
});
