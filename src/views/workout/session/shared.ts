/** Story 30 (D-053): small pieces the session screens share. */
import type { CycleRecord, TmRecord, TrainingProgram, WorkoutSession } from '../../../db/types';
import { t, type StringKey } from '../../../i18n';
import type { ExerciseId } from '../../../lib/training/exercises';
import type { LiftId } from '../../../lib/training/program';
import '../../../i18n/lazyEn';

export const LIFT_KEY: Record<LiftId, StringKey> = { squat: 'exercise.squat', bench: 'exercise.bench', rdl: 'exercise.rdl', ohp: 'exercise.ohp' };

export interface Props {
  program: TrainingProgram;
  cycle: CycleRecord;
  sessions: readonly WorkoutSession[];
  tmHistory: readonly TmRecord[];
  choices: Readonly<Record<string, ExerciseId>>;
  open: WorkoutSession | null;
  /** Back to the calendar (Story 6): `finished` plays today's stamp press. */
  onBack?: (finished: boolean) => void;
}

/** An exercise's display name. */
export const exName = (id: string) => t(`exercise.${id}` as StringKey);
