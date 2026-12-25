/**
 * Story 21 (D-044): each Big-4 lift's planned e1RM on a date for Progress estimation's Est. 1RM view: the
 * same anchored planned line the Strength chart draws (PB-8.2), so the table and the chart agree.
 */
import { useMemo } from 'react';
import type { YMD } from '../../db/types';
import { useCycles, useTmHistory, useTrainingProgram, useWorkoutSessions } from '../../hooks/useData';
import { anchoredLine, linesFor, plannedAt } from '../../lib/strength/e1rm';
import type { LiftId } from '../../lib/training/program';
import { enteredPrPoints, weeklyE1rm, tmsForCycle } from '../../lib/training/progress';
import { e1rmPoints } from '../../lib/training/e1rmPoints';
import { liftOf } from '../../lib/training/sessionLog';

export type PlannedFor = (lift: LiftId, date: YMD) => number | null;

/** null while loading. */
export function usePlannedFor(): PlannedFor | null {
  const program = useTrainingProgram();
  const sessions = useWorkoutSessions();
  const cycles = useCycles();
  const tmHistory = useTmHistory();
  return useMemo(() => {
    if (program === undefined || !sessions || !cycles || !tmHistory) return null;
    const cycle = program ? (cycles.find((c) => c.index === program.currentCycle) ?? null) : null;
    if (!cycle) return () => null;
    const lines = linesFor(cycle, tmsForCycle(tmHistory, cycle.index));
    const weekly = weeklyE1rm(e1rmPoints(sessions, liftOf));
    const prs = enteredPrPoints(tmHistory);
    const anchored = Object.fromEntries(
      (Object.keys(lines) as LiftId[]).map((l) => {
        const line = lines[l];
        if (!line) return [l, null];
        const est = weekly.filter((p) => p.lift === l).pop() ?? null;
        const pr = prs.filter((p) => p.lift === l).pop() ?? null;
        return [l, anchoredLine(line, est, pr)];
      }),
    ) as Record<LiftId, ReturnType<typeof anchoredLine> | null>;
    return (lift: LiftId, date: YMD) => {
      const a = anchored[lift];
      return a ? plannedAt(a, date) : null;
    };
  }, [program, sessions, cycles, tmHistory]);
}
