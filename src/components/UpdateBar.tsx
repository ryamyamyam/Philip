import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { hasOpenWorkout } from '../db/repo';
import { t } from '../i18n';
import { onPendingUpdate } from '../lib/pwa';
import { ActionButton } from './ActionButton';

/**
 * Story 29 (D-052, item 3; M3): a new version waits for the right moment. No workout open → it takes over and
 * the page reloads at once. A workout open → a small bar with Reload, so a deploy never reloads mid-set.
 */
export function UpdateBar() {
  const [apply, setApply] = useState<(() => void) | null>(null);
  useEffect(() => onPendingUpdate((fn) => setApply(() => fn)), []);
  const open = useLiveQuery(() => (apply ? hasOpenWorkout() : Promise.resolve(false)), [apply]);
  useEffect(() => {
    if (apply && open === false) apply();
  }, [apply, open]);
  if (!apply || !open) return null;
  return (
    <div className="update-bar" role="status">
      <span>{t('update.available')}</span>
      <ActionButton variant="primary" onClick={apply}>
        {t('update.reload')}
      </ActionButton>
    </div>
  );
}
