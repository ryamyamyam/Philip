/**
 * Story 38 (D-061): Home's line and its button were two ordered chains that drifted apart, so Home
 * once asked about a gap above a button that exported a backup. One slot decides both now.
 */
import { describe, expect, it } from 'vitest';
import { homeSlot, type HomeSlotInput } from './homeSlot';

const base: HomeSlotInput = { goalLine: null, calibAsk: false, awayDays: null, backupAsk: 'fine' };

describe('one order for the line and the button', () => {
  it('asks about the goal before anything else', () => {
    expect(homeSlot({ goalLine: 'home.line.goalReady', calibAsk: true, awayDays: 9, backupAsk: 'insist' })).toBe('goal');
  });

  it('then the calorie check-in', () => {
    expect(homeSlot({ ...base, calibAsk: true, awayDays: 9, backupAsk: 'insist' })).toBe('calibrate');
  });

  it('then the gap', () => {
    expect(homeSlot({ ...base, awayDays: 9, backupAsk: 'insist' })).toBe('away');
  });

  it('then the backup', () => {
    expect(homeSlot({ ...base, backupAsk: 'insist' })).toBe('backup');
  });

  it('and otherwise whatever the day holds', () => {
    expect(homeSlot(base)).toBe('default');
  });

  it('treats every urgency but fine as a backup slot', () => {
    for (const u of ['nudge', 'insist', 'never'] as const) expect(homeSlot({ ...base, backupAsk: u })).toBe('backup');
    expect(homeSlot({ ...base, backupAsk: 'fine' })).toBe('default');
  });

  it('counts a gap of zero days as a gap, not as nothing', () => {
    expect(homeSlot({ ...base, awayDays: 0 })).toBe('away');
  });
});
