import { Suspense, type ComponentProps } from 'react';
import type { CoachReport as Report } from './CoachReport';
import { lazyRetry } from '../../lib/lazyRetry';

/** Story 16: Philip's report loads on its own (it's only shown after a workout), keeping the workout chunk in budget. */
const Lazy = lazyRetry(() => import('./CoachReport').then((m) => ({ default: m.CoachReport })));

export function CoachReport(props: ComponentProps<typeof Report>) {
  return (
    <Suspense fallback={null}>
      <Lazy {...props} />
    </Suspense>
  );
}
