/** Story 21: the PR label sits above the red line by its dot, unless that leaves the chart or covers a green point. */
import { describe, expect, it } from 'vitest';
import { prLabelY } from './StrengthPanel';

describe('prLabelY', () => {
  it('sits just above the red line by default', () => {
    expect(prLabelY(60, [], 20)).toBe(56);
    expect(prLabelY(60, [{ x: 200, y: 50 }], 20)).toBe(56);
  });
  it('drops below when a green point sits where the label would', () => {
    expect(prLabelY(60, [{ x: 40, y: 50 }], 20)).toBe(75);
  });
  it('drops below near the top of the chart', () => {
    expect(prLabelY(20, [], 20)).toBe(35);
  });
});
