/**
 * Story 11 §5: building Philip's goal-plan request, sending it and taking the answer in, whichever
 * way it comes (cloud now, cloud later from the queue, this device's key, or a reply pasted from
 * Claude). Lazy: loaded with the goal sheet or when a waiting request needs a nudge.
 */
import { db } from '../../db/db';
import { loadBrief } from '../../db/coachBrief';
import { addPlanChange, updatePlanChange } from '../../db/goalRepo';
import { META } from '../../db/repo';
import type { CycleRecord, GoalChoice, GoalProposalRecord, PlanChange, YMD } from '../../db/types';
import { t, type StringKey } from '../../i18n';
import { toYmd } from '../../lib/date';
import { planForDate } from '../../lib/nutrition';
import { calculateTargets } from '../../lib/targets';
import { calcInputsForGoal } from '../../lib/training/cycleGoal';
import { accessoryRules, blockForCycle } from '../../lib/training/program';
import { nextCycleIndex } from '../../lib/training/progress';
import { trainingDaysOrDefault } from '../../lib/training/schedule';
import { exerciseFor, menuSlot, type ExerciseId } from '../../lib/training/exercises';
import { LIFTS } from '../../lib/training/program';
import { tmsForCycle } from '../../lib/training/progress';
import { lastSessionIdFor, lastSetsFor } from '../../lib/training/sessionLog';
import { profileYears, ratePctFor } from '../../lib/playbook/rules';
import { plausibleBand } from '../../lib/playbook/loads';
import { loadProfileFrom, traitsOf } from '../../lib/playbook/loadContext';
import { goalWindow, type GoalWindow } from '../../lib/goal/window';
import { leverRanges, parseProposal, proposalPrompt, type LeverRanges } from '../../lib/goal/proposal';
import type { UpdateFrame } from '../../lib/goal/update';
import { extractJson } from '../../services/foodAnalysis/parse';
import { askCloud, cloudJob, cloudToken, cloudUrl } from '../../services/coachCloud';
import type { StoredSubscription } from '../../features/notifications/restPush';

const exName = (id: string) => t(`exercise.${id}` as StringKey);

export interface Prepared {
  window: GoalWindow;
  ranges: LeverRanges;
  prompt: string;
}

/** Everything Philip needs, from the database (one read), for the goal the owner picked. */
export async function prepareRequest(
  cycle: CycleRecord,
  choice: GoalChoice,
  event: PlanChange['event'],
  reason: string,
  restart: boolean,
  today: YMD,
  /** Story 15: an Update goals request (the cycle keeps going). */
  opts: { update?: boolean } = {},
): Promise<Prepared> {
  const [profile, plans, weights, program, cycles, sessions, choices, tmRows] = await Promise.all([
    db.profile.get('me'),
    db.targetPlans.toArray(),
    db.weightEntries.toArray(),
    db.trainingProgram.get('me'),
    db.cycles.toArray(),
    db.workoutSessions.toArray(),
    db.slotChoices.toArray(),
    db.tmHistory.toArray(),
  ]);
  const start = toYmd(new Date(cycle.startedAt));
  const food = await db.foodEntries.where('date').between(start, today, true, true).toArray();
  const window = goalWindow({
    start,
    today,
    startKg: cycle.goal.startWeightKg,
    weights,
    food,
    targetOn: (d) => planForDate(plans, d),
    sessions,
    cycle: cycle.index,
    // Story 26: time away doesn't count toward measured maintenance.
    skip: (d) => !!cycle.breaks?.some((b) => d >= b.start && d <= b.end),
  });
  let calc = null;
  if (profile) {
    const inputs = calcInputsForGoal(profile, choice.phase, choice, today, program?.trainingDays ? trainingDaysOrDefault(program.trainingDays).length : undefined);
    if (inputs) {
      try {
        calc = calculateTargets(inputs);
      } catch {
        calc = null;
      }
    }
  }
  // Story 15: maintenance from his logs when they're reliable, else the calculator's TDEE.
  const maint = window.reliable && window.maintenanceKcal !== null ? { kcal: window.maintenanceKcal, source: 'measured' as const } : calc ? { kcal: calc.tdee, source: 'formula' as const } : null;
  const update: UpdateFrame | null =
    opts.update && maint ? { phase: choice.phase, nowKg: choice.startWeightKg, endKg: choice.endWeightKg, maintenanceKcal: Math.round(maint.kcal), maintenanceSource: maint.source, today, rate: ratePctFor(choice.phase, { trainingYears: profileYears(profile), bfPct: choice.startBfPct ?? profile?.bodyFatPct ?? null, sex: profile?.sex ?? null }) } : null;
  const block = restart ? blockForCycle(nextCycleIndex(cycles, sessions)) : cycle.block;
  const choiceMap = Object.fromEntries(choices.map((c) => [c.slotKey, c.exerciseId])) as Record<string, ExerciseId>;
  // 0.12.3: lift weights Philip may move, while the cycle continues (a restart applies its own TM progression).
  const tmNow = tmsForCycle(tmRows, cycle.index);
  const tms = restart ? [] : LIFTS.flatMap((l) => (tmNow[l] !== null ? [{ lift: l, kg: tmNow[l] as number }] : []));
  const loads: { exerciseId: string; kg: number }[] = [];
  if (!restart) {
    for (const day of [1, 2, 3, 4] as const)
      for (const slot of ['A1', 'A2', 'B'] as const) {
        const id = exerciseFor(day, slot, block, choiceMap);
        if (loads.some((x) => x.exerciseId === id) || !lastSessionIdFor(sessions, id)) continue;
        const done = (lastSetsFor(sessions, id) ?? []).filter((a) => a.done && a.kg !== null && a.kg > 0);
        const kgs = done.map((a) => a.kg as number);
        // Story 15: the last session's sets and top reps, so Philip can change them (Update goals).
        const reps = done.map((a) => a.reps).filter((x): x is number => typeof x === 'number');
        // Story 16 (PB-8.4): the plausible range at his reps, so Philip's numbers are checked before they show.
        const atReps = reps.length ? Math.max(...reps) : menuSlot(day, slot, block).repMin;
        const band = plausibleBand(id, atReps, accessoryRules(block, 1).rir, loadProfileFrom(tmNow, choice.startWeightKg), done, traitsOf(id));
        if (kgs.length)
          loads.push({
            exerciseId: id,
            kg: Math.max(...kgs),
            ...(opts.update ? { sets: done.length, reps: reps.length ? Math.max(...reps) : null } : {}),
            ...(band ? { band: { min: band.min, max: band.max, target: band.target } } : {}),
          });
      }
  }
  const ranges = leverRanges({
    choice,
    calc,
    window,
    sex: profile?.sex ?? null,
    heightCm: profile?.heightCm ?? null,
    block,
    trainingDays: trainingDaysOrDefault(program?.trainingDays),
    choices: Object.fromEntries(choices.map((c) => [c.slotKey, c.exerciseId])),
    goalDays: Math.round((choice.weeks ?? 4) * 7),
    ...(program?.availability ? { cardioCap: program.availability.cardioMin, strengthMin: program.availability.strengthMin } : {}),
    tms,
    loads,
    unit: program?.weightUnit ?? 'kg',
    ...(update ? { update } : {}),
  });
  const brief = await loadBrief(today);
  const prompt = proposalPrompt({ event, reason, restart, choice, ranges, window, brief, name: exName });
  return { window, ranges, prompt };
}

export async function createRequest(cycle: CycleRecord, choice: GoalChoice, event: PlanChange['event'], reason: PlanChange['reason'], restart: boolean, p: Prepared): Promise<number> {
  return addPlanChange({ at: Date.now(), cycle: cycle.index, event, reason, restart, choice, status: 'waiting', prompt: p.prompt, jobId: null, ranges: p.ranges, proposal: null, accepted: null, undo: null, appliedAt: null });
}

const online = () => typeof navigator === 'undefined' || navigator.onLine !== false;

async function subscription(): Promise<StoredSubscription | null> {
  const v = (await db.meta.get(META.restAlertSub))?.value;
  return v && typeof v === 'object' ? (v as StoredSubscription) : null;
}

export type SendOutcome = 'ready' | 'queued' | 'offline' | 'failed' | 'noAi';

function accept(pc: PlanChange, text: string | unknown, source: GoalProposalRecord['source']): GoalProposalRecord {
  if (!pc.ranges) throw new Error('no ranges');
  const raw = typeof text === 'string' ? extractJson(text) : text;
  return parseProposal(raw, pc.ranges, source, Date.now());
}

/**
 * Sends (or re-sends) a waiting request: cloud first, queued if every free model is busy; else this
 * device's key. Offline: stays waiting and goes out when the app is back online.
 */
export function sendRequest(id: number): Promise<SendOutcome> {
  // One send at a time per request: the sheet and the watcher can both ask for the same one (Story 12).
  const running = inFlight.get(id);
  if (running) return running;
  const p = sendNow(id).finally(() => inFlight.delete(id));
  inFlight.set(id, p);
  return p;
}

const inFlight = new Map<number, Promise<SendOutcome>>();

async function sendNow(id: number): Promise<SendOutcome> {
  const pc = await db.planChanges.get(id);
  if (!pc || (pc.status !== 'waiting' && pc.status !== 'ready')) return 'failed';
  if (!online()) return 'offline';
  const profile = await db.profile.get('me');
  const paired = !!cloudUrl() && !!(await cloudToken());
  try {
    if (paired) {
      try {
        const r = await askCloud(pc.prompt, { queue: true, subscription: await subscription() });
        if (r.status === 'queued') {
          await updatePlanChange(id, { jobId: r.jobId, failed: false, status: 'waiting' });
          return 'queued';
        }
        await updatePlanChange(id, { proposal: accept(pc, r.text, { kind: 'gemini-cloud', model: r.model || null }), status: 'ready', failed: false });
        return 'ready';
      } catch (e) {
        if (!profile?.geminiKey) throw e;
      }
    }
    if (!profile?.geminiKey) {
      // OBS-0327E3: nothing can answer, so nothing is waiting. Marked failed: the watcher stops polling it
      // and the sheet doesn't treat it as in flight (which locked the goal choices and said "offline").
      await updatePlanChange(id, { failed: true });
      return 'noAi';
    }
    const { coachCheckinWithGemini, DEFAULT_GEMINI_MODEL, normalizeModel } = await import('../../services/foodAnalysis/gemini');
    const model = normalizeModel(profile.geminiModel ?? DEFAULT_GEMINI_MODEL);
    const raw = await coachCheckinWithGemini({ apiKey: profile.geminiKey, model, text: pc.prompt });
    await updatePlanChange(id, { proposal: accept(pc, raw, { kind: 'gemini-device', model }), status: 'ready', failed: false });
    return 'ready';
  } catch {
    if (!online()) return 'offline';
    await updatePlanChange(id, { failed: true });
    return 'failed';
  }
}

/** A queued cloud request: picks up the answer if it's in. */
export async function resumeWaiting(id: number): Promise<SendOutcome | 'waiting'> {
  const pc = await db.planChanges.get(id);
  if (!pc || pc.status !== 'waiting') return 'failed';
  if (!pc.jobId) return pc.failed ? 'failed' : sendRequest(id);
  if (!online()) return 'offline';
  try {
    const r = await cloudJob(pc.jobId);
    if (r.status === 'waiting') return 'waiting';
    if (r.status === 'ok') {
      await updatePlanChange(id, { proposal: accept(pc, r.text, { kind: 'gemini-cloud', model: r.model || null }), status: 'ready', jobId: null, failed: false });
      return 'ready';
    }
    await updatePlanChange(id, { jobId: null, failed: true });
    return 'failed';
  } catch {
    return 'waiting';
  }
}

/** "Ask Philip in Claude": the reply pasted back. Same validation as Gemini. */
export async function pasteReply(id: number, text: string): Promise<boolean> {
  const pc = await db.planChanges.get(id);
  if (!pc) return false;
  try {
    await updatePlanChange(id, { proposal: accept(pc, text, { kind: 'claude-paste', model: null }), status: 'ready', jobId: null, failed: false });
    return true;
  } catch {
    return false;
  }
}

