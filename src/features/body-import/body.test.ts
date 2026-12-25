/** Story 36 (OBS-1F810A): a pasted scale log, read exactly as written. Every number here is made up. */
import { describe, expect, it } from 'vitest';
import { blocksOf, parseBodyText } from './parseBody';

const TEXT = `2024

增肌期
2/10 體重90, 肌肉量33.0%, 體脂率24.0%
4/20 體重91.2, 體脂22.1%, 骨骼肌34.1%, 基礎代謝率 1950, 體年齡 41, 內臟轉換 9%

減脂期
7/6 體重87.5, 體脂率 21.4, 骨骼肌34.4, 基礎代謝率1890, 體年齡39, 內臟轉換8%
熱量攝取降到2500
8/17 86.3 20.6 34.9 1875 38 8

2025

2/22 92.4 23.3 33.6 1962 9

2026

4/11 85.2 19.8% 35.3% 1860 37 7
`;

const P = parseBodyText(TEXT, '2026-12-25');

describe('reading the paste', () => {
  it('takes the year from the header above the rows', () => {
    expect(P.rows.map((r) => r.date)).toEqual(['2024-02-10', '2024-04-20', '2024-07-06', '2024-08-17', '2025-02-22', '2026-04-11']);
  });

  it('reads a labelled row by its labels, whatever order they come in', () => {
    // 2/10 has muscle before body fat; 4/20 has body fat before muscle.
    expect(P.rows[0]).toMatchObject({ weightKg: 90, musclePct: 33, bodyFatPct: 24 });
    expect(P.rows[1]).toMatchObject({ weightKg: 91.2, bodyFatPct: 22.1, musclePct: 34.1, bmrKcal: 1950, bodyAge: 41, visceralLevel: 9 });
  });

  it('does not lose a reading to a missing comma or a full stop', () => {
    const p = parseBodyText('2024\n5/11 體重 92.6體脂 23.4%, 骨骼肌 33.8%, 基礎代謝率1955, 體年齡42, 內臟轉換10%\n9/14 體重 88.1, 體脂率 21.2, 骨骼肌 34.7, 基礎代謝率1900. 體年齡 40, 內臟轉換 8%', '2026-12-25');
    expect(p.rows[0]).toMatchObject({ weightKg: 92.6, bodyFatPct: 23.4, musclePct: 33.8, bmrKcal: 1955, bodyAge: 42, visceralLevel: 10 });
    expect(p.rows[1]).toMatchObject({ weightKg: 88.1, bodyFatPct: 21.2, musclePct: 34.7, bmrKcal: 1900, bodyAge: 40, visceralLevel: 8 });
  });

  it('reads a bare row by position, percent signs or not', () => {
    expect(P.rows[3]).toMatchObject({ weightKg: 86.3, bodyFatPct: 20.6, musclePct: 34.9, bmrKcal: 1875, bodyAge: 38, visceralLevel: 8 });
    expect(P.rows[5]).toMatchObject({ weightKg: 85.2, bodyFatPct: 19.8, musclePct: 35.3, bmrKcal: 1860, bodyAge: 37, visceralLevel: 7 });
  });

  it('a five-number row keeps body age empty and marks itself', () => {
    // 2/22/2025: 92.4 23.3 33.6 1962 9 — the 9 is a visceral level, not a body age.
    expect(P.rows[4]).toMatchObject({ weightKg: 92.4, bodyFatPct: 23.3, musclePct: 33.6, bmrKcal: 1962, visceralLevel: 9, assumed: true });
    expect(P.rows[4]!.bodyAge).toBeUndefined();
  });

  it('a note is not a reading', () => {
    expect(P.rows.some((r) => r.weightKg === 2500)).toBe(false);
    expect(P.skipped).toBe(0);
  });

  it('carries the phase header down the rows under it', () => {
    expect(P.rows.map((r) => r.phase)).toEqual(['gain', 'gain', 'lose', 'lose', 'lose', 'lose']);
  });

  it('measures each block end to end', () => {
    const b = blocksOf(P.rows);
    expect(b[0]).toMatchObject({ phase: 'gain', from: '2024-02-10', to: '2024-04-20', kg: 1.2, rows: 2 });
    expect(b[0]!.bodyFat).toBeCloseTo(-1.9, 1);
    expect(b[0]!.muscle).toBeCloseTo(1.1, 1);
  });

  it('refuses a date in the future and the same date twice keeps the later line', () => {
    expect(parseBodyText('2026\n12/31 80 18 36', '2026-12-25').skipped).toBe(1);
    const twice = parseBodyText('2026\n4/11 85.2 19.8\n4/11 86 20', '2026-12-25');
    expect(twice.rows).toHaveLength(1);
    expect(twice.rows[0]).toMatchObject({ weightKg: 86, bodyFatPct: 20 });
  });
});
