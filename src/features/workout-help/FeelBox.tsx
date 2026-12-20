/** Story 32 (D-055): the workout card's "Didn't feel it here" box, its own lazy chunk (workout chunk budget). */
import type { Block, Day, Week } from '../../lib/training/program';
import { plannedMuscle } from '../../lib/training/focus';
import { FeelButton } from './WorkoutHelp';

export default function FeelBox({ slot, exerciseId, day, block, at, on, onToggle, onSwap }: { slot: string; exerciseId: string; day: Day; block: Block; at?: { cycle: number; week: Week }; on: boolean; onToggle: () => void; onSwap: (() => void) | null }) {
  return <FeelButton on={on} onToggle={onToggle} onSwap={onSwap} muscle={plannedMuscle(day, slot, exerciseId, block, at)} />;
}
