/**
 * Story 26 (D-049): the weekly PB-2.4 calibration, wired to the database. Lazy (CalibrationWatcher and
 * the calibrate sheet import it; the first screen only reads the stored offer).
 *
 * - `refreshCalibration` runs the pure check (`lib/goal/calibrate.ts`) and stores the current offer in
 *   meta (`META.calibrationOffer`), or removes it. Home reads that one key.
 * - `answerCalibration`: Yes appends the new plan (append-only; carb days re-split on the new numbers
 *   when the old plan had them); Not now waits PB_CALIBRATE.snoozeDays. Either way the week is answered.
 * Device-only state, not in backups: losing it at worst repeats one offer.
 */
import type { TargetPlan, YMD } from './types';
import { db, type PhilipDB } from './db';
import { addTargetPlan, META } from './repo';
import { addDays } from '../lib/date';
import { calibratedPlan, calibrationCheck, shiftOverrides, type CalibOffer, type CalibState } from '../lib/goal/calibrate';
import { overridesFor } from '../lib/goal/carbDays';
import { planForDate } from '../lib/nutrition';
import { PB_CALIBRATE } from '../lib/playbook/rules';
import { referenceWeightKg } from '../lib/targets';
import { inBreak } from '../lib/training/breaks';
import { trainingDaysOrDefault } from '../lib/training/schedule';
import { weightPlanLine } from '../lib/weight';

const refKg = (w: number | null, h: number | null) => (w && h ? referenceWeightKg(w, h) : w);

async function state(database: PhilipDB): Promise<CalibState> {
  const v = (await database.meta.get(META.calibrationState))?.value;
  return v && typeof v === 'object' ? (v as CalibState) : {};
}

/** Runs this week's check and stores the offer (or clears it). Returns the offer. */
export async function refreshCalibration(today: YMD, database: PhilipDB = db): Promise<CalibOffer | null> {
  const from = addDays(today, -(PB_CALIBRATE.windowDays + 14));
  const [profile, plans, weights, food, program, cycles, st] = await Promise.all([
    database.profile.get('me'),
    database.targetPlans.toArray(),
    database.weightEntries.toArray(),
    database.foodEntries.where('date').between(from, today, true, true).toArray(),
    database.trainingProgram.get('me'),
    database.cycles.toArray(),
    state(database),
  ]);
  const cycle = program && program.currentCycle > 0 ? (cycles.find((c) => c.index === program.currentCycle) ?? null) : null;
  const check = calibrationCheck({
    today,
    weights,
    food,
    plans,
    cycle,
    profile: {
      weeklyRateKg: profile?.weeklyRateKg ?? null,
      targetWeightKg: profile?.targetWeightKg ?? null,
      goal: profile?.goal ?? null,
      sex: profile?.sex ?? null,
      weightKg: profile?.weightKg ?? null,
    },
    refKg: refKg(profile?.weightKg ?? null, profile?.heightCm ?? null),
    away: (d) => cycles.some((c) => inBreak(d, c.breaks)),
    state: st,
  });
  const offer = check.kind === 'offer' ? check : null;
  const prev = (await database.meta.get(META.calibrationOffer))?.value ?? null;
  if (JSON.stringify(prev) !== JSON.stringify(offer)) {
    if (offer) await database.meta.put({ key: META.calibrationOffer, value: offer });
    else await database.meta.delete(META.calibrationOffer);
  }
  return offer;
}

/** Yes: append the calibrated plan. Not now: snooze. Both answer the week and clear the offer. */
export async function answerCalibration(offer: CalibOffer, yes: boolean, today: YMD, database: PhilipDB = db): Promise<number | null> {
  let added: number | null = null;
  await database.transaction('rw', [database.meta, database.targetPlans, database.profile, database.trainingProgram], async () => {
    if (yes) {
      const [plans, profile, program] = await Promise.all([database.targetPlans.toArray(), database.profile.get('me'), database.trainingProgram.get('me')]);
      const old = planForDate(plans, today);
      // The offer is for the plan it was computed on; anything newer means the offer is stale.
      if (old && (offer.planId === null || old.id === offer.planId)) {
        const sex = profile?.sex ?? null;
        const ref = refKg(profile?.weightKg ?? null, profile?.heightCm ?? null);
        let overrides: TargetPlan['weekdayOverrides'] = null;
        if (old.inputsSnapshot?.carbDays === true && program?.carbDays !== false) overrides = overridesFor(offer.to, trainingDaysOrDefault(program?.trainingDays), sex, true, ref);
        else if (old.weekdayOverrides) overrides = shiftOverrides(old.weekdayOverrides, offer.deltaKcal, sex, ref);
        const line = profile ? weightPlanLine(plans, profile, today) : null;
        added = await addTargetPlan(calibratedPlan(offer, old, today, overrides, line ? { lineStartKg: line.startKg, lineStartDate: line.startDate } : null), database);
      }
    }
    const st = await state(database);
    const next: CalibState = { answered: { ...(st.answered ?? {}), [offer.week]: yes ? 'yes' : 'no' }, lastNo: yes ? (st.lastNo ?? null) : today };
    // Keep the record small: the last 12 answered weeks.
    const keys = Object.keys(next.answered ?? {}).sort().slice(-12);
    next.answered = Object.fromEntries(keys.map((k) => [k, next.answered![k]!]));
    await database.meta.put({ key: META.calibrationState, value: next });
    await database.meta.delete(META.calibrationOffer);
  });
  return added;
}
