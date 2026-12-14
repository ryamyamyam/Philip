/** Story 27: the Big 4 mini charts are drawn at their real size, as smooth lines. */
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LiftChart } from './TodayLine';
import type { LiftRow } from '../../lib/goal/todayLine';

const row = {
  lift: 'bench',
  status: 'onTrack',
  expected: 100,
  actual: 101,
  plan: [['2026-11-01', 95], ['2026-11-29', 105]],
  points: [['2026-11-03', 96], ['2026-11-10', 98], ['2026-11-17', 101]],
} as unknown as LiftRow;
const win = { from: '2026-11-01', to: '2026-11-29' };

describe('Story 27: Big 4 chart', () => {
  it('uses screen pixels: viewBox = rendered size, no sideways squeeze', () => {
    const html = renderToStaticMarkup(createElement(LiftChart, { row, win, today: '2026-11-18', w: 112, h: 32 }));
    expect(html).toContain('viewBox="0 0 112 32"');
    expect(html).toContain('width="112"');
    expect(html).not.toContain('preserveAspectRatio="none"');
  });
  it('smooth lines: plan and actual paths, one round dot for the latest lift, today as a thin line', () => {
    const html = renderToStaticMarkup(createElement(LiftChart, { row, win, today: '2026-11-18', w: 112, h: 32 }));
    expect(html.match(/<path/g)).toHaveLength(2);
    expect(html.match(/<circle/g)).toHaveLength(1);
    expect(html).toContain('class="tl-today"');
    expect(html).not.toContain('crispEdges');
  });
  it('draws nothing before the box is measured', () => {
    expect(renderToStaticMarkup(createElement(LiftChart, { row, win, today: '2026-11-18', w: 0, h: 32 }))).toBe('');
  });
});
