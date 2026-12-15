import { t } from '../i18n';
import { focusSettingsCard } from '../lib/settingsGroups';
import { useUI } from '../ui';

/** Story 29 (D-052, item 6): from a "Philip needs a key" message straight to Settings › Philip's brain. */
export function OpenBrainButton({ before }: { before?: () => void }) {
  const { navigate } = useUI();
  return (
    <button
      type="button"
      className="btn btn-secondary btn-block"
      onClick={() => {
        before?.();
        focusSettingsCard('brain');
        navigate('settings');
      }}
    >
      {t('brain.open')}
    </button>
  );
}
