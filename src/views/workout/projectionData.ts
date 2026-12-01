/**
 * Story 18 (D-041): the live data behind Progress estimation and the workout export, fed into the pure
 * `lib/training/projection.ts`. Lazy-only (both screens that use it are their own chunks).
 */
import { useMemo } from 'react';
import type { TrainingProgram, YMD } from '../../db/types';
import { useCycles, useProfile, useSlotChoices, useTmHistory, useTrainingProgram, useWeightEntries, useWorkoutSessions } from '../../hooks/useData';
import { t, type StringKey } from '../../i18n';
import { t18 } from '../../i18n/s18';
import { sessionLoadCheck } from '../../lib/playbook/loadContext';
import { startingWeight } from '../../lib/training/cycleGoal';
import type { CsvLabels } from '../../lib/training/estimateTable';
import type { ExerciseId } from '../../lib/training/exercises';
import type { LiftId } from '../../lib/training/program';
import { tmsForCycle } from '../../lib/training/progress';
import { projectSessions, type ProjectedSession } from '../../lib/training/projection';

export type ProjectionState =
  | { kind: 'loading' }
  | { kind: 'noProgram' }
  | { kind: 'noCycle'; program: TrainingProgram; sessions: ProjectedSession[] }
  | { kind: 'ready'; program: TrainingProgram; sessions: ProjectedSession[] };

/** Every workout from `from` to `to` (inclusive), as lifted or as Philip will order it. */
export function useProjection(today: YMD, from: YMD, to: YMD): ProjectionState {
  const program = useTrainingProgram();
  const sessions = useWorkoutSessions();
  const cycles = useCycles();
  const tmHistory = useTmHistory();
  const choices = useSlotChoices();
  const profile = useProfile();
  const weights = useWeightEntries();
  return useMemo<ProjectionState>(() => {
    if (program === undefined || !sessions || !cycles || !tmHistory || !choices || profile === undefined || !weights) return { kind: 'loading' };
    if (!program) return { kind: 'noProgram' };
    const cycle = cycles.find((c) => c.index === program.currentCycle) ?? null;
    const bodyWeightKg = startingWeight(weights, today, profile?.weightKg ?? null)?.kg ?? null;
    const tms = cycle ? tmsForCycle(tmHistory, cycle.index) : {};
    const list = projectSessions({
      today,
      from,
      to,
      program,
      cycles,
      sessions,
      tmHistory,
      choices: Object.fromEntries(choices.map((c) => [c.slotKey, c.exerciseId])) as Record<string, ExerciseId>,
      bodyWeightKg,
      loadCheck: sessionLoadCheck(tms, bodyWeightKg, sessions, program.weightUnit, program.bar),
    });
    // OBS-07FB96 (Story 19): the top-left kg ⇄ lb switch sets the unit the table and the CSV show.
    // Display only: the projection above ran on the real program; storage stays metric.
    const display = profile?.unitPrefs.weight;
    const shown: TrainingProgram = display ? { ...program, bar: { ...program.bar, plateUnit: display }, weightUnit: display } : program;
    return cycle ? { kind: 'ready', program: shown, sessions: list } : { kind: 'noCycle', program: shown, sessions: list };
  }, [program, sessions, cycles, tmHistory, choices, profile, weights, today, from, to]);
}

export const exerciseName = (id: string): string => t(`exercise.${id}` as StringKey);

const LIFT_KEY: Record<LiftId, StringKey> = { squat: 'exercise.squat', bench: 'exercise.bench', rdl: 'exercise.rdl', ohp: 'exercise.ohp' };
export const liftName = (lift: LiftId): string => t(LIFT_KEY[lift]);

export function csvLabels(): CsvLabels {
  return {
    header: [t18('csv.date'), t18('csv.weekday'), t18('csv.week'), t18('csv.dayLift'), t18('csv.exercise'), t18('csv.setGroup'), t18('csv.weight'), t18('csv.unit'), t18('csv.reps'), t18('csv.sets'), t18('csv.status')],
    weekdays: [t18('csv.wd.0'), t18('csv.wd.1'), t18('csv.wd.2'), t18('csv.wd.3'), t18('csv.wd.4'), t18('csv.wd.5'), t18('csv.wd.6')],
    kind: {
      warmup: t18('csv.kind.warmup'),
      main: t18('csv.kind.main'),
      amrap: t18('csv.kind.amrap'),
      top: t18('csv.kind.top'),
      backoff: t18('csv.kind.backoff'),
      accessory: t18('csv.kind.accessory'),
    },
    status: { done: t18('csv.status.done'), planned: t18('csv.status.planned'), deload: t18('csv.status.deload'), projected: t18('csv.status.projected'), skipped: t18('csv.status.skipped') },
    unitHand: t18('csv.unitHand'),
    unitAdded: t18('csv.unitAdded'),
    unitAssist: t18('csv.unitAssist'),
    bodyweight: t18('csv.bodyweight'),
    seconds: t18('csv.seconds'),
  };
}

export const csvNames = {
  exercise: exerciseName,
  dayLift: (day: number, lift: LiftId) => t18('csv.dayLift.value', { day, lift: liftName(lift) }),
};
