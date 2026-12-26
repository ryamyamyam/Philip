/** Story 32 (D-055): validates the imported past-training block of a backup. */
import type { BodyImportReceipt, ImportedExercise, ImportedHistory, ImportedPr, ImportedSession, WeightEntry, YMD } from '../../../db/types';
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

/**
 * Story 39 (S-B1): the body-import receipt. Validated strictly rather than passed through, because
 * `replaced` is written straight back into the weight log when he taps "Remove imported readings".
 * The blocks are the bulk and cut spans his headers marked; a stored weigh-in carries no phase, so
 * they only exist here and a restore without them loses them.
 */
export function bodyImport(x: unknown): BodyImportReceipt {
  const p = 'bodyImport';
  const o = obj(x, p);
  const ymd = (v: unknown, path: string): YMD => (isValidYmd(v) ? v : fail(path, 'date'));
  return {
    at: num(o, 'at', p, 0),
    dates: list(o.dates, `${p}.dates`).map((v, i) => ymd(v, `${p}.dates[${i}]`)),
    blocks: list(o.blocks, `${p}.blocks`).map((v, i) => {
      const q = `${p}.blocks[${i}]`;
      const b = obj(v, q);
      return {
        phase: b.phase == null ? null : oneOf(b, 'phase', ['gain', 'lose'] as const, q),
        from: ymd(b.from, q),
        to: ymd(b.to, q),
        weeks: num(b, 'weeks', q, 0, 10000),
        kg: num(b, 'kg', q, -400, 400),
        kgPerWeek: num(b, 'kgPerWeek', q, -100, 100),
        bodyFat: b.bodyFat == null ? null : num(b, 'bodyFat', q, 0, 100),
        muscle: b.muscle == null ? null : num(b, 'muscle', q, 0, 100),
        rows: num(b, 'rows', q, 0, 100000),
      };
    }),
    ...(o.wrote != null
      ? {
          wrote: list(o.wrote, `${p}.wrote`).map((v, i) => {
            const q = `${p}.wrote[${i}]`;
            const w = obj(v, q);
            return { date: ymd(w.date, q), updatedAt: num(w, 'updatedAt', q, 0) };
          }),
        }
      : {}),
    ...(o.replaced != null
      ? {
          replaced: list(o.replaced, `${p}.replaced`).map((v, i) => {
            const q = `${p}.replaced[${i}]`;
            const w = obj(v, q);
            // Kept as the weigh-in it was, with the two fields the weight log cannot do without checked.
            return { ...(w as object), date: ymd(w.date, q), weightKg: num(w, 'weightKg', q, 0, 400) } as WeightEntry;
          }),
        }
      : {}),
  };
}
