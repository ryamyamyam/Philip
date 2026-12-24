/**
 * Story 36 (OBS-1F810A): what each imported 增肌期 / 減脂期 block did - weeks, kg, the pace, and what
 * body fat and muscle did across it. Numbers only, no comment on the body. Lazy chunk.
 */
import { StatPanel } from '../../components/StatPanel';
import { StatRow } from '../../components/StatRow';
import { fmtDate, fmtNum } from '../../lib/format';
import { tb } from './internal/i18n';
import { useBodyImport } from './store';
import type { BodyBlock } from './parseBody';

const signed = (n: number, digits = 1) => `${n > 0 ? '+' : ''}${fmtNum(n, digits)}`;

const label = (b: BodyBlock) => (b.phase === 'gain' ? tb('blockGain') : b.phase === 'lose' ? tb('blockLose') : tb('blockNone'));

export default function PastBlocks() {
  const stamp = useBodyImport();
  const blocks = stamp?.blocks ?? [];
  if (blocks.length === 0) return null;
  return (
    <StatPanel title={tb('blocksTitle')}>
      <dl className="pm-rows" data-testid="past-blocks">
        {blocks.map((b) => (
          <StatRow
            key={`${b.from}-${b.to}`}
            label={label(b)}
            value={[
              tb('blockLine', {
                from: fmtDate(b.from, 'short'),
                to: fmtDate(b.to, 'short'),
                weeks: fmtNum(b.weeks, 1),
                kg: signed(b.kg),
                rate: signed(b.kgPerWeek, 2),
              }),
              b.bodyFat != null || b.muscle != null
                ? tb('blockBody', {
                    bf: b.bodyFat != null ? `${signed(b.bodyFat)} %` : '-',
                    muscle: b.muscle != null ? `${signed(b.muscle)} %` : '-',
                  })
                : tb('blockNoBody'),
            ].join(' ')}
          />
        ))}
      </dl>
      <p className="small muted">{tb('blocksHint')}</p>
    </StatPanel>
  );
}
