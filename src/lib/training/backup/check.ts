/** Story 30 (D-053): the small strict readers every backup validator uses (moved out of trainingBackup.ts). */

export class TrainingBackupError extends Error {
  constructor(msg: string) {
    super(msg);
    this.name = 'TrainingBackupError';
  }
}

export type Obj = Record<string, unknown>;
export const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
export const LIFTS = ['squat', 'bench', 'rdl', 'ohp'] as const;
export const BLOCKS = ['A', 'B', 'C', 'D'] as const;
export const PHASES = ['lose', 'maintain', 'gain'] as const;

export function fail(path: string, msg: string): never {
  throw new TrainingBackupError(`training.${path}: ${msg}`);
}
export function obj(x: unknown, path: string): Obj {
  if (!isObj(x)) fail(path, 'not an object');
  return x;
}
export function list(x: unknown, path: string): unknown[] {
  if (x == null) return [];
  if (!Array.isArray(x)) fail(path, 'must be a list');
  return x;
}
export function num(o: Obj, k: string, path: string, min = -1e15, max = 1e15): number {
  const v = o[k];
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) fail(path, `${k} must be a number in range`);
  return v;
}
export function numOrNull(o: Obj, k: string, path: string, min?: number, max?: number): number | null {
  return o[k] == null ? null : num(o, k, path, min, max);
}
export function str(o: Obj, k: string, path: string, max = 200): string {
  const v = o[k];
  if (typeof v !== 'string' || v.length > max) fail(path, `${k} must be text`);
  return v;
}
export function oneOf<T extends string>(o: Obj, k: string, allowed: readonly T[], path: string): T {
  const v = o[k];
  if (typeof v !== 'string' || !(allowed as readonly string[]).includes(v)) fail(path, `${k} has an unexpected value`);
  return v as T;
}
export function int<T extends number>(o: Obj, k: string, allowed: readonly T[], path: string): T {
  const v = o[k];
  if (typeof v !== 'number' || !(allowed as readonly number[]).includes(v)) fail(path, `${k} has an unexpected value`);
  return v as T;
}
export const bool = (o: Obj, k: string) => o[k] === true;

export function tms(x: unknown, path: string): Record<(typeof LIFTS)[number], number> {
  const o = obj(x, path);
  return {
    squat: num(o, 'squat', path, 0, 1000),
    bench: num(o, 'bench', path, 0, 1000),
    rdl: num(o, 'rdl', path, 0, 1000),
    ohp: num(o, 'ohp', path, 0, 1000),
  };
}
