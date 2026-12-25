import { t } from '../i18n';
import { focusSettingsCard } from '../lib/settingsGroups';
import { useUI } from '../ui';
import '../i18n/lazyEn';

/**
 * Story 29 (D-052, item 6): from a "Philip needs a key" message straight to Settings › Philip's brain. On
 * Settings itself (Your treadmill) it scrolls up to the card and outlines it for a moment.
 */
export function OpenBrainButton({ before }: { before?: () => void }) {
  const { navigate } = useUI();
  return (
    <button
      type="button"
      className="btn btn-secondary btn-block"
      onClick={() => {
        before?.();
        const card = document.getElementById('settings-brain');
        if (card) {
          // Story 33: the card lives in the Philip & AI group; open it or the scroll lands on nothing.
          card.closest('details')?.setAttribute('open', '');
          card.scrollIntoView?.({ block: 'start' });
          card.setAttribute('data-flash', '');
          window.setTimeout(() => card.removeAttribute('data-flash'), 1500);
          return;
        }
        focusSettingsCard('brain');
        navigate('settings');
      }}
    >
      {t('brain.open')}
    </button>
  );
}
