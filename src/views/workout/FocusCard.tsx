/**
 * Story 21 (D-044): Focus where he plans his training. Cycle plan shows the current Focus in one line and
 * opens the same editor in Settings › Training (it lands open). Lazy, like the Time away card.
 */
import { t20 } from '../../i18n/s20';
import { t21 } from '../../i18n/s21';
import { openSettingsGroup } from '../../lib/settingsGroups';
import type { FocusLevels } from '../../lib/training/focusSlots';
import { useUI } from '../../ui';
import { focusSummary } from './focusCopy';
import { requestFocusEditor } from './focusOpen';

export default function FocusCard({ levels }: { levels: FocusLevels | undefined }) {
  const { navigate } = useUI();
  const summary = focusSummary(levels);
  return (
    <section className="card stack-sm" aria-labelledby="plan-focus-h" data-testid="plan-focus">
      <h2 id="plan-focus-h">{t20('focus.title')}</h2>
      <p className="small">{summary ?? t20('focus.summaryAll')}</p>
      <button
        type="button"
        className="btn btn-block"
        onClick={() => {
          requestFocusEditor();
          openSettingsGroup('settings-training');
          navigate('settings');
        }}
      >
        {t21('focus.change')}
      </button>
    </section>
  );
}
