/**
 * Story 21 (D-044): Progress › Goals groups cycles under the goal they served. Pure, tested.
 *
 * A goal runs across cycles (each cycle snapshots it at its start), so cycles in a row with the same goal
 * (start and end weight, body-fat line, goal date) form one group; a changed goal starts a new group.
 * Cycle status: Current (the program's running cycle, not closed) / Reached {date} / Ended early (restart)
 * / Done. Goal status: Reached / In progress (running, on or before its date) / Past its date (running,
 * after it) / Ended (closed by a restart) / Missed (closed, date passed, not reached).
 */
import type { CycleRecord, YMD } from '../../db/types';
import { addDays, daysBetween, toYmd } from '../date';

export type CycleStatus = { kind: 'current' } | { kind: 'reached'; date: YMD } | { kind: 'ended' } | { kind: 'done' };

export type GoalStatus =
  | { kind: 'reached'; date: YMD; daysEarly: number }
  | { kind: 'inProgress' }
  | { kind: 'pastDate' }
  | { kind: 'ended' }
  | { kind: 'missed' };

export interface CycleRow {
  index: number;
  start: YMD;
  /** Last day of the cycle; null while it runs. */
  end: YMD | null;
  status: CycleStatus;
}

export interface GoalGroup {
  goal: CycleRecord['goal'];
  /** The goal date (deadline, or the first cycle's 4 weeks for older goals). */
  date: YMD;
  status: GoalStatus;
  /** Newest first. */
  cycles: CycleRow[];
}

const sameGoal = (a: CycleRecord['goal'], b: CycleRecord['goal']) =>
  a.startWeightKg === b.startWeightKg && a.endWeightKg === b.endWeightKg && (a.bfLinePct ?? null) === (b.bfLinePct ?? null) && (a.deadline ?? null) === (b.deadline ?? null);

/** Groups, newest first. `currentCycle` = program.currentCycle (0 = none running). */
export function goalGroups(cycles: readonly CycleRecord[], currentCycle: number, today: YMD): GoalGroup[] {
  const sorted = [...cycles].sort((a, b) => a.index - b.index);
  const rows: { c: CycleRecord; row: CycleRow }[] = sorted.map((c, i) => {
    const start = toYmd(new Date(c.startedAt));
    const next = sorted[i + 1];
    const running = c.index === currentCycle && !c.endedEarly && !c.reachedAt;
    const end = running ? null : c.endedEarly ? toYmd(new Date(c.endedEarly.at)) : c.reachedAt ? c.reachedAt : next ? addDays(toYmd(new Date(next.startedAt)), -1) : null;
    const status: CycleStatus = running
      ? { kind: 'current' }
      : c.reachedAt
        ? { kind: 'reached', date: c.reachedAt }
        : c.endedEarly?.reason === 'restart'
          ? { kind: 'ended' }
          : { kind: 'done' };
    return { c, row: { index: c.index, start, end, status } };
  });

  const groups: { goal: CycleRecord['goal']; rows: typeof rows }[] = [];
  for (const r of rows) {
    const last = groups[groups.length - 1];
    // A reached goal always closes its group: the next cycle serves a new goal even if the numbers repeat.
    const lastClosed = last?.rows.some((x) => x.c.reachedAt);
    if (last && !lastClosed && sameGoal(last.goal, r.c.goal)) last.rows.push(r);
    else groups.push({ goal: r.c.goal, rows: [r] });
  }

  return groups
    .map((g) => {
      const first = g.rows[0]!;
      const date = g.goal.deadline ?? addDays(first.row.start, 28);
      const reached = g.rows.find((x) => x.c.reachedAt)?.c.reachedAt;
      const running = g.rows.some((x) => x.row.status.kind === 'current');
      const lastRow = g.rows[g.rows.length - 1]!;
      const status: GoalStatus = reached
        ? { kind: 'reached', date: reached, daysEarly: Math.max(0, daysBetween(reached, date)) }
        : running
          ? today <= date
            ? { kind: 'inProgress' }
            : { kind: 'pastDate' }
          : lastRow.row.status.kind === 'ended'
            ? { kind: 'ended' }
            : today <= date && lastRow.c.index === Math.max(...cycles.map((c) => c.index))
              ? { kind: 'inProgress' }
              : { kind: 'missed' };
      return { goal: g.goal, date, status, cycles: g.rows.map((x) => x.row).reverse() };
    })
    .reverse();
}
