/**
 * Philip's exercise library and menu (Story 5 §4.3 + Appendix A, T-012). Static data, not stored.
 * Names and technique cues live in `en.ts` (`exercise.<id>`, `cue.<id>`); why-lines per slot
 * (`why.D<day>-<slot>`).
 */
import { customById, customInfo, customsForRow } from './custom';
import { focusSlotFor } from './focusSlots';
import type { Block, Day, LiftId, Week } from './program';

/** Story 20 (PB-4.9): which program week a menu is for (focus changes start at a week). */
export type At = { cycle: number; week: Week };

/**
 * Story 21 (PB-4.9): extra accessory slots Focus adds when a day has time left (C1, C2, …). They exist
 * only in the stored focus (`FocusSlot.kind === 'added'`); today's menu has A1, A2 and B.
 */
export const EXTRA_SLOTS = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6'] as const;
export type ExtraSlot = (typeof EXTRA_SLOTS)[number];
export type BaseSlot = 'A1' | 'A2' | 'B';
export type Slot = BaseSlot | ExtraSlot;
export const BASE_SLOTS: readonly BaseSlot[] = ['A1', 'A2', 'B'];
export const isExtraSlot = (s: string): s is ExtraSlot => (EXTRA_SLOTS as readonly string[]).includes(s);

export interface ExerciseInfo {
  /** Done one leg or arm at a time: reps are per side and the set takes twice as long. */
  perSide?: boolean;
  /** Held for time (seconds) instead of reps. */
  timed?: boolean;
  /** Bodyweight movement: orders give reps; load is optional and added on top. */
  bodyweight?: boolean;
  /** A barbell lift loaded with plates (gets the plate line). */
  barbell?: boolean;
  /** Two dumbbells, one per hand (Story 7, OBS-C94181): the weight is per hand and reads "2 × 12.5 kg". */
  pair?: boolean;
  /**
   * Story 22 (OBS-70CF9A): a bodyweight move that never takes added load (hanging and floor core moves,
   * ball and slider curls). No weight field, no load options: it progresses by reps and sets only.
   */
  noLoad?: boolean;
}

const ps = { perSide: true } as const;
const bw = { bodyweight: true } as const;
const bw0 = { bodyweight: true, noLoad: true } as const;
const bb = { barbell: true } as const;
const timed = { timed: true } as const;
const db2 = { pair: true } as const;

export const EXERCISES = {
  // Main lifts and their block-D variants
  'squat': bb, 'bench': bb, 'rdl': bb, 'ohp': bb,
  'pause-squat': bb, 'pause-bench': bb, 'pause-rdl': bb, 'tempo-ohp': bb,
  // Day 1
  'bulgarian-split-squat': { ...ps, ...db2 }, 'hack-squat': {}, 'single-leg-leg-press': ps, 'leg-press': {}, 'pendulum-squat': {},
  'ffe-reverse-lunge': { ...ps, ...db2 }, 'walking-lunge': { ...ps, ...db2 }, 'goblet-squat': {}, 'heel-raised-db-squat': {}, 'belt-squat': {},
  'lying-leg-curl': {}, 'seated-leg-curl': {}, 'swiss-ball-leg-curl': bw0, 'single-leg-seated-curl': ps,
  'nordic-curl': bw, 'glute-ham-raise': bw, 'single-leg-leg-curl': ps, 'slider-leg-curl': bw0,
  'hanging-knee-raise': bw0, 'captains-chair-raise': bw0, 'reverse-crunch': bw0, 'cable-crunch': {}, 'machine-crunch': {},
  'decline-crunch': bw, 'ab-wheel': bw0, 'ball-rollout': bw0, 'body-saw': bw0, 'pallof-press': ps,
  'dead-bug': { ...bw0, ...ps }, 'side-plank': { ...bw, ...ps, ...timed },
  // Day 2
  'cs-db-row': db2, 'seal-row': bb, 'cs-tbar-row': {}, 'seated-cable-row': {}, 'machine-row': {}, 'wide-cable-row': {},
  'barbell-row': bb, 'pendlay-row': bb, 'tbar-row': {}, 'single-arm-db-row': ps, 'single-arm-cable-row': ps, 'meadows-row': ps,
  'incline-db-press': db2, 'incline-bb-press': bb, 'incline-machine-press': {}, 'machine-chest-press': {}, 'db-bench-press': db2,
  'weighted-push-up': bw, 'dips': bw, 'close-grip-bench': bb, 'db-fly': db2, 'cable-fly': {}, 'low-to-high-cable-fly': {}, 'pec-deck': {},
  'face-pull': {}, 'cable-rear-delt-fly': {}, 'band-face-pull': bw, 'rear-delt-fly': db2, 'reverse-pec-deck': {},
  'band-pull-apart': bw, 'prone-y-raise': db2, 'triceps-pushdown': {}, 'overhead-cable-extension': {}, 'db-kickback': db2,
  // Day 3
  'hip-thrust': bb, 'bb-glute-bridge': bb, 'machine-glute-bridge': {}, 'back-extension': bw, 'reverse-hyper': {},
  // Story 19 (OBS-51786D): no-machine fallbacks for the hip-extension row
  'glute-bridge': bw, 'single-leg-glute-bridge': { ...bw, ...ps }, 'db-hip-thrust': {},
  'good-morning': bb, 'ssb-good-morning': bb, 'cable-pull-through': {}, 'kb-swing': {},
  'reverse-lunge': { ...ps, ...db2 }, 'split-squat': { ...ps, ...db2 }, 'step-up': { ...ps, ...db2 }, 'single-leg-rdl': { ...ps, ...db2 }, 'b-stance-rdl': ps, 'cable-sl-rdl': ps,
  'db-reverse-lunge': { ...ps, ...db2 }, 'deficit-reverse-lunge': { ...ps, ...db2 }, 'lateral-lunge': ps,
  'standing-calf-raise': {}, 'leg-press-calf-raise': {}, 'smith-calf-raise': {}, 'seated-calf-raise': {},
  'single-leg-db-calf-raise': ps, 'weighted-plank': { ...bw, ...timed }, 'rkc-plank': { ...bw, ...timed },
  'long-lever-plank': { ...bw, ...timed }, 'tempo-calf-raise': {}, 'single-leg-calf-raise': ps, 'donkey-calf-raise': {},
  // Day 4
  'pull-up': bw, 'assisted-pull-up': {}, 'lat-pulldown': {}, 'single-arm-pulldown': ps, 'machine-pulldown': {},
  'chin-up': bw, 'neutral-pull-up': bw, 'close-grip-pulldown': {}, 'neutral-pulldown': {}, 'single-arm-cable-pulldown': ps,
  'machine-high-row': {}, 'db-lateral-raise': db2, 'cable-lateral-raise': ps, 'machine-lateral-raise': {}, 'cable-y-raise': {},
  'lean-away-lateral-raise': ps, 'btb-cable-lateral-raise': ps, 'seated-db-lateral-raise': db2,
  'db-curl': db2, 'cable-curl': {}, 'ez-curl': {}, 'preacher-curl': {}, 'hammer-curl': db2, 'rope-hammer-curl': {},
  'cross-body-hammer-curl': db2, 'incline-db-curl': db2, 'bayesian-curl': ps, 'spider-curl': db2,
} as const satisfies Record<string, ExerciseInfo>;

export type ExerciseId = keyof typeof EXERCISES;

export const EXERCISE_IDS = Object.keys(EXERCISES) as ExerciseId[];

export function exerciseInfo(id: ExerciseId): ExerciseInfo {
  const custom = customById(id);
  return (EXERCISES as Record<string, ExerciseInfo>)[id] ?? (custom ? customInfo(custom.kind) : {});
}

/**
 * OBS-41CEBE: what "kg" means for an exercise, for Philip's prompts. Loads are only comparable within
 * one exercise: 12.5 kg per hand on dumbbells, 40 kg on a machine stack and 50 kg on a barbell are
 * different things.
 */
export function loadKind(id: string): string {
  const info = exerciseInfo(id as ExerciseId);
  if (info.barbell) return 'barbell, kg = whole bar';
  if (info.pair) return 'two dumbbells, kg per hand';
  if (info.timed) return 'held for time';
  if (info.bodyweight) return 'bodyweight, kg = added load';
  return 'machine, cable or one weight, kg as set on it';
}

/** The rule every coaching prompt carries (OBS-41CEBE). */
export const LOAD_RULE =
  'Loads are only comparable within the same exercise. A swapped exercise (different machine, cable, dumbbells or barbell) has its own history and its own starting weight: never carry a weight across exercises or judge one exercise\'s load by another\'s. Dumbbell weights are per hand; machine numbers depend on the machine.';

/** Main lift per day and its block-D (paused or tempo) variant. */
export const MAIN_EXERCISE: Record<LiftId, { normal: ExerciseId; control: ExerciseId }> = {
  squat: { normal: 'squat', control: 'pause-squat' },
  bench: { normal: 'bench', control: 'pause-bench' },
  rdl: { normal: 'rdl', control: 'pause-rdl' },
  ohp: { normal: 'ohp', control: 'tempo-ohp' },
};

export interface MenuSlot {
  day: Day;
  slot: Slot;
  block: Block;
  pick: ExerciseId;
  swaps: readonly [ExerciseId, ExerciseId];
  /** Reps (or seconds, for timed holds), per side where the exercise is one-sided. */
  repMin: number;
  repMax: number;
}

type Row = [Slot, Block, ExerciseId, ExerciseId, ExerciseId, number, number];
const rows = (day: Day, list: Row[]): MenuSlot[] =>
  list.map(([slot, block, pick, s1, s2, repMin, repMax]) => ({ day, slot, block, pick, swaps: [s1, s2], repMin, repMax }));

/** Appendix A: Philip's pick and two approved swaps for every day × slot × block (rep ranges per §4.3). */
export const MENU: readonly MenuSlot[] = [
  ...rows(1, [
    ['A1', 'A', 'bulgarian-split-squat', 'hack-squat', 'single-leg-leg-press', 8, 10],
    ['A1', 'B', 'leg-press', 'hack-squat', 'pendulum-squat', 12, 15],
    ['A1', 'C', 'ffe-reverse-lunge', 'bulgarian-split-squat', 'walking-lunge', 6, 8],
    ['A1', 'D', 'goblet-squat', 'heel-raised-db-squat', 'belt-squat', 10, 12],
    ['A2', 'A', 'lying-leg-curl', 'seated-leg-curl', 'swiss-ball-leg-curl', 10, 12],
    ['A2', 'B', 'seated-leg-curl', 'lying-leg-curl', 'single-leg-seated-curl', 12, 15],
    ['A2', 'C', 'nordic-curl', 'glute-ham-raise', 'lying-leg-curl', 4, 6],
    ['A2', 'D', 'single-leg-leg-curl', 'swiss-ball-leg-curl', 'slider-leg-curl', 10, 12],
    ['B', 'A', 'hanging-knee-raise', 'captains-chair-raise', 'reverse-crunch', 10, 15],
    ['B', 'B', 'cable-crunch', 'machine-crunch', 'decline-crunch', 12, 15],
    ['B', 'C', 'ab-wheel', 'ball-rollout', 'body-saw', 8, 12],
    ['B', 'D', 'pallof-press', 'dead-bug', 'side-plank', 10, 10],
  ]),
  ...rows(2, [
    ['A1', 'A', 'cs-db-row', 'seal-row', 'cs-tbar-row', 8, 12],
    ['A1', 'B', 'seated-cable-row', 'machine-row', 'wide-cable-row', 12, 15],
    ['A1', 'C', 'barbell-row', 'pendlay-row', 'tbar-row', 6, 8],
    ['A1', 'D', 'single-arm-db-row', 'single-arm-cable-row', 'meadows-row', 10, 12],
    ['A2', 'A', 'incline-db-press', 'incline-bb-press', 'incline-machine-press', 8, 12],
    ['A2', 'B', 'machine-chest-press', 'db-bench-press', 'weighted-push-up', 12, 15],
    ['A2', 'C', 'dips', 'close-grip-bench', 'weighted-push-up', 6, 8],
    ['A2', 'D', 'db-fly', 'cable-fly', 'pec-deck', 10, 12],
    ['B', 'A', 'face-pull', 'cable-rear-delt-fly', 'band-face-pull', 15, 20],
    ['B', 'B', 'rear-delt-fly', 'reverse-pec-deck', 'cable-rear-delt-fly', 15, 20],
    ['B', 'C', 'band-pull-apart', 'face-pull', 'prone-y-raise', 15, 20],
    ['B', 'D', 'triceps-pushdown', 'overhead-cable-extension', 'db-kickback', 10, 12],
  ]),
  ...rows(3, [
    ['A1', 'A', 'hip-thrust', 'bb-glute-bridge', 'machine-glute-bridge', 8, 12],
    ['A1', 'B', 'back-extension', 'reverse-hyper', 'glute-ham-raise', 10, 15],
    ['A1', 'C', 'good-morning', 'ssb-good-morning', 'back-extension', 6, 8],
    ['A1', 'D', 'cable-pull-through', 'kb-swing', 'reverse-hyper', 12, 15],
    ['A2', 'A', 'walking-lunge', 'reverse-lunge', 'split-squat', 10, 10],
    ['A2', 'B', 'step-up', 'bulgarian-split-squat', 'walking-lunge', 12, 12],
    ['A2', 'C', 'single-leg-rdl', 'b-stance-rdl', 'cable-sl-rdl', 6, 8],
    ['A2', 'D', 'db-reverse-lunge', 'deficit-reverse-lunge', 'lateral-lunge', 10, 10],
    ['B', 'A', 'standing-calf-raise', 'leg-press-calf-raise', 'smith-calf-raise', 10, 15],
    ['B', 'B', 'seated-calf-raise', 'leg-press-calf-raise', 'single-leg-db-calf-raise', 15, 20],
    ['B', 'C', 'weighted-plank', 'rkc-plank', 'long-lever-plank', 30, 45],
    ['B', 'D', 'tempo-calf-raise', 'single-leg-calf-raise', 'donkey-calf-raise', 10, 12],
  ]),
  ...rows(4, [
    ['A1', 'A', 'pull-up', 'assisted-pull-up', 'lat-pulldown', 6, 10],
    ['A1', 'B', 'lat-pulldown', 'single-arm-pulldown', 'machine-pulldown', 12, 15],
    ['A1', 'C', 'chin-up', 'neutral-pull-up', 'close-grip-pulldown', 5, 8],
    ['A1', 'D', 'neutral-pulldown', 'single-arm-cable-pulldown', 'machine-high-row', 10, 12],
    ['A2', 'A', 'db-lateral-raise', 'cable-lateral-raise', 'machine-lateral-raise', 12, 20],
    ['A2', 'B', 'cable-lateral-raise', 'machine-lateral-raise', 'db-lateral-raise', 15, 20],
    ['A2', 'C', 'db-lateral-raise', 'machine-lateral-raise', 'cable-y-raise', 10, 12],
    ['A2', 'D', 'lean-away-lateral-raise', 'btb-cable-lateral-raise', 'seated-db-lateral-raise', 12, 15],
    ['B', 'A', 'db-curl', 'cable-curl', 'ez-curl', 10, 15],
    ['B', 'B', 'ez-curl', 'cable-curl', 'preacher-curl', 12, 15],
    ['B', 'C', 'hammer-curl', 'rope-hammer-curl', 'cross-body-hammer-curl', 6, 8],
    ['B', 'D', 'incline-db-curl', 'bayesian-curl', 'spider-curl', 10, 12],
  ]),
];

export const slotKey = (day: Day, slot: Slot, block: Block): string => `D${day}-${slot}-${block}`;

export function menuSlot(day: Day, slot: Slot, block: Block, at?: At): MenuSlot {
  // Story 21 (PB-4.9): an extra slot is the focus's own (pick, swaps, rep range).
  if (isExtraSlot(slot)) {
    const x = focusSlotFor(day, slot, block, at) ?? focusSlotFor(day, slot, block);
    if (!x?.pick || !x.swaps) throw new Error(`No menu slot ${slotKey(day, slot, block)}`);
    return { day, slot, block, pick: x.pick as ExerciseId, swaps: x.swaps as [ExerciseId, ExerciseId], repMin: x.repMin ?? 10, repMax: x.repMax ?? 12 };
  }
  const m = MENU.find((s) => s.day === day && s.slot === slot && s.block === block);
  if (!m) throw new Error(`No menu slot ${slotKey(day, slot, block)}`);
  // Story 20 (PB-4.9): a slot the focus moved to another muscle has its own pick, swaps and rep range.
  const f = focusSlotFor(day, slot, block, at);
  if (f?.kind === 'moved' && f.pick && f.swaps) {
    return { ...m, pick: f.pick as ExerciseId, swaps: f.swaps as [ExerciseId, ExerciseId], repMin: f.repMin ?? m.repMin, repMax: f.repMax ?? m.repMax };
  }
  return m;
}

/** Story 20: the slot trains another muscle now (its row's own exercises don't fit it). Story 21: extra slots too. */
const moved = (day: Day, slot: Slot, block: Block, at?: At): boolean => {
  const k = focusSlotFor(day, slot, block, at)?.kind;
  return k === 'moved' || k === 'added' || isExtraSlot(slot);
};

/**
 * Story 19 (OBS-51786D): more options per menu row, shown under the two approved swaps. Same movement
 * first, then the same muscles, and always at least one that needs no machine (bodyweight, dumbbells
 * or a bench; `FREE`). Keyed `D<day>-<slot>`, with a block override where a block trains something else.
 */
export const MORE: Readonly<Record<string, readonly ExerciseId[]>> = {
  'D1-A1': ['goblet-squat', 'bulgarian-split-squat', 'walking-lunge', 'split-squat', 'step-up', 'heel-raised-db-squat'],
  'D1-A2': ['swiss-ball-leg-curl', 'slider-leg-curl', 'nordic-curl', 'single-leg-rdl', 'lying-leg-curl', 'seated-leg-curl'],
  'D1-B': ['reverse-crunch', 'dead-bug', 'decline-crunch', 'hanging-knee-raise', 'ab-wheel', 'side-plank'],
  'D2-A1': ['single-arm-db-row', 'cs-db-row', 'seated-cable-row', 'barbell-row'],
  'D2-A2': ['db-bench-press', 'incline-db-press', 'weighted-push-up', 'dips'],
  'D2-B': ['rear-delt-fly', 'band-pull-apart', 'prone-y-raise', 'face-pull'],
  'D2-B-D': ['db-kickback', 'dips', 'overhead-cable-extension', 'close-grip-bench'],
  'D3-A1': ['glute-bridge', 'single-leg-glute-bridge', 'db-hip-thrust', 'back-extension', 'single-leg-rdl', 'cable-pull-through', 'kb-swing'],
  'D3-A2': ['reverse-lunge', 'split-squat', 'step-up', 'bulgarian-split-squat', 'db-reverse-lunge', 'single-leg-rdl'],
  'D3-B': ['single-leg-calf-raise', 'single-leg-db-calf-raise', 'standing-calf-raise', 'seated-calf-raise'],
  'D3-B-C': ['rkc-plank', 'long-lever-plank', 'side-plank', 'dead-bug'],
  'D4-A1': ['pull-up', 'chin-up', 'neutral-pull-up', 'lat-pulldown', 'single-arm-db-row'],
  'D4-A2': ['db-lateral-raise', 'seated-db-lateral-raise', 'cable-lateral-raise', 'machine-lateral-raise'],
  'D4-B': ['db-curl', 'hammer-curl', 'incline-db-curl', 'cross-body-hammer-curl', 'spider-curl'],
};

/** Exercises that need at most dumbbells, a bench, a band, a kettlebell or a bar to hang from. */
export const FREE: ReadonlySet<ExerciseId> = new Set<ExerciseId>([
  ...(Object.keys(EXERCISES) as ExerciseId[]).filter((id) => {
    const i: ExerciseInfo = EXERCISES[id];
    return !!i.bodyweight || !!i.pair;
  }),
  'goblet-squat', 'heel-raised-db-squat', 'db-hip-thrust', 'single-arm-db-row', 'single-leg-db-calf-raise', 'db-kickback', 'kb-swing', 'single-leg-calf-raise', 'single-leg-rdl', 'b-stance-rdl',
]);

/** The menu row a custom exercise belongs to. */
export const rowKey = (day: Day, slot: Slot): string => `D${day}-${slot}`;

/** Philip's pick, the two approved swaps, then the more options (no repeats). */
export function optionsFor(day: Day, slot: Slot, block: Block, at?: At): ExerciseId[] {
  const m = menuSlot(day, slot, block, at);
  const f = focusSlotFor(day, slot, block, at);
  const more = f?.kind === 'moved' || f?.kind === 'added' ? ((f.more ?? []) as ExerciseId[]) : (MORE[`${rowKey(day, slot)}-${block}`] ?? MORE[rowKey(day, slot)] ?? []);
  return [...new Set<ExerciseId>([m.pick, ...m.swaps, ...more])];
}

/** The more options only (what shows under "More options"), plus the owner's own exercises for the row. */
export function moreFor(day: Day, slot: Slot, block: Block, at?: At): string[] {
  const m = menuSlot(day, slot, block, at);
  const top = new Set<string>([m.pick, ...m.swaps]);
  // Story 20: his own exercises belong to the row's muscle; a moved slot doesn't offer them.
  const own = moved(day, slot, block, at) ? [] : customsForRow(rowKey(day, slot)).map((c) => c.id);
  return [...optionsFor(day, slot, block, at).filter((id) => !top.has(id)), ...own];
}

/** The exercise for a slot: the owner's sticky swap if it's offered in this slot, otherwise Philip's pick. */
export function exerciseFor(
  day: Day,
  slot: Slot,
  block: Block,
  choices: Readonly<Record<string, ExerciseId>> = {},
  at?: At,
): ExerciseId {
  const m = menuSlot(day, slot, block, at);
  const chosen = choices[slotKey(day, slot, block)];
  if (!chosen) return m.pick;
  // Story 20: a sticky swap stays while it still fits the slot (it is one of the slot's options).
  if (optionsFor(day, slot, block, at).includes(chosen)) return chosen;
  const custom = customById(chosen);
  return custom && custom.row === rowKey(day, slot) && !moved(day, slot, block, at) ? chosen : m.pick;
}
