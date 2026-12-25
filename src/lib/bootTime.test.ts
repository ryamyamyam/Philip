/** Story 37: reading the cold-start timings. */
import { describe, expect, it } from 'vitest';
import { bootTotal, medianTotal, readBootRows, slowestStage, type BootRow } from './bootTime';

const row = (p: Partial<BootRow> = {}): BootRow => ({ at: 1, shellMs: 400, dbMs: 900, profileMs: 60, renderMs: 120, ...p });

describe('boot timings', () => {
  it('totals the stages a cold start pays for, in order', () => {
    expect(bootTotal(row())).toBe(1480);
  });

  it('names the stage that cost the most, which is what decides the next fix', () => {
    expect(slowestStage(row()).stage).toBe('db');
    expect(slowestStage(row({ shellMs: 2000 })).stage).toBe('shell');
    expect(slowestStage(row({ dbMs: 0, profileMs: 0, renderMs: 9000 })).stage).toBe('render');
  });

  it('reports the median, so one bad launch is not read as the normal one', () => {
    const rows = [row({ dbMs: 100 }), row({ dbMs: 900 }), row({ dbMs: 8000 })];
    const mid = medianTotal(rows);
    expect(mid).toBe(bootTotal(row({ dbMs: 900 })));
    expect(medianTotal([])).toBeNull();
  });

  it('ignores anything that is not a row, so an old or hand-edited value cannot break Settings', () => {
    expect(readBootRows(undefined)).toEqual([]);
    expect(readBootRows({ at: 1 })).toEqual([]);
    expect(readBootRows([row(), null, 'x', { nope: 1 }])).toHaveLength(1);
  });
});
