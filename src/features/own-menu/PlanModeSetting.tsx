/** Story 28 (D-051): Settings › Training › Plan: Philip's plan or "My own menu" (lazy). */
import { updateTrainingProgram } from '../../db/repo';
import type { TrainingProgram, WorkoutSession } from '../../db/types';
import { to } from './internal/i18n';

export default function PlanModeSetting({ program, sessions }: { program: TrainingProgram; sessions: readonly WorkoutSession[] }) {
  const own = program.mode === 'own';
  // Switching with a workout open would strand it on the other screen.
  const busy = sessions.some((s) => s.status === 'in_progress');
  // Dexie's update drops a key set to undefined, so Philip's plan leaves no `mode` behind.
  const set = (next: boolean) => void updateTrainingProgram({ mode: next ? 'own' : undefined });
  return (
    <section className="stack-sm" aria-labelledby="plan-mode-h" data-testid="plan-mode">
      <h3 id="plan-mode-h">{to('mode.title')}</h3>
      <div className="segmented" role="radiogroup" aria-labelledby="plan-mode-h">
        {([false, true] as const).map((v) => (
          <button key={String(v)} type="button" role="radio" aria-checked={own === v} disabled={busy} onClick={() => own !== v && set(v)}>
            {to(v ? 'mode.own' : 'mode.philip')}
          </button>
        ))}
      </div>
      <p className="small muted">{busy ? to('mode.busy') : to(own ? 'mode.hintOwn' : 'mode.hintPhilip')}</p>
    </section>
  );
}
