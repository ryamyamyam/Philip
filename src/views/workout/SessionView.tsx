import { useState } from 'react';
import type { WorkoutSession } from '../../db/types';
import type { LiftId } from '../../lib/training/program';
import type { SessionSummary } from '../../lib/training/sessionLog';
import '../../i18n/lazyEn';
import type { Props } from './session/shared';
import { StartScreen } from './session/StartScreen';
import { LiveSession } from './session/LiveSession';
import { Summary } from './session/Finish';

/** Today's session (Story 5 §5, T-013): start screen, live log, finish summary. */
export function SessionView({ program, cycle, sessions, tmHistory, choices, open, onBack }: Props) {
  const [summary, setSummary] = useState<{ s: SessionSummary; lift: LiftId; session: WorkoutSession } | null>(null);
  if (summary) {
    // The live row, so Philip's report and chat update as they're saved.
    const live = sessions.find((s) => s.id === summary.session.id) ?? summary.session;
    return (
      <Summary summary={summary.s} lift={summary.lift} unit={program.weightUnit} session={live} cycle={cycle} tmHistory={tmHistory} program={program} choices={choices} onBack={onBack} />
    );
  }
  if (open) return <LiveSession program={program} session={open} sessions={sessions} choices={choices} cycle={cycle} tmHistory={tmHistory} onFinished={setSummary} onDiscarded={() => onBack?.(false)} />;
  return <StartScreen program={program} cycle={cycle} sessions={sessions} tmHistory={tmHistory} choices={choices} />;
}


// Story 30 (D-053): kept here so existing imports of finishRows keep working.
export { finishRows } from './session/Finish';
