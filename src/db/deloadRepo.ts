/**
 * Story 20 (D-043, PB-9.2): writes for "Skip the deload?". Skip closes the deload sessions (status
 * 'skipped', `skipReason: 'deload'`, dated today) so the cycle is done and the usual cycle briefing starts
 * the next one; the TM step there follows `deloadCall.stepLifts` (`nextCycle.ts#progressionFor`).
 * Keep only records the answer. Undo (24 h) works until the next cycle is started.
 */
import { db, newId, type PhilipDB } from './db';
import type { CycleRecord } from './types';
import { todayYmd } from '../lib/date';
import { UNDO_MS } from '../lib/training/breaks';
import { deloadQuestion, deloadRefs, type DeloadCall } from '../lib/training/deload';
import { blockForCycle } from '../lib/training/program';

async function current(database: PhilipDB) {
  const program = await database.trainingProgram.get('me');
  if (!program || program.currentCycle < 1) return null;
  const cycle = await database.cycles.where('index').equals(program.currentCycle).first();
  if (!cycle) return null;
  return { program, cycle, sessions: await database.workoutSessions.toArray() };
}

/** Answers the PB-9.2 question. Returns the stored call, or null when the question no longer applies. */
export async function answerDeload(choice: DeloadCall['choice'], database: PhilipDB = db, today = todayYmd(), now = Date.now()): Promise<DeloadCall | null> {
  return database.transaction('rw', [database.trainingProgram, database.cycles, database.workoutSessions], async () => {
    const ctx = await current(database);
    if (!ctx) return null;
    const { program, cycle, sessions } = ctx;
    const q = deloadQuestion({ today, cycle, sessions, program });
    if (!q) return null;
    const skippedIds: string[] = [];
    if (choice === 'skip') {
      for (const r of deloadRefs(sessions, cycle.index, program)) {
        const id = newId();
        skippedIds.push(id);
        await database.workoutSessions.put({
          id,
          date: today,
          cycle: cycle.index,
          block: blockForCycle(cycle.index),
          week: r.week,
          day: r.day,
          status: 'skipped',
          skipReason: 'deload',
          estMinutes: 0,
          startedAt: now,
          finishedAt: now,
          exercises: [],
        });
      }
    }
    const call: DeloadCall = { choice, at: now, since: q.since, stepLifts: choice === 'skip' ? q.stepLifts : [], skippedIds };
    await database.cycles.put({ ...cycle, deloadCall: call } as CycleRecord);
    return call;
  });
}

/** Undo of "Skip the deload" within 24 h, while the next cycle hasn't started: the deload is back. */
export async function undoDeloadSkip(cycleIndex: number, database: PhilipDB = db, now = Date.now()): Promise<boolean> {
  return database.transaction('rw', [database.trainingProgram, database.cycles, database.workoutSessions], async () => {
    const program = await database.trainingProgram.get('me');
    const cycle = await database.cycles.where('index').equals(cycleIndex).first();
    const call = cycle?.deloadCall;
    if (!program || !cycle || !call || call.choice !== 'skip' || program.currentCycle !== cycleIndex || now - call.at > UNDO_MS) return false;
    for (const id of call.skippedIds) {
      const s = await database.workoutSessions.get(id);
      if (s && s.status === 'skipped' && s.skipReason === 'deload') await database.workoutSessions.delete(id);
    }
    const { deloadCall: _d, ...rest } = cycle;
    await database.cycles.put(rest);
    return true;
  });
}

/** Undo is offered while this is true. */
export const canUndoSkip = (cycle: Pick<CycleRecord, 'index' | 'deloadCall'> | null | undefined, currentCycle: number, now: number): boolean =>
  !!cycle?.deloadCall && cycle.deloadCall.choice === 'skip' && cycle.index === currentCycle && now - cycle.deloadCall.at <= UNDO_MS;
