import { useState } from 'react';
import { Sheet } from '../../components/Sheet';
import { t } from '../../i18n';
import { tl } from '../../i18n/learn';
import { t37 } from '../../i18n/s37';
import type { Phase } from '../../lib/training/program';
import type { LiftId } from '../../lib/training/program';
import { useUI } from '../../ui';
import WhyPlanSheet from './WhyPlanSheet';
import WhyStuckSheet from './WhyStuckSheet';

export type WhySection = 'plan' | 'number';

/**
 * Story 40 (0.40.2): one door for "why".
 *
 * "Why this plan" (Story 14) and "Why isn't this moving?" (Story 37) answer the same question at two
 * depths -- what Philip decided, and why a number has not changed -- and were two sheets reached from
 * six places, so the answer he wanted was behind whichever button he happened to find. One modal now,
 * with the two sections as tabs; the bodies are unchanged and still read-only.
 *
 * Philip's Playbook is deliberately NOT a third tab. It reads like an explainer but it runs the
 * one-time playbook update: it asks for a training age, writes a new plan and offers Undo for 24 hours.
 * An action flow behind a tab people browse is a different thing, so it keeps its own sheet.
 */
export default function WhySheet({ section = 'plan', phase, lift }: { section?: WhySection; phase?: Phase; lift?: LiftId }) {
  const { closeSheet } = useUI();
  const [tab, setTab] = useState<WhySection>(section);
  return (
    <Sheet title={t('why.title')} onClose={closeSheet} full>
      <div className="pm-panel-tabs" role="tablist" aria-label={t('why.title')}>
        {(['plan', 'number'] as const).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            className="pm-panel-tab"
            aria-selected={tab === id}
            data-testid={`why-tab-${id}`}
            onClick={() => setTab(id)}
          >
            {id === 'plan' ? tl('learn.title') : t37('stuck.title')}
          </button>
        ))}
      </div>
      {tab === 'plan' ? <WhyPlanSheet bare {...(phase ? { phase } : {})} /> : <WhyStuckSheet bare {...(lift ? { lift } : {})} />}
    </Sheet>
  );
}
