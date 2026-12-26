import { Suspense, useMemo, useState } from 'react';
import { DialogBar } from '../../components/DialogBar';
import { GymCharacter } from '../../components/GymCharacter';
import { addTargetPlan, addTm, logWeight, startCycle, updateProfile, updateWorkoutSession } from '../../db/repo';
import { NumberField } from '../../components/NumberField';
import { useTargetPlans } from '../../hooks/useData';
import { KG_PER_LB, validateNumber, type FieldError } from '../../lib/numbers';
import { WEIGHT_LOG_RANGE } from '../../lib/weight';
import { cycleRatedSets, ratedKey, type RatedSet } from '../../lib/training/ratedSets';
import { lazyRetry } from '../../lib/lazyRetry';
import type { CycleRecord, IsoWeekday, Profile, TmRecord, WeightEntry, WorkoutSession } from '../../db/types';
import { t, type StringKey } from '../../i18n';
import { tp } from '../../i18n/playbook';
import { tg, type GoalKey } from '../../i18n/goal';
import { tl } from '../../i18n/learn';
import { useUI } from '../../ui';
import { todayYmd } from '../../lib/date';
import { fmtDate, fmtKcal, fmtNum } from '../../lib/format';
import { parseDecimal } from '../../lib/numbers';
import { calculateTargets } from '../../lib/targets';
import { continuation } from '../../lib/goal/deadline';
import { overridesFor } from '../../lib/goal/carbDays';
import { DEFAULT_TRAINING_DAYS } from '../../lib/training/schedule';
import {
  calcInputsForGoal,
  checkUserGoal,
  philipGoal,
  coachPhase,
  lifterContext,
  phaseWhyVars,
  ratesFor,
  startingWeight,
  type CycleGoal,
  type GoalIssue,
} from '../../lib/training/cycleGoal';
import { blockForCycle, type CycleOutcome, type LiftId, type Phase } from '../../lib/training/program';
import { nextCycleIndex } from '../../lib/training/progress';
import { progressionFor } from '../../lib/training/nextCycle';
import { t25, type S25Key } from '../../i18n/s25';
import { fmtIn, fromDisplay } from './units';
import '../../i18n/lazyEn';

// Story 29 (D-052, item 1): rate the sets that hold a training max, right in the briefing.
const RirAsk = lazyRetry(() => import('./RirAsk'));

const PHASES: Phase[] = ['lose', 'maintain', 'gain'];
const PHASE_KEY: Record<Phase, StringKey> = { lose: 'home.phase.cut', maintain: 'home.phase.maintain', gain: 'home.phase.bulk' };
const BLOCK_FOCUS: Record<string, StringKey> = { A: 'plan.focus.A', B: 'plan.focus.B', C: 'plan.focus.C', D: 'plan.focus.D' };
const TM_LIFT: Record<LiftId, StringKey> = { squat: 'exercise.squat', bench: 'exercise.bench', rdl: 'exercise.rdl', ohp: 'exercise.ohp' };
const TM_LINE: Record<CycleOutcome | 'skip' | 'missTwice', S25Key> = { hit: 'tm.hit', miss: 'tm.miss', missTwice: 'tm.missTwice', pain: 'tm.pain', unrated: 'tm.unrated', none: 'tm.none', skip: 'tm.skip' };

/**
 * Cycle goal briefing (Story 5 §4.8, T-014): where you are, the phase, Philip's goal (preselected)
 * or your own (checked by the safety rules). Confirming applies last cycle's TM progression, sets the
 * phase and writes a new target plan through the calculator, then starts the cycle.
 */
export function StartCycleView({
  profile,
  weights,
  cycles,
  sessions,
  tmHistory,
  trainingDays,
  days,
  carbOn = true,
}: {
  /** Story 12: training days a week when the owner set his time (else Story 5's four). */
  trainingDays?: number;
  /** Story 12 update: his training weekdays and the carb-day switch, for the plan's day split. */
  days?: readonly IsoWeekday[];
  carbOn?: boolean;
  profile: Profile;
  weights: readonly WeightEntry[];
  cycles: readonly CycleRecord[];
  sessions: readonly WorkoutSession[];
  tmHistory: readonly TmRecord[];
}) {
  const { openSheet } = useUI();
  const index = nextCycleIndex(cycles, sessions);
  const last = cycles.find((c) => c.index === index - 1) ?? null;
  // OBS-FF441B: Philip coaches a direction (bulk or cut) and it is preselected; Maintain stays the owner's pick.
  const ctx = lifterContext(profile);
  const rates = ratesFor(ctx);
  const rec = coachPhase(profile.bodyFatPct, profile.targetBodyFatPct, last?.phase ?? profile.goal ?? null, ctx);
  const recommended = rec.phase;
  const [phase, setPhase] = useState<Phase>(recommended);
  const [mode, setMode] = useState<'philip' | 'user'>('philip');
  const [endW, setEndW] = useState('');
  const [bfT, setBfT] = useState('');
  const [busy, setBusy] = useState(false);
  const unit = profile.unitPrefs.weight;
  const today = todayYmd();
  const start = startingWeight(weights, today, profile.weightKg);
  const weight = start?.kg ?? null;
  // Story 29 (D-052, item 2): no weight yet → type it right here (the live query brings it back).
  const [wIn, setWIn] = useState('');
  const [wErr, setWErr] = useState<FieldError | null>(null);
  const lb = unit === 'lb';
  const wRange = lb ? { min: Math.ceil(WEIGHT_LOG_RANGE.min / KG_PER_LB), max: Math.floor(WEIGHT_LOG_RANGE.max / KG_PER_LB) } : WEIGHT_LOG_RANGE;
  const saveWeight = async () => {
    const v = validateNumber(wIn, { ...wRange, required: true });
    if (v.error || v.value == null) {
      setWErr(v.error ?? 'invalid');
      return;
    }
    await logWeight(today, lb ? v.value * KG_PER_LB : v.value);
    setWIn('');
  };
  // Story 29 (D-052, item 2): training can start before any food setup; on by default with no target plan.
  const plans = useTargetPlans();
  const [foodLaterPick, setFoodLater] = useState<boolean | null>(null);
  const foodLater = foodLaterPick ?? (plans !== undefined && plans.length === 0);

  const lastInfo = useMemo(() => {
    if (!last) return null;
    const startW = last.goal.startWeightKg;
    const nowW = weight;
    const actualRatePct = nowW === null ? 0 : ((nowW - startW) / startW / 4) * 100;
    const bfDelta = last.goal.startBfPct !== null && profile.bodyFatPct !== null ? profile.bodyFatPct - last.goal.startBfPct : null;
    return { phase: last.phase, plannedRatePct: last.goal.weeklyRatePct, actualRatePct, bfDelta };
  }, [last, weight, profile.bodyFatPct]);

  // Story 12: a goal with a date that is still ahead carries on into this cycle (same weight, same date).
  const carried = weight !== null && last ? continuation(last, weight, profile.bodyFatPct, phase, today) : null;
  const philip: CycleGoal | null = weight === null ? null : (carried ?? philipGoal(weight, profile.bodyFatPct, phase, lastInfo, undefined, rates));
  const userEnd = parseDecimal(endW);
  const userBf = parseDecimal(bfT);
  const userEndKg = userEnd !== null && Number.isFinite(userEnd) && userEnd > 0 ? fromDisplay(userEnd, unit) : null;
  const userBfPct = userBf !== null && Number.isFinite(userBf) ? userBf : null;
  const check = weight !== null && userEndKg !== null ? checkUserGoal(weight, phase, userEndKg, userBfPct, undefined, { rates, bfPct: profile.bodyFatPct, sex: profile.sex }) : null;
  const blocked = check?.issues.some((i) => i.level === 'error') ?? false;
  const goal: CycleGoal | null =
    mode === 'philip'
      ? philip
      : weight !== null && userEndKg !== null && check && !blocked
        ? {
            startWeightKg: weight,
            startBfPct: profile.bodyFatPct,
            endWeightKg: userEndKg,
            weeklyRatePct: check.ratePct,
            bfLinePct: userBfPct,
            source: 'user',
          }
        : null;

  const calc = useMemo(() => {
    if (!goal) return null;
    const inputs = calcInputsForGoal(profile, phase, goal, today, trainingDays);
    return inputs ? { inputs, res: calculateTargets(inputs) } : null;
  }, [goal, profile, phase, today, trainingDays]);

  // Story 25 (PB-4.13): what each lift's training max does at this start, and why.
  const tmRows = useMemo(() => (last ? progressionFor(tmHistory, sessions, last, index).rows : []), [tmHistory, sessions, last, index]);
  // Story 29 (D-052, item 1): lifts held only for want of a logged RIR, fixed when the briefing opens so a
  // lift's sets stay in view while he rates them; the outcome above is recomputed live from the log.
  const [unratedLifts] = useState<LiftId[]>(() => tmRows.filter((r) => r.outcome === 'unrated').map((r) => r.lift));
  const toRate: { lift: LiftId; sets: RatedSet[] }[] = last ? unratedLifts.map((lift) => ({ lift, sets: cycleRatedSets(sessions, last.index, lift) })) : [];
  const rate = (u: RatedSet, rir: number) =>
    void updateWorkoutSession(u.session.id, (s) => ({
      ...s,
      exercises: s.exercises.map((e) => (e.slot === u.ex.slot && e.exerciseId === u.ex.exerciseId && !!e.continues === !!u.ex.continues ? { ...e, actual: e.actual.map((a) => (a.order === u.order ? { ...a, rir } : a)) } : e)),
    }));

  const confirm = async () => {
    if (!goal) return;
    setBusy(true);
    // Progression from the last cycle (§4.5): applied once, when the next cycle starts.
    const { rows, snapshot } = progressionFor(tmHistory, sessions, last, index);
    for (const r of rows) await addTm({ lift: r.lift, tmKg: r.tmKg, effectiveCycle: index, reason: r.reason, bankKg: r.bankKg });
    await updateProfile({
      goal: phase,
      targetWeightKg: phase === 'maintain' ? profile.targetWeightKg : Math.round(goal.endWeightKg * 10) / 10,
      weeklyRateKg: Math.round(((goal.endWeightKg - goal.startWeightKg) / (goal.weeks ?? 4)) * 100) / 100,
      ...(goal.source === 'user' && goal.bfLinePct !== null ? { targetBodyFatPct: goal.bfLinePct } : {}),
    });
    let targetPlanId: number | null = null;
    if (calc && !foodLater) {
      const { res, inputs } = calc;
      targetPlanId = await addTargetPlan({
        effectiveFrom: today,
        calories: res.calories,
        proteinG: res.proteinG,
        fatG: res.fatG,
        carbsG: res.carbsG,
        method: 'calculated',
        inputsSnapshot: { ...inputs, bmr: res.bmr, tdee: res.tdee, adjustment: res.adjustment, warnings: res.warnings.map((w) => w.code), needsReview: res.needsReview, source: 'cycleBriefing', carbDays: carbOn },
        // Story 12 update: training days +carbs, rest days −carbs (same week).
        weekdayOverrides: overridesFor(res, days ?? DEFAULT_TRAINING_DAYS, profile.sex, carbOn, goal.startWeightKg),
      });
    }
    await startCycle({ index, block: blockForCycle(index), startedAt: Date.now(), phase, tms: snapshot, goal: { ...goal, targetPlanId } });
    setBusy(false);
  };

  const block = blockForCycle(index);
  return (
    <div className="stack">
      <DialogBar speaker={t('coach.speaker')} portrait={<GymCharacter pose="point-up" scale={2} className="pm-dialog-portrait" />}>
        {t(weight === null ? 'brief.needWeighIns' : 'brief.line')}
      </DialogBar>

      <section className="card stack-sm" aria-labelledby="brief-h">
        <h2 id="brief-h">{t('brief.title', { n: index, block })}</h2>
        <p className="small muted">{t(BLOCK_FOCUS[block] ?? 'plan.focus.A')}</p>
        {weight !== null ? (
          <>
            <p className="num">
              {t(start?.source === 'average' ? 'brief.now' : 'brief.nowSingle', { weight: fmtIn(weight, unit) })}
              {profile.bodyFatPct !== null ? ` · ${t('brief.bfNow', { bf: fmtNum(profile.bodyFatPct, 1) })}` : ''}
            </p>
            {start?.source !== 'average' && <p className="small muted">{t(start?.source === 'latest' ? 'brief.fromLatest' : 'brief.fromProfile')}</p>}
          </>
        ) : (
          <form
            className="stack-sm"
            data-testid="brief-weigh"
            onSubmit={(e) => {
              e.preventDefault();
              void saveWeight();
            }}
          >
            <NumberField
              label={t('brief.weightToday', { unit })}
              value={wIn}
              onChange={(v) => {
                setWIn(v);
                setWErr(null);
              }}
              error={wErr}
              min={wRange.min}
              max={wRange.max}
            />
            <button type="submit" className="btn btn-secondary btn-block">
              {t('brief.weightSave')}
            </button>
          </form>
        )}
        {last && (
          <p className="small num">
            {t('brief.lastCycle', { goal: fmtIn(last.goal.endWeightKg, unit), now: weight !== null ? fmtIn(weight, unit) : '–' })}
          </p>
        )}
      </section>

      {tmRows.length > 0 && (
        <section className="card stack-sm" aria-labelledby="brief-tm">
          <h2 id="brief-tm">{t25('tm.title')}</h2>
          <ul className="small num">
            {tmRows.map((r) => (
              <li key={r.lift}>
                {t25(TM_LINE[r.outcome === 'miss' && r.tmKg < r.fromKg ? 'missTwice' : r.outcome], { lift: t(TM_LIFT[r.lift]), from: fmtIn(r.fromKg, unit), to: fmtIn(r.tmKg, unit) })}
              </li>
            ))}
          </ul>
          {toRate.some((x) => x.sets.length > 0) && (
            <Suspense fallback={null}>
              {toRate.map(({ lift, sets }) =>
                sets.length ? (
                  <div key={lift} className="stack-sm" role="group" aria-label={t(TM_LIFT[lift])} data-testid="brief-rate">
                    <h3>{t(TM_LIFT[lift])}</h3>
                    {sets.map((u) => (
                      <RirAsk
                        key={ratedKey(u)}
                        rir={u.rir}
                        label={t25('rir.briefLabel', { date: fmtDate(u.session.date, 'short'), n: u.order + 1, set: `${u.kg !== null ? `${fmtIn(u.kg, unit)} × ` : ''}${u.reps ?? '?'}` })}
                        onPick={(rir) => rate(u, rir)}
                      />
                    ))}
                  </div>
                ) : null,
              )}
            </Suspense>
          )}
        </section>
      )}

      <section className="card stack-sm" aria-labelledby="brief-phase">
        <h2 id="brief-phase">{t('brief.phaseTitle')}</h2>
        <div className="segmented" role="radiogroup" aria-label={t('brief.phaseTitle')}>
          {PHASES.map((p) => (
            <button key={p} type="button" role="radio" aria-checked={phase === p} onClick={() => setPhase(p)}>
              {t(PHASE_KEY[p])}
            </button>
          ))}
        </div>
        <p className="small muted">{t('brief.recommended', { phase: t(PHASE_KEY[recommended]) })}</p>
        {rec.why !== 'same' && <p className="small">{tg(`goal.phaseWhy.${rec.why}` as GoalKey, phaseWhyVars(profile?.sex ?? null))}</p>}
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => openSheet({ kind: 'why', section: 'plan', phase })}>
          {tl('learn.open')}
        </button>
      </section>

      {weight !== null && (
        <section className="card stack-sm" aria-labelledby="brief-goal">
          <h2 id="brief-goal">{t('brief.goalTitle')}</h2>
          <div className="segmented" role="radiogroup" aria-label={t('brief.goalTitle')}>
            <button type="button" role="radio" aria-checked={mode === 'philip'} onClick={() => setMode('philip')}>
              {t('brief.philipsGoal')}
            </button>
            <button type="button" role="radio" aria-checked={mode === 'user'} onClick={() => setMode('user')}>
              {t('brief.myGoal')}
            </button>
          </div>
          {mode === 'philip' && philip && (
            <>
              <p className="num pm-display brief-goal">
                {carried
                  ? t('brief.goalBy', { weight: fmtIn(philip.endWeightKg, unit), rate: fmtNum(philip.weeklyRatePct, 2), date: fmtDate(carried.deadline, 'short') })
                  : t('brief.goal', { weight: fmtIn(philip.endWeightKg, unit), rate: fmtNum(philip.weeklyRatePct, 2) })}
              </p>
              {philip.bfLinePct !== null && <p className="num">{t(bfKey(phase), { bf: fmtNum(philip.bfLinePct, 1) })}</p>}
            </>
          )}
          {mode === 'user' && (
            <>
              <div className="setup-inputs">
                <label className="field">
                  <span className="field-label">{t(unit === 'kg' ? 'brief.endKg' : 'brief.endLb')}</span>
                  <input className="input num" inputMode="decimal" value={endW} onChange={(e) => setEndW(e.target.value)} />
                </label>
                <label className="field">
                  <span className="field-label">{t('brief.bfTargetLabel')}</span>
                  <input className="input num" inputMode="decimal" value={bfT} onChange={(e) => setBfT(e.target.value)} />
                </label>
              </div>
              {check && <p className="num small">{t('brief.userRate', { rate: fmtNum(check.ratePct, 2) })}</p>}
              {check?.issues.map((i) => (
                <p key={i.code} className={`small ${i.level === 'error' ? 'field-error' : 'warn-text'}`} role={i.level === 'error' ? 'alert' : undefined}>
                  {issueText(i)}
                </p>
              ))}
            </>
          )}
          {goal && (
            <p className="small num">
              {calc
                ? t('brief.calories', { kcal: fmtKcal(calc.res.calories), protein: fmtKcal(calc.res.proteinG) })
                : t('brief.noCalc')}
            </p>
          )}
          {calc?.res.needsReview && !foodLater && <p className="small warn-text">{t('brief.review')}</p>}
          <label className="review-item">
            <input type="checkbox" checked={foodLater} onChange={(e) => setFoodLater(e.target.checked)} />
            <span>{t('brief.foodLater')}</span>
          </label>
          {foodLater && <p className="small muted">{t('brief.foodLaterHint')}</p>}
          <p className="small muted">{t('brief.evidence')}</p>
        </section>
      )}

      <button type="button" className="btn btn-primary btn-block" disabled={!goal || busy} onClick={() => void confirm()}>
        {t('brief.start', { n: index })}
      </button>
    </div>
  );
}

function bfKey(phase: Phase): StringKey {
  return phase === 'gain' ? 'brief.bfCeiling' : phase === 'lose' ? 'brief.bfTarget' : 'brief.bfHold';
}

function issueText(i: GoalIssue): string {
  switch (i.code) {
    case 'rateOutOfRange':
      return t('brief.issue.rate', { min: fmtNum(i.range.min, 2), max: fmtNum(i.range.max, 2) });
    case 'directionMismatch':
      return t('brief.issue.direction');
    case 'bfBelowFloor':
      return t('brief.issue.bfFloor', { min: i.min });
    case 'bfLow':
      return t('brief.issue.bfLow', { warn: i.warnBelow });
    case 'miniCut':
      return tp('brief.issue.miniCut', { cutAt: i.cutAt, min: i.weeks[0], max: i.weeks[1] });
  }
}
