/**
 * Story 24 (D-047, PB-5.6 / PB-5.7): what each accessory moves, for rest by exercise type and for
 * supersets. Static data, eager (the session builder's time model reads it), kept compact.
 */
import { customById } from './custom';
import { MENU, MORE } from './exercises';
import { PB_REST } from '../playbook/rules';

/**
 * Movement patterns. hPush horizontal/incline press · fly chest isolation · vPull pull-ups and pulldowns ·
 * hPull rows · rear rear delts · side side delts · bi biceps · tri triceps · knee knee-dominant legs ·
 * hip hip hinge and glutes · ham leg curls · calf calves · core abs.
 */
export type Mover = 'hPush' | 'fly' | 'vPull' | 'hPull' | 'rear' | 'side' | 'bi' | 'tri' | 'knee' | 'hip' | 'ham' | 'calf' | 'core';

/** What each menu row moves (block overrides after it); exercises take their row's pattern. */
const ROW: Record<string, Mover> = {
  'D1-A1': 'knee', 'D1-A2': 'ham', 'D1-B': 'core', 'D2-A1': 'hPull', 'D2-A2': 'hPush', 'D2-B': 'rear', 'D2-B-D': 'tri',
  'D3-A1': 'hip', 'D3-A2': 'knee', 'D3-B': 'calf', 'D3-B-C': 'core', 'D4-A1': 'vPull', 'D4-A2': 'side', 'D4-B': 'bi',
};
/** Exercises whose row says something else (flys in a pressing row, hinges in a lunge or curl row). */
const OWN: Record<string, Mover> = {
  'db-fly': 'fly', 'cable-fly': 'fly', 'low-to-high-cable-fly': 'fly', 'pec-deck': 'fly',
  'single-leg-rdl': 'hip', 'b-stance-rdl': 'hip', 'cable-sl-rdl': 'hip', 'single-arm-db-row': 'hPull',
};

let MAP: Map<string, Mover> | null = null;
function map(): Map<string, Mover> {
  if (MAP) return MAP;
  const m = new Map<string, Mover>(Object.entries(OWN));
  for (const r of MENU) {
    const mv = ROW[`D${r.day}-${r.slot}-${r.block}`] ?? ROW[`D${r.day}-${r.slot}`];
    if (mv) for (const id of [r.pick, ...r.swaps]) if (!m.has(id)) m.set(id, mv);
  }
  for (const [k, ids] of Object.entries(MORE)) {
    const mv = ROW[k];
    if (mv) for (const id of ids) if (!m.has(id)) m.set(id, mv);
  }
  return (MAP = m);
}

export function moverOf(id: string): Mover | null {
  const c = customById(id);
  return map().get(id) ?? (c ? (ROW[c.row] ?? null) : null);
}

/** PB-5.6: rest class of an accessory (compound 120 s, isolation 90 s, calves and core 60 s). */
export function restClass(id: string): keyof typeof PB_REST {
  const m = moverOf(id);
  if (!m) return 'isolation';
  if (m === 'calf' || m === 'core') return 'short';
  return m === 'hPush' || m === 'vPull' || m === 'hPull' || m === 'knee' || m === 'hip' ? 'compound' : 'isolation';
}

export const restFor = (id: string): number => PB_REST[restClass(id)];

/**
 * PB-5.7: movers that clash in a superset (shared prime movers or grip). Knee and hip work is never paired
 * (heavy lower body needs its full rest). Anything not listed pairs.
 */
const CLASH: Partial<Record<Mover, readonly Mover[]>> = {
  hPush: ['hPush', 'fly', 'tri'],
  fly: ['fly', 'hPush'],
  vPull: ['vPull', 'hPull', 'bi'],
  hPull: ['vPull', 'hPull', 'bi', 'rear'],
  rear: ['rear', 'hPull'],
  side: ['side'],
  bi: ['bi', 'vPull', 'hPull'],
  tri: ['tri', 'hPush'],
  ham: ['ham'],
  calf: ['calf'],
  core: ['core'],
};

/** True when two accessories can run as a superset (PB-5.7). */
export function canPair(a: string, b: string): boolean {
  const x = moverOf(a);
  const y = moverOf(b);
  if (!x || !y || x === 'knee' || x === 'hip' || y === 'knee' || y === 'hip') return false;
  return !CLASH[x]?.includes(y) && !CLASH[y]?.includes(x);
}

/**
 * PB-5.7: pairs neighbouring accessories in the given order (main lifts never pair). Returns, for each
 * index, the index of its partner (or -1). `skip` marks exercises that must stay single.
 */
export function pairIndexes(ids: readonly (string | null)[], skip: (i: number) => boolean = () => false): number[] {
  const out = ids.map(() => -1);
  for (let i = 0; i + 1 < ids.length; i++) {
    const a = ids[i];
    const b = ids[i + 1];
    if (out[i] !== -1 || !a || !b || skip(i) || skip(i + 1) || !canPair(a, b)) continue;
    out[i] = i + 1;
    out[i + 1] = i;
    i++;
  }
  return out;
}
