/**
 * Story 32 (D-055): help lines around an exercise.
 * - `PreviewHelp`: on the start screen, the fix from last time's "Didn't feel it here" and the PB-7.4 pain line.
 * - `FeelButton`: on an accessory card, "Didn't feel it here" with the fix for the muscle and the swap list.
 */
import type { WorkoutSession } from '../../db/types';
import type { Muscle } from '../../lib/training/focusSlots';
import { feltOffLast, painStreak, tipFor } from './feel';
import { tf } from './internal/i18n';

export function PreviewHelp({ sessions, exerciseId, name, muscle, main }: { sessions: readonly WorkoutSession[]; exerciseId: string; name: string; muscle: Muscle | null; main: boolean }) {
  const pain = painStreak(sessions, exerciseId);
  const felt = !main && feltOffLast(sessions, exerciseId);
  if (!pain && !felt) return null;
  return (
    <>
      {pain && (
        <p className="small ex-pain" role="note" data-testid="pain-line">
          {tf(main ? 'painMain' : 'painAcc', { name, n: pain.hits, k: pain.of })}
        </p>
      )}
      {felt && (
        <p className="small ex-cue" data-testid="feel-next">
          {tf('feelNext', { name, tip: tf(tipFor(muscle)) })}
        </p>
      )}
    </>
  );
}

export function FeelButton({ on, onToggle, onSwap, muscle }: { on: boolean; onToggle: () => void; onSwap: (() => void) | null; muscle: Muscle | null }) {
  if (!on) {
    return (
      <button type="button" className="btn btn-sm btn-ghost" onClick={onToggle} data-testid="feel-btn">
        {tf('feelBtn')}
      </button>
    );
  }
  return (
    <div className="stack-sm" role="note" data-testid="feel-on">
      <p className="small">{tf('feelOn')}</p>
      <p className="small ex-cue">{tf(tipFor(muscle))}</p>
      <div className="row-wrap">
        {onSwap && (
          <button type="button" className="btn btn-sm btn-secondary" onClick={onSwap}>
            {tf('feelSwap')}
          </button>
        )}
        <button type="button" className="btn btn-sm btn-ghost" onClick={onToggle}>
          {tf('feelUndo')}
        </button>
      </div>
    </div>
  );
}
