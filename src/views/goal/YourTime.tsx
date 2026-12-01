import { useMemo, useState } from 'react';
import { useToast } from '../../components/Toast';
import { applyAvailability, undoAvailability } from '../../db/availabilityRepo';
import type { SlotChoice, TrainingProgram, WorkoutSession } from '../../db/types';
import { saveFocus } from '../../db/focusRepo';
import { allGrow } from '../../lib/training/focusSlots';
import type { ExerciseId } from '../../lib/training/exercises';
import type { Phase } from '../../lib/training/program';
import { useCycles, useProfile, useSlotChoices, useTargetPlans, useWorkoutSessions } from '../../hooks/useData';
import { t, type StringKey } from '../../i18n';
import { tg } from '../../i18n/goal';
import { todayYmd } from '../../lib/date';
import { fmtNum } from '../../lib/format';
import { planForDate } from '../../lib/nutrition';
import { calculateTargets } from '../../lib/targets';
import { AVAILABILITY_RULES, planAvailability } from '../../lib/training/availability';
import { CARDIO_MINUTES } from '../../lib/training/cardio';
import { calcInputsForGoal } from '../../lib/training/cycleGoal';
import { trainingDaysOrDefault } from '../../lib/training/schedule';
import { SESSION_BUDGET_MIN } from '../../lib/training/session';

const wd = (d: number) => t(`training.wd.${d}` as StringKey);
const steps = (r: { min: number; max: number; step: number }) => Array.from({ length: (r.max - r.min) / r.step + 1 }, (_, i) => r.min + i * r.step);

/**
 * Story 12: "Your time" (Settings › Training). Days a week, lifting minutes and cardio minutes; the
 * list under them shows what Confirm would change, worked out by lib/training/availability.ts.
 */
export function YourTime({ program }: { program: TrainingProgram }) {
  const toast = useToast();
  const cycles = useCycles();
  const sessions = useWorkoutSessions();
  const choices = useSlotChoices();
  const today = todayYmd();
  const curDays = useMemo(() => trainingDaysOrDefault(program.trainingDays), [program.trainingDays]);
  const curStrength = program.availability?.strengthMin ?? SESSION_BUDGET_MIN;
  const cycle = cycles?.find((c) => c.index === program.currentCycle) ?? null;
  const profile = useProfile();
  const phase = cycle?.phase ?? profile?.goal ?? 'maintain';
  const curCardio = cycle?.cardioMin ?? CARDIO_MINUTES[phase];
  const [days, setDays] = useState(curDays.length);
  const [strength, setStrength] = useState(curStrength);
  const [cardio, setCardio] = useState(program.availability?.cardioMin ?? Math.max(curCardio, AVAILABILITY_RULES.cardioMin.min));
  const [carbOn, setCarbOn] = useState(program.carbDays !== false);
  const [busy, setBusy] = useState(false);
  const { result, plan } = useAvailabilityResult(program, { days, strength, cardio, carbOn });
  const workoutOpen = sessions?.some((s) => s.status === 'in_progress') ?? false;
  const firstSave = !program.availability;

  const confirm = async () => {
    if (!result) return;
    setBusy(true);
    try {
      const undo = await applyAvailability(result, today, phase);
      // Story 21: a Focus menu is planned against the days and minutes; re-plan it with the same levels.
      if (sessions && choices && (result.daysChanged || result.strengthChanged)) await replanFocus(program, sessions, choices, phase, result.days.length, result.strengthMin);
      toast(tg('time.saved'), { label: tg('goal.undo'), run: () => void undoAvailability(undo, todayYmd()).then(() => toast(tg('time.undone'))) });
    } catch {
      toast(tg('goal.workoutOpen'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack-sm" role="group" aria-labelledby="time-h">
      <h3 id="time-h">{tg('time.title')}</h3>
      <p className="small muted">{tg('time.hint')}</p>
      <div className="field">
        <span className="field-label" id="time-days">
          {tg('time.days')}
        </span>
        <div className="segmented" role="radiogroup" aria-labelledby="time-days">
          {[3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={days === n} onClick={() => setDays(n)}>
              {n}
            </button>
          ))}
        </div>
      </div>
      <div className="setup-inputs time-inputs">
        <label className="field">
          <span className="field-label">{tg('time.strength')}</span>
          <select className="input num" value={strength} onChange={(e) => setStrength(Number(e.target.value))}>
            {steps(AVAILABILITY_RULES.strengthMin).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">{tg('time.cardio')}</span>
          <select className="input num" value={cardio} onChange={(e) => setCardio(Number(e.target.value))}>
            {steps(AVAILABILITY_RULES.cardioMin).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="review-item">
        <input type="checkbox" checked={carbOn} onChange={(e) => setCarbOn(e.target.checked)} />
        <span className="stack-xs">
          <span>{tg('time.carbs')}</span>
          <span className="small muted">{tg('time.carbsHint')}</span>
        </span>
      </label>
      {result && (
        <div className="stack-xs" aria-live="polite" data-testid="time-changes">
          <span className="field-label">{tg('time.changes')}</span>
          {!result.changed && <p className="small">{tg('time.none')}</p>}
          {result.daysChanged && (
            <>
              <p className="small num">{tg('time.row.days', { from: curDays.map(wd).join(' '), to: result.days.map(wd).join(' ') })}</p>
              <p className="small num">{tg('time.row.cycle', { weeks: fmtNum(Math.round((16 / result.days.length) * 10) / 10, 1), n: result.days.length })}</p>
              {result.closeDays && <p className="small">{tg('time.row.close')}</p>}
            </>
          )}
          {result.strengthChanged && <p className="small num">{tg('time.row.strength', { from: curStrength, to: result.strengthMin })}</p>}
          {result.cardioChanged ? (
            <p className="small num">{tg('time.row.cardio', { from: curCardio, to: result.cardioPlanned })}</p>
          ) : (
            result.changed && cardio > curCardio && <p className="small num">{tg('time.row.cardioKeep', { n: curCardio })}</p>
          )}
          {result.writePlan &&
            (result.carb ? (
              <p className="small num">
                {tg('time.row.carbs', { train: result.carb.train.calories, trainC: result.carb.train.carbsG, rest: result.carb.rest.calories, restC: result.carb.rest.carbsG })}
              </p>
            ) : (
              !result.carbDaysOn && <p className="small">{tg('time.row.carbsOff')}</p>
            ))}
          {result.nutritionChanged && result.nutrition && plan ? (
            <p className="small num">{tg('time.row.food', { fromKcal: plan.calories, toKcal: result.nutrition.calories, fromP: plan.proteinG, toP: result.nutrition.proteinG })}</p>
          ) : (
            result.changed && !result.writePlan && <p className="small">{tg('time.row.foodKeep')}</p>
          )}
        </div>
      )}
      <button type="button" className="btn btn-secondary btn-block" disabled={busy || workoutOpen || !result || (!result.changed && !firstSave)} onClick={() => void confirm()}>
        {tg('time.confirm')}
      </button>
      {workoutOpen && <p className="small muted">{tg('goal.workoutOpen')}</p>}
    </div>
  );
}

/**
 * Story 12 + Story 21: what a "Your time" change would do (days, minutes, cardio, carb days), worked out
 * by lib/training/availability.ts. Shared with Focus, whose suggestions can change days and minutes.
 */
export function useAvailabilityResult(program: TrainingProgram, wish: { days: number; strength: number; cardio?: number; carbOn?: boolean }) {
  const profile = useProfile();
  const cycles = useCycles();
  const plans = useTargetPlans();
  const today = todayYmd();
  const cycle = cycles?.find((c) => c.index === program.currentCycle) ?? null;
  const phase = cycle?.phase ?? profile?.goal ?? 'maintain';
  const curDays = useMemo(() => trainingDaysOrDefault(program.trainingDays), [program.trainingDays]);
  const curStrength = program.availability?.strengthMin ?? SESSION_BUDGET_MIN;
  const curCardio = cycle?.cardioMin ?? CARDIO_MINUTES[phase];
  const cardio = wish.cardio ?? program.availability?.cardioMin ?? Math.max(curCardio, AVAILABILITY_RULES.cardioMin.min);
  const carbOn = wish.carbOn ?? program.carbDays !== false;
  const plan = plans ? planForDate(plans, today) : null;
  const result = useMemo(() => {
    if (!profile) return null;
    const weightKg = cycle?.goal.startWeightKg ?? profile.weightKg ?? null;
    return planAvailability(
      { daysPerWeek: wish.days, strengthMin: wish.strength, cardioMin: cardio, carbDays: carbOn },
      {
        days: curDays,
        strengthMin: curStrength,
        cardioPlanned: curCardio,
        phase,
        plan: plan ? { calories: plan.calories, proteinG: plan.proteinG, fatG: plan.fatG, carbsG: plan.carbsG } : null,
        weightKg,
        heightCm: profile.heightCm,
        carbDays: program.carbDays !== false,
        sex: profile.sex,
      },
      (n) => {
        if (!cycle) return null;
        const inputs = calcInputsForGoal(profile, phase, cycle.goal, today, n);
        if (!inputs) return null;
        try {
          return calculateTargets(inputs);
        } catch {
          return null;
        }
      },
    );
  }, [profile, cycle, wish.days, wish.strength, cardio, carbOn, curDays, curStrength, curCardio, phase, plan, today, program.carbDays]);
  return { result, plan, phase, today };
}

/** Story 21: re-plan a stored Focus (same levels) for new days a week and lifting minutes. Lazy planner. */
async function replanFocus(program: TrainingProgram, sessions: readonly WorkoutSession[], choices: readonly SlotChoice[], phase: Phase, days: number, minutes: number): Promise<void> {
  const f = program.focus;
  if (!f || allGrow(f.levels)) return;
  const { planFocus, focusStart, settingFor } = await import('../../lib/training/focus');
  const plan = planFocus(f.levels, { phase, choices: Object.fromEntries(choices.map((c) => [c.slotKey, c.exerciseId])) as Record<string, ExerciseId>, budgetMin: minutes, daysPerWeek: days });
  await saveFocus(settingFor(plan, focusStart(sessions, program.currentCycle), Date.now()));
}
