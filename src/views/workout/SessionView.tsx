import { Suspense, useState } from 'react';
import type { WorkoutSession } from '../../db/types';
import type { LiftId } from '../../lib/training/program';
import type { SessionSummary } from '../../lib/training/sessionLog';
import '../../i18n/lazyEn';
import type { Props } from './session/shared';
import { StartScreen } from './session/StartScreen';
import { LiveSession } from './session/LiveSession';
import { lazyRetry } from '../../lib/lazyRetry';

// Story 34.1 budget: the finish screens are only reached at the end of a session, so they load on their
// own. They stay precached: the splitter follows the session chunk's dynamic imports (vite.config.ts).
const Summary = lazyRetry(() => import('./session/Finish').then((m) => ({ default: m.Summary })));

/** Today's session (Story 5 §5, T-013): start screen, live log, finish summary. */
export function SessionView({ program, cycle, sessions, tmHistory, choices, open, onBack }: Props) {
  const [summary, setSummary] = useState<{ s: SessionSummary; lift: LiftId; session: WorkoutSession } | null>(null);
  if (summary) {
    // The live row, so Philip's report and chat update as they're saved.
    const live = sessions.find((s) => s.id === summary.session.id) ?? summary.session;
    return (
      <Suspense fallback={null}>
        <Summary summary={summary.s} lift={summary.lift} unit={program.weightUnit} session={live} cycle={cycle} tmHistory={tmHistory} program={program} choices={choices} onBack={onBack} />
      </Suspense>
    );
  }
  if (open) return <LiveSession program={program} session={open} sessions={sessions} choices={choices} cycle={cycle} tmHistory={tmHistory} onFinished={setSummary} onDiscarded={() => onBack?.(false)} />;
  return <StartScreen program={program} cycle={cycle} sessions={sessions} tmHistory={tmHistory} choices={choices} />;
}

