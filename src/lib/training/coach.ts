/**
 * Philip's observation report and the chat under it (Story 7, OBS-3DB146). Pure: prompts in,
 * validated proposals out. The Gemini call itself lives in services/foodAnalysis/gemini.ts.
 *
 * After a workout Philip writes a short report of what he saw and proposes plan changes: a lift's
 * training max, rest, an accessory's next weight / reps / sets, an exercise swap, or the training
 * days. Every proposal is checked here against the same kind of bounds the rule engine keeps; anything
 * out of bounds or not in Philip's approved menu is dropped. Nothing changes until the owner taps Apply.
 */
import { extraSlotsFor, focusSlotFor } from './focusSlots';
import type { CoachChange, CoachMessage, CoachThread, IsoWeekday, WorkoutSession } from '../../db/types';
import { exerciseFor, LOAD_RULE, loadKind, menuSlot, type ExerciseId, type Slot } from './exercises';
import { restByKind, restCut, sessionRest } from './restActual';
import { blockForCycle, DAY_LIFT, LIFTS, missedLoad, roundTo, type Day, type LiftId, type Phase } from './program';
import type { LoadVerdict } from '../playbook/loads';
import { PLAYBOOK_PROMPT, splitOutside } from '../playbook/prompt';
import { incrementKg as stepOf, roundToStep, type PlateUnit } from './plates';
import { MAX_REST_BONUS_SEC } from './checkin';
import { normalizeOrder } from './order';
import { SESSION_BUDGET_MIN } from './session';
import { parseRemember, REMEMBER_RULE } from '../coach/memory';

/** Bounds for proposals (Philip's coaching defaults; a hypothesis, not evidence). */
export const COACH_BOUNDS = {
  /** A TM moves at most 10% either way in one review. */
  tmPct: 0.1,
  sets: [2, 5],
  restSec: [15, 60],
  /** Characters kept from a reply or a "why" line. */
  messageMax: 800,
  whyMax: 160,
  /** Chat turns sent back to Gemini as history. */
  historyTurns: 12,
} as const;

export interface CoachContext {
  session: WorkoutSession;
  phase: Phase;
  /** Current TMs (kg) for this cycle. */
  tms: Readonly<Record<LiftId, number | null>>;
  trainingDays: readonly IsoWeekday[];
  /** Story 12: the owner's lifting minutes per session (default 60). */
  budgetMin?: number;
  /** Owner's sticky swaps by slot key. */
  choices: Readonly<Record<string, string>>;
  unit: PlateUnit;
  /** Names for exercise ids (from en.ts). */
  name: (id: string) => string;
  /** OBS-369BCA: the owner's remembered exercise order per program day ("1"–"4"). */
  dayOrder?: Readonly<Partial<Record<string, readonly string[]>>>;
  /** Story 16 (PB-8.4): the plausibility check for a proposed accessory load. */
  loadCheck?: (exerciseId: string, kg: number, reps: number, rir: number) => LoadVerdict;
  /** Story 16: replaces implausible loads named in Philip's words (`fixTextLoads`). */
  fixText?: (text: string) => string;
}

/** The current order of a day's slots (main first). */
export function currentOrder(c: Pick<CoachContext, 'dayOrder'>, day: Day): string[] {
  return normalizeOrder(c.dayOrder?.[String(day)] ?? null);
}

const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu;
export const cleanText = (s: string, max: number): string => s.replace(EMOJI, '').trim().slice(0, max);

const kgText = (kg: number | null) => (kg === null ? 'no weight' : `${Math.round(kg * 10) / 10} kg`);

/** The facts Philip gets: today's log, the plan around it, and what he may change. */
export function contextText(c: CoachContext): string {
  const s = c.session;
  const block = blockForCycle(s.cycle);
  const lines: string[] = [];
  lines.push(`Phase: ${c.phase}. Cycle ${s.cycle}, block ${block}, week ${s.week} (week 4 is a deload), day ${s.day} (${DAY_LIFT[s.day]} day).`);
  lines.push(`Training maxes (kg): ${LIFTS.map((l) => `${l} ${c.tms[l] ?? 'unknown'}`).join(', ')}.`);
  lines.push(`Training weekdays (1 = Mon … 7 = Sun): ${c.trainingDays.join(', ')}.`);
  // Story 20 (PB-4.9): slots the owner's Focus re-picked or re-sized today.
  const focused = s.exercises
    .filter((e) => e.slot !== 'main')
    .map((e) => ({ e, f: focusSlotFor(s.day, e.slot, block, { cycle: s.cycle, week: s.week }) }))
    .filter((x) => x.f);
  if (focused.length) lines.push(`Focus (PB-4.9) changed today's slots: ${focused.map(({ e, f }) => `${e.slot} ${f!.kind === 'moved' ? `now trains ${f!.muscle} (was ${f!.was})` : `${f!.muscle} at ${f!.sets} sets (was ${f!.setsWas})`}`).join('; ')}. Judge these by their new job.`);
  lines.push('Today, in the order done (ordered vs actual; dumbbell weights are per hand):');
  for (const e of s.exercises) {
    const work = e.prescription.filter((p) => p.kind !== 'warmup');
    const ordered = work.map((p) => `${kgText(p.kg)} x ${p.targetReps ?? p.repMax}${p.kind === 'amrap' ? '+' : ''}`).join(', ');
    const did = e.actual
      .filter((a) => work.some((p) => p.order === a.order))
      .map((a) => (a.done ? `${kgText(a.kg)} x ${a.reps ?? '?'}` : 'not done') + (a.flag ? ` [${a.flag}]` : '') + (a.note ? ` "${a.note.slice(0, 120)}"` : '') + (a.pain ? ' [PAIN]' : ''))
      .join(', ');
    const range = work[0] ? ` (range ${work[0].repMin}-${work[0].repMax})` : '';
    const swapped = e.swappedFrom ? ` Swapped in today for ${c.name(e.swappedFrom)} [id ${e.swappedFrom}] (${loadKind(e.swappedFrom)}); not comparable.` : '';
    lines.push(`- ${e.slot} ${c.name(e.exerciseId)} [id ${e.exerciseId}] (${loadKind(e.exerciseId)})${range}${e.skipped ? ' SKIPPED' : ''}.${swapped} Ordered: ${ordered}. Did: ${did || 'nothing'}.${e.note ? ` Note: "${e.note.slice(0, 200)}"` : ''}`);
  }
  // Story 37 (PB-5.9): how long today actually took, from the tick times. Philip judges the session's
  // length by it; he never tells the lifter to rest less, because the ordered rest is the research number
  // and it is the menu that should fit the man (owner decision, 2026-12-25).
  const rest = sessionRest(s);
  if (rest.spanSec !== null) {
    const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    const within = restByKind([s]).find((r) => r.kind === 'withinExercise');
    const parts = [`Session ran ${Math.round(rest.spanSec / 60)} min from the first set ticked to the last`];
    if (rest.restShare !== null) parts.push(`${Math.round(rest.restShare * 100)}% of it resting`);
    if (within?.medianSec != null) {
      parts.push(`rest between sets ${mmss(within.medianSec)} against ${within.orderedMedianSec == null ? 'no order' : mmss(within.orderedMedianSec)} ordered`);
    }
    // Story 37: rest he ended himself. Recorded from 0.37.5; before that the stamps only infer it, and the
    // inference reads low, so the report says which number it is rather than presenting a guess as a count.
    const cut = restCut([s]);
    if (cut.recorded > 0 && cut.skips > 0) {
      parts.push(`he started early on ${cut.skips} ${cut.skips === 1 ? 'set' : 'sets'}, ${mmss(cut.cutSec)} of ordered rest unused`);
    } else if (cut.recorded === 0 && cut.derivedSkips > 0) {
      parts.push(`about ${cut.derivedSkips} ${cut.derivedSkips === 1 ? 'set' : 'sets'} appear to have started before the rest was up (inferred from tick times, so a floor)`);
    }
    lines.push(
      `${parts.join('; ')}. Read from when he ticked each set, so a set logged late looks like a long rest; treat it as a guide, not a stopwatch.${c.budgetMin ? ` His budget is ${c.budgetMin} min.` : ''}`,
    );
  }
  if (s.note && s.note.trim()) lines.push(`His note for the whole session: "${s.note.trim().slice(0, 300)}"`);
  if (s.cardio) {
    const cd = s.cardio;
    lines.push(`Cardio: incline walk, planned ${cd.planMin} min; ${cd.skipped ? 'skipped' : cd.done ? `did ${cd.minutes ?? '?'} min${cd.inclinePct !== null ? ` at ${cd.inclinePct}% incline` : ''}${cd.speed !== null ? `, speed setting ${cd.speed} (${cd.speedUnit})${cd.speedMph !== undefined ? ` ≈ ${cd.speedMph} mph` : ''}` : ''}` : 'not logged'}.`);
  }
  if (s.startedAt && s.finishedAt) lines.push(`Time taken: ${Math.round((s.finishedAt - s.startedAt) / 60000)} min (budget ${c.budgetMin ?? SESSION_BUDGET_MIN} min for lifting).`);
  lines.push('The whole plan: approved swaps per accessory slot for the rest of this block (slot: current | options), and each day\'s exercise order (main lift always first):');
  for (const day of [1, 2, 3, 4] as Day[]) {
    lines.push(`  day ${day} (${DAY_LIFT[day]} day) order: ${currentOrder(c, day).join(' > ')}`);
    for (const slot of ['A1', 'A2', 'B', ...extraSlotsFor(day, block)] as Slot[]) {
      const m = menuSlot(day, slot, block);
      const current = exerciseFor(day, slot, block, c.choices as Record<string, ExerciseId>);
      lines.push(`  day ${day} ${slot}: ${current} | ${[m.pick, ...m.swaps].join(', ')}`);
    }
  }
  return lines.join('\n');
}

const RULES = [
  'You are Philip, the lifter\'s personal strength coach: dominant and in charge, but charming and persuasive. Sharp, witty, short sentences. You never scold or shame; when effort dips you make the next set sound irresistible and make the lifter want to earn it. Evidence-based. Never comment on body, weight or appearance. No sexual content. No emoji.',
  'Never diagnose. If anything suggests pain, injury, dizziness or chest symptoms, tell them to stop that exercise and see a professional, and propose no load increase for it.',
  'Only propose changes the data supports, the fewest that matter (0 to 4). Prefer keeping the plan when it is working.',
  LOAD_RULE,
  'Realistic fixes for misses: if a set fell 2 or more reps below the bottom of its range, or the lifter could not finish the sets, lower that exercise\'s next weight and set reps to the bottom of the range; the app re-derives the exact weight from what he lifted (reps-in-reserve math, PB-8.4). Lowering only the rep target keeps the same weight and repeats the failure; never propose that for a big miss.',
  'Every weight you propose is checked by the app for plausibility (PB-8.4): a number that does not fit his strength is replaced. Never use a flat percent; think in reps in reserve.',
  'Allowed changes (JSON objects in "changes"):',
  '{"kind":"tm","lift":"squat|bench|rdl|ohp","toKg":number,"why":string} training max for the rest of this cycle, within 10% of the current one;',
  '{"kind":"rest","extraSec":15|30|45|60,"why":string} extra rest on every work set for the rest of the cycle;',
  '{"kind":"next","exerciseId":string,"kg":number|null,"reps":number|null,"sets":number|null,"why":string} the next time that accessory from today comes up: weight per hand for dumbbells (the app checks it against his strength), target reps (inside its range), sets 2-5; null keeps Philip\'s rule;',
  '{"kind":"swap","day":1-4,"slot":"A1|A2|B","exerciseId":string,"why":string} only one of the approved options listed for that slot;',
  '{"kind":"days","days":[the same number of distinct weekdays as now, 1-7],"why":string} training weekdays;',
  '{"kind":"order","day":1-4,"order":["A1"|"A2"|"B" in the new order],"why":string} the accessory order for that day from now on (the main lift always stays first).',
  'When the lifter names a weak point or a priority (for example "my upper chest is much weaker"), treat it as a request to restructure the plan, not to tweak rest: put the exercise that trains it first after the main lift (order), pick the approved option that trains it best (swap), and give it more work (next with sets up to 5), on every day where it fits. Use up to 4 changes and say in the message how the plan now prioritises it. If the menu cannot do what they ask, say so plainly.',
  'Use the brief (history, notes, earlier chats) to compare today with past sessions and to keep promises you made; never invent numbers it does not have.',
  'Story 16: every note he typed today (per set, per exercise, for the session) gets an answer in your message: say what you will do about it. Pain: tell him to stop that exercise and see a professional if it is sharp, radiating or in a joint (PB-7.4), and propose a lighter weight or an approved swap. A load that felt too heavy or too light: propose the next weight (the app checks it, PB-8.4). A machine that was taken or missing: propose an approved swap. Anything else: acknowledge it and ask at most one question.',
  REMEMBER_RULE,
  PLAYBOOK_PROMPT,
  'Reply ONLY with JSON: {"message": string (plain words, max 600 chars), "outside": boolean, "changes": [ ... ], "remember": [string]}.',
].join('\n');


/** First report after a workout. */
export function reportPrompt(c: CoachContext, brief = ''): string {
  return [
    RULES,
    'Write the observation report for the workout below: what went well, what did not compared with earlier sessions, what you will change and why. 3 to 6 short sentences.',
    'If the session ran well past his budget, say so and say what you would cut or pair next time. Never tell him to rest less: the rest he is ordered is the research number, and the menu is what should fit his time. If he started sets before the rest was up, say that the ordered rest is what lets the next set be heavy, and that cutting it costs reps; if his clock is the reason, cut the menu instead.',
    '',
    brief,
    brief ? '' : null,
    "Today's workout:",
    contextText(c),
  ]
    .filter((l) => l !== null)
    .join('\n');
}

/** A chat turn under the report: the owner's comment, with the report and recent turns as history. */
export function chatPrompt(c: CoachContext, thread: CoachThread, comment: string, brief = ''): string {
  const history = thread.messages
    .slice(-COACH_BOUNDS.historyTurns)
    .map((m: CoachMessage) => `${m.from === 'me' ? 'Lifter' : 'Philip'}: ${m.text}`)
    .join('\n');
  const open = thread.proposals.filter((p) => p.status === 'open').map((p) => JSON.stringify(p.change));
  return [
    RULES,
    'You already wrote the report below. The lifter is replying to it. Answer them directly. Propose new or revised changes only if their comment calls for it.',
    '',
    ...(brief ? [brief, ''] : []),
    "Today's workout:",
    contextText(c),
    '',
    `Your report: ${thread.report}`,
    open.length ? `Your open proposals: ${open.join('; ')}` : 'No open proposals.',
    history ? `Conversation so far:\n${history}` : '',
    `Lifter: ${comment.slice(0, 1000)}`,
  ].join('\n');
}

export interface CoachTurn {
  message: string;
  /** Story 29 (PB-0.3): advice from outside the playbook (shown as a tag under the bubble). */
  outside: boolean;
  changes: { change: CoachChange; why: string }[];
  /** Story 9: short facts Philip wants kept (saved as notes by the caller). */
  remember: string[];
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const finite = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Validates one proposed change against today's session and the bounds; null when it's not allowed. */
export function validateChange(raw: unknown, c: CoachContext): CoachChange | null {
  if (!isObj(raw)) return null;
  const s = c.session;
  const block = blockForCycle(s.cycle);
  switch (raw.kind) {
    case 'tm': {
      const lift = raw.lift as LiftId;
      const to = finite(raw.toKg);
      const from = LIFTS.includes(lift) ? c.tms[lift] : null;
      if (from === null || from === undefined || to === null) return null;
      const lo = from * (1 - COACH_BOUNDS.tmPct);
      const hi = from * (1 + COACH_BOUNDS.tmPct);
      const toKg = roundTo(Math.min(hi, Math.max(lo, to)), 0.5);
      return toKg === from ? null : { kind: 'tm', lift, toKg };
    }
    case 'rest': {
      const sec = finite(raw.extraSec);
      if (sec === null) return null;
      const [min, max] = COACH_BOUNDS.restSec;
      const extra = Math.round(Math.min(max, Math.max(min, sec)) / 15) * 15;
      return { kind: 'rest', extraSec: Math.min(extra, MAX_REST_BONUS_SEC) };
    }
    case 'next': {
      const ex = s.exercises.find((e) => e.slot !== 'main' && e.exerciseId === raw.exerciseId);
      if (!ex) return null;
      const first = ex.prescription.find((p) => p.kind === 'accessory');
      if (!first) return null;
      let kg: number | null = null;
      let r = finite(raw.reps);
      const k = finite(raw.kg);
      if (k !== null && k > 0 && first.kg !== null && first.kg > 0) {
        // Story 16 (PB-8.4): the proposal passes the plausibility check; an implausible one is re-derived.
        const reps = Math.min(first.repMax, Math.max(first.repMin, Math.round(r ?? first.targetReps ?? first.repMin)));
        const v = c.loadCheck?.(ex.exerciseId, k, reps, first.rir);
        kg = Math.max(0, roundToStep(v && v.kg !== null ? v.kg : k, c.unit));
        if (kg === first.kg) kg = null;
      }
      // OBS-2C086C: after a big miss, a proposal that only trims reps at the same weight repeats the
      // failure. The load re-derived from what he lifted (PB-8.4 reps-in-reserve math) replaces it.
      const missed = first.timed || first.assist ? null : missedLoad(ex.actual, ex.prescription.filter((p) => p.kind === 'accessory').length, first.repMin, first.rir);
      if (missed !== null && first.kg !== null && first.kg > 0 && (kg === null || kg >= first.kg)) {
        const lower = roundToStep(missed, c.unit);
        kg = lower < first.kg ? lower : Math.max(0, roundToStep(first.kg - stepOf(c.unit), c.unit));
        r = first.repMin;
      }
      const reps = r === null ? null : Math.round(Math.min(first.repMax, Math.max(first.repMin, r)));
      const st = finite(raw.sets);
      const [smin, smax] = COACH_BOUNDS.sets;
      const sets = st === null ? null : Math.round(Math.min(smax, Math.max(smin, st)));
      if (kg === null && reps === null && sets === null) return null;
      return { kind: 'next', exerciseId: ex.exerciseId, kg, reps, sets };
    }
    case 'swap': {
      const day = finite(raw.day);
      const slot = raw.slot;
      if (day === null || ![1, 2, 3, 4].includes(day) || (slot !== 'A1' && slot !== 'A2' && slot !== 'B')) return null;
      const m = menuSlot(day as Day, slot, block);
      const id = raw.exerciseId;
      if (typeof id !== 'string' || ![m.pick, ...m.swaps].includes(id as ExerciseId)) return null;
      if (exerciseFor(day as Day, slot, block, c.choices as Record<string, ExerciseId>) === id) return null;
      return { kind: 'swap', day: day as Day, slot, exerciseId: id };
    }
    case 'order': {
      const day = finite(raw.day);
      if (day === null || ![1, 2, 3, 4].includes(day) || !Array.isArray(raw.order)) return null;
      const asked = raw.order.filter((x): x is string => typeof x === 'string');
      // Must name every accessory slot exactly once; partial or invented orders are dropped, not guessed.
      if (asked.length !== 3 || new Set(asked).size !== 3 || !asked.every((x) => x === 'A1' || x === 'A2' || x === 'B')) return null;
      const next = normalizeOrder(asked);
      if (next.join() === currentOrder(c, day as Day).join()) return null;
      return { kind: 'order', day: day as Day, order: next.slice(1) as ('A1' | 'A2' | 'B')[] };
    }
    case 'days': {
      if (!Array.isArray(raw.days)) return null;
      const days = [...new Set(raw.days.filter((d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= 7))].sort((a, b) => a - b);
      if (days.length !== c.trainingDays.length) return null;
      if (days.join() === [...c.trainingDays].sort((a, b) => a - b).join()) return null;
      return { kind: 'days', days: days as IsoWeekday[] };
    }
    default:
      return null;
  }
}

/** Parses Gemini's reply; null when there's no usable message. Invalid changes are dropped, not fixed up. */
export function parseCoachTurn(raw: unknown, c: CoachContext): CoachTurn | null {
  if (!isObj(raw)) return null;
  const text = typeof raw.message === 'string' ? cleanText(raw.message, COACH_BOUNDS.messageMax) : '';
  if (!text) return null;
  // Story 16: loads named in his words pass the PB-8.4 check too; outside-playbook advice is labelled.
  const { text: message, outside } = splitOutside(c.fixText ? c.fixText(text) : text, raw);
  if (!message) return null;
  const list = Array.isArray(raw.changes) ? raw.changes.slice(0, 6) : [];
  const changes: CoachTurn['changes'] = [];
  for (const x of list) {
    const change = validateChange(x, c);
    if (!change) continue;
    // One proposal per target: the later one wins.
    const key = targetKey(change);
    const i = changes.findIndex((y) => targetKey(y.change) === key);
    const why = isObj(x) && typeof x.why === 'string' ? cleanText(x.why, COACH_BOUNDS.whyMax) : '';
    if (i >= 0) changes.splice(i, 1);
    changes.push({ change, why });
  }
  return { message, outside, changes, remember: parseRemember(raw) };
}

/** What a change targets, so a newer proposal replaces an older open one for the same thing. */
export function targetKey(c: CoachChange): string {
  switch (c.kind) {
    case 'tm':
      return `tm:${c.lift}`;
    case 'rest':
      return 'rest';
    case 'next':
      return `next:${c.exerciseId}`;
    case 'swap':
      return `swap:${c.day}:${c.slot}`;
    case 'days':
      return 'days';
    case 'order':
      return `order:${c.day}`;
  }
}

/** Adds a Philip turn to the thread: his message, and new proposals superseding open ones for the same target. */
export function addPhilipTurn(thread: CoachThread, turn: CoachTurn, now: number, newId: () => string): CoachThread {
  const keys = new Set(turn.changes.map((c) => targetKey(c.change)));
  const proposals = thread.proposals.map((p) => (p.status === 'open' && keys.has(targetKey(p.change)) ? { ...p, status: 'declined' as const } : p));
  for (const c of turn.changes) proposals.push({ id: newId(), change: c.change, why: c.why, status: 'open' });
  return { ...thread, proposals, messages: [...thread.messages, { from: 'philip', text: turn.message, at: now, ...(turn.outside ? { outside: true } : {}) }], updatedAt: now };
}

/** A new thread from the first report. */
export function newThread(turn: CoachTurn, now: number, newId: () => string): CoachThread {
  return {
    report: turn.message,
    ...(turn.outside ? { reportOutside: true } : {}),
    proposals: turn.changes.map((c) => ({ id: newId(), change: c.change, why: c.why, status: 'open' as const })),
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
}
