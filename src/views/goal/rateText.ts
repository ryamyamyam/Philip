/** Story 24 (PB-2.3): a goal pace outside the playbook band, in words (cuts compared by size). */
import { t24 } from '../../i18n/s24';
import { fmtNum } from '../../lib/format';

export function rateText(ratePct: number, range: { min: number; max: number }): string {
  const lo = Math.min(Math.abs(range.min), Math.abs(range.max));
  const hi = Math.max(Math.abs(range.min), Math.abs(range.max));
  return t24(Math.abs(ratePct) > hi ? 'rate.fast' : 'rate.slow', { pct: fmtNum(Math.abs(ratePct), 2), min: fmtNum(lo, 2), max: fmtNum(hi, 2) });
}
