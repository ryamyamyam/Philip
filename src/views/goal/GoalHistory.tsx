import { useLiveQuery } from 'dexie-react-hooks';
import { useToast } from '../../components/Toast';
import { db } from '../../db/db';
import { canUndo, undoGoalPlan } from '../../db/goalRepo';
import { useCycles, useTrainingProgram, useWorkoutSessions } from '../../hooks/useData';
import { tg } from '../../i18n/goal';
import { todayYmd } from '../../lib/date';
import { goalGroups, type CycleStatus, type GoalStatus } from '../../lib/goal/history';
import { t21 } from '../../i18n/s21';
import { fmtDate } from '../../lib/format';
import { fmtIn } from '../workout/units';
import ReplanButton from './ReplanButton';

/**
 * Story 11 §6.5: goals, planned vs what happened, newest first, with Undo for the last applied plan
 * while it's still allowed. Story 21: each goal once with its cycles underneath (lib/goal/history.ts).
 */
export function GoalHistory({ unit }: { unit: 'kg' | 'lb' }) {
  const toast = useToast();
  const cycles = useCycles();
  const sessions = useWorkoutSessions();
  const program = useTrainingProgram();
  const changes = useLiveQuery(() => db.planChanges.orderBy('at').toArray(), []);
  if (!cycles || !sessions || !changes || program === undefined || cycles.length === 0) return null;
  const today = todayYmd();
  const last = [...changes].reverse().find((c) => c.status === 'applied');
  const undoable = last && canUndo(last, sessions, Date.now()) === 'ok' ? last : null;
  // Story 21 (D-044): each goal once, its cycles underneath (a goal runs across cycles).
  const groups = goalGroups(cycles, program?.currentCycle ?? 0, today);
  return (
    <section className="card stack-sm" aria-labelledby="goal-hist-h">
      <h2 id="goal-hist-h">{tg('goal.history.title')}</h2>
      <ol className="goal-history">
        {groups.map((g) => (
          <li key={g.cycles[g.cycles.length - 1]!.index} className="stack-xs" data-testid="goal-group">
            <span className="num">
              {t21('goals.row', { start: fmtIn(g.goal.startWeightKg, unit), end: fmtIn(g.goal.endWeightKg, unit), date: fmtDate(g.date, 'short') })}
            </span>
            <span className="small muted">{goalStatusText(g.status)}</span>
            <ul className="goal-cycles">
              {g.cycles.map((c) => (
                <li key={c.index} className="small num" data-testid="goal-cycle">
                  {c.end
                    ? t21('goals.cycleSpan', { n: c.index, from: fmtDate(c.start, 'short'), to: fmtDate(c.end, 'short') })
                    : t21('goals.cycleFrom', { n: c.index, from: fmtDate(c.start, 'short') })}
                  {' · '}
                  {cycleStatusText(c.status)}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      <ReplanButton />
      {undoable?.id !== undefined && (
        <button
          type="button"
          className="btn btn-ghost btn-block"
          onClick={() =>
            void undoGoalPlan(undoable.id as number, today)
              .then(() => toast(tg('goal.undone')))
              .catch(() => toast(tg('goal.stale')))
          }
        >
          {tg('goal.history.undo')}
        </button>
      )}
    </section>
  );
}

function goalStatusText(s: GoalStatus): string {
  switch (s.kind) {
    case 'reached':
      return s.daysEarly > 0 ? t21('goals.reachedEarly', { date: fmtDate(s.date, 'short'), days: s.daysEarly }) : t21('goals.reached', { date: fmtDate(s.date, 'short') });
    case 'inProgress':
      return t21('goals.inProgress');
    case 'pastDate':
      return t21('goals.pastDate');
    case 'ended':
      return t21('goals.ended');
    case 'missed':
      return t21('goals.missed');
  }
}

function cycleStatusText(s: CycleStatus): string {
  switch (s.kind) {
    case 'current':
      return t21('goals.cycleCurrent');
    case 'reached':
      return t21('goals.cycleReached', { date: fmtDate(s.date, 'short') });
    case 'ended':
      return t21('goals.cycleEnded');
    case 'done':
      return t21('goals.cycleDone');
  }
}
