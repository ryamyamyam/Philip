/** Story 32 (D-055): validates the imported past-training block of a backup. */
import type { ImportedExercise, ImportedHistory, ImportedPr, ImportedSession } from '../../../db/types';
import { isValidYmd } from '../../date';
import { LIFTS } from '../program';
import { fail, list, num, obj, oneOf, str } from './check';

function set(x: unknown, path: string): [number, number] {
  if (!Array.isArray(x) || x.length !== 2) fail(path, 'not a set');
  const [kg, reps] = x as unknown[];
  if (typeof kg !== 'number' || !Number.isFinite(kg) || kg < 0 || kg > 1000) fail(path, 'bad kg');
  if (typeof reps !== 'number' || !Number.isInteger(reps) || reps < 1 || reps > 100) fail(path, 'bad reps');
  return [kg, reps];
}

function exercise(x: unknown, path: string): ImportedExercise {
  const o = obj(x, path);
  return {
    name: str(o, 'name', path, 80),
    exerciseId: o.exerciseId == null ? null : str(o, 'exerciseId', path, 60),
    lift: o.lift == null ? null : oneOf(o, 'lift', LIFTS, path),
    sets: list(o.sets, `${path}.sets`).map((s, i) => set(s, `${path}.sets[${i}]`)),
    ...(o.perHand === true ? { perHand: true as const } : {}),
    ...(o.assist === true ? { assist: true as const } : {}),
  };
}

function session(x: unknown, path: string): ImportedSession {
  const o = obj(x, path);
  const date = str(o, 'date', path, 10);
  if (!isValidYmd(date)) fail(`${path}.date`, 'bad date');
  return { date, exercises: list(o.exercises, `${path}.exercises`).map((e, i) => exercise(e, `${path}.exercises[${i}]`)) };
}

function pr(x: unknown, path: string): ImportedPr {
  const o = obj(x, path);
  const date = str(o, 'date', path, 10);
  if (!isValidYmd(date)) fail(`${path}.date`, 'bad date');
  return { lift: oneOf(o, 'lift', LIFTS, path), date, kg: num(o, 'kg', path, 0, 1000), ...(o.note != null ? { note: str(o, 'note', path, 60) } : {}) };
}

export function history(x: unknown): ImportedHistory {
  const o = obj(x, 'history');
  return {
    importedAt: num(o, 'importedAt', 'history'),
    source: str(o, 'source', 'history', 120),
    sessions: list(o.sessions, 'history.sessions').map((s, i) => session(s, `history.sessions[${i}]`)),
    prs: list(o.prs, 'history.prs').map((p, i) => pr(p, `history.prs[${i}]`)),
  };
}
