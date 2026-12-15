import { t } from '../i18n';
import '../i18n/lazyEn';

/** Story 29 (D-052, item 10; PB-0.3): marks Philip's own take, under the bubble, instead of a text prefix. */
export function OutsideTag() {
  return (
    <span className="outside-tag small muted" data-testid="outside-tag">
      {t('coach.outside')}
    </span>
  );
}
