/**
 * Story 37: the fallback for a lazily loaded part of a screen.
 *
 * Every one of these sat behind `<Suspense fallback={null}>`, which is right while a chunk is arriving
 * (a 50 ms flash of "loading" is worse than nothing) and wrong when it never arrives: the control that
 * opened the part stays pressed and nothing appears, with no spinner, no error and no way back. A
 * WebKit run found it on the machine picker; the same hole was open on the other two.
 *
 * So: nothing at all for `QUIET_MS`, then a plain line saying it is still coming, then the reload the
 * app already uses for a chunk that failed outright (PB-10.2 keeps errors in plain text).
 */
import { useEffect, useState } from 'react';
import { t } from '../i18n';

const QUIET_MS = 600;
const STUCK_MS = 6000;

export function SlowPart() {
  const [stage, setStage] = useState<'quiet' | 'slow' | 'stuck'>('quiet');
  useEffect(() => {
    const a = window.setTimeout(() => setStage('slow'), QUIET_MS);
    const b = window.setTimeout(() => setStage('stuck'), STUCK_MS);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, []);
  if (stage === 'quiet') return null;
  return (
    <p className="small muted" role="status" data-testid="slow-part">
      {t('part.slow')}
      {stage === 'stuck' && (
        <>
          {' '}
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => window.location.reload()}>
            {t('part.reload')}
          </button>
        </>
      )}
    </p>
  );
}
