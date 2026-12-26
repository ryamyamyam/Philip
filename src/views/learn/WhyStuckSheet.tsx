import { useMemo, useState } from 'react';
import { DialogBar } from '../../components/DialogBar';
import { GymCharacter } from '../../components/GymCharacter';
import { Sheet } from '../../components/Sheet';
import type { WorkoutSession } from '../../db/types';
import { useCycles, useEntriesInRange, useProfile, useTmHistory, useTrainingProgram, useWeightEntries, useWorkoutSessions } from '../../hooks/useData';
import { t } from '../../i18n';
import { t37, type S37Key } from '../../i18n/s37';
import { toYmd, addDays, todayYmd } from '../../lib/date';
import { traceRecord, traceStrengthDate, traceTm, type SetDrop } from '../../lib/diagnose/trace';
import { summariseTm, type TmSummary } from '../../lib/diagnose/tmSummary';
import { PB_REST_ACTUAL, restByKind, sessionRest } from '../../lib/training/restActual';
import { GOAL_RULES } from '../../lib/goal/goalCheck';
import { measuredMaintenance } from '../../lib/goal/maintenance';
import { LIFTS, PB_PROGRESS, type LiftId } from '../../lib/training/program';
import type { RecordPoint } from '../../lib/training/recordLine';
import { rollingWeight } from '../../lib/training/cycleGoal';
import { fmtNum } from '../../lib/format';
import { useUI } from '../../ui';

/**
 * Story 37 (D-060): "Why isn’t this moving?" — the owner asked the same question across Stories 31 and 32
 * (estimated PRs flat since 11/7, a training max that will not step, a strength date that says "not
 * enough sessions" after twenty-odd workouts). Earlier stories changed the charts; this one shows the
 * decisions. Read-only: every verdict here comes from `lib/diagnose/trace.ts`, which calls the same
 * functions the app decides with, so the panel cannot tell him something the app does not believe.
 */

const SESSIONS_SHOWN = 12;

/** One record point's reason, from the `why` the line already records. */
function whyText(why: RecordPoint['why']): string {
  switch (why.kind) {
    case 'start':
      return t37('stuck.rec.start');
    case 'logged':
      return t37('stuck.rec.logged', { kg: fmtNum(why.kg), reps: why.reps });
    case 'model':
      return why.stepKg < 0.1
        ? t37('stuck.rec.modelFlat', { done: why.done, planned: why.planned })
        : t37('stuck.rec.model', { done: why.done, planned: why.planned, step: fmtNum(why.stepKg, 2) });
    case 'hard':
      return t37('stuck.rec.hard', { kg: fmtNum(why.kg), reps: why.reps });
    case 'low':
      return t37('stuck.rec.low', { kg: fmtNum(why.kg) });
    case 'away':
      return t37('stuck.rec.away', { days: why.days });
    case 'tm':
      return t37('stuck.rec.tm', { tmKg: fmtNum(why.tmKg) });
  }
}

/** The reasons a session's sets were dropped, worst first, as one phrase. */
const dropList = (drops: readonly (SetDrop | undefined)[]): string => {
  const seen: SetDrop[] = [];
  for (const d of drops) if (d && !seen.includes(d)) seen.push(d);
  return seen.map((d) => t37(`stuck.drop.${d}` as S37Key)).join(', ');
};

export default function WhyStuckSheet({ lift: asked, bare = false }: { lift?: LiftId; bare?: boolean }) {
  const { closeSheet } = useUI();
  const [lift, setLift] = useState<LiftId>(asked ?? 'squat');
  const sessions = useWorkoutSessions();
  const cycles = useCycles();
  const tmHistory = useTmHistory();
  const program = useTrainingProgram();
  const weights = useWeightEntries();
  const profile = useProfile();
  const today = todayYmd();
  const food = useEntriesInRange(addDays(today, -27), today);
  const cycle = program && program.currentCycle > 0 ? (cycles?.find((c) => c.index === program.currentCycle) ?? null) : null;

  const tm = useMemo(
    () => (sessions && cycles && tmHistory ? traceTm({ sessions, cycles, tmHistory, lift }) : []),
    [sessions, cycles, tmHistory, lift],
  );
  const sum = useMemo(() => summariseTm(tm), [tm]);
  const rec = useMemo(
    () => (sessions && tmHistory ? traceRecord({ lift, sessions, tmHistory, program: program ?? null, profile: profile ?? null, today }) : null),
    [sessions, tmHistory, program, profile, lift, today],
  );
  const date = useMemo(
    () => (sessions && cycles && cycle ? traceStrengthDate(sessions, cycles, cycle, today) : null),
    [sessions, cycles, cycle, today],
  );

  const kg = (v: number | null): string => (v === null ? '-' : fmtNum(v));

  const body = (
    <>
      <div className="stack">
        <DialogBar speaker={t('coach.speaker')} portrait={<GymCharacter pose="point-down-smirk" scale={2} className="pm-dialog-portrait" />}>
          {t37('stuck.line')}
        </DialogBar>

        <section className="card stack-sm" aria-labelledby="stuck-pick">
          <h3 id="stuck-pick">{t37('stuck.pick')}</h3>
          <div className="stack-xs">
            {LIFTS.map((l) => (
              <button
                key={l}
                type="button"
                className="btn btn-sm"
                aria-pressed={l === lift}
                onClick={() => setLift(l)}
                data-testid={`stuck-lift-${l}`}
              >
                {t37(`stuck.lift.${l}` as S37Key)}
              </button>
            ))}
          </div>
        </section>

        <section className="card stack-sm" aria-labelledby="stuck-tm">
          <h3 id="stuck-tm">{t37('stuck.tm.title')}</h3>
          {tm.length === 0 && <p className="small muted">{t37('stuck.tm.none')}</p>}
          {sum && <TmSummaryLines sum={sum} />}
          {tm.map((row) => (
            <div key={row.cycle} className="stack-xs" data-testid={`stuck-tm-${row.cycle}`}>
              <p className="num">
                {t37('stuck.tm.head', {
                  n: row.cycle,
                  b: row.block,
                  effort: row.effort === 'full' ? '' : t37(row.effort === 'legacy' ? 'stuck.tm.legacy' : 'stuck.tm.phaseIn'),
                })}
              </p>
              {!row.closed ? (
                <p className="small">{t37('stuck.tm.open')}</p>
              ) : (
                <p className="small num">
                  {row.wouldStepToKg !== null && row.fromKg !== null && row.wouldStepToKg > row.fromKg
                    ? t37('stuck.tm.step', { from: kg(row.fromKg), to: kg(row.wouldStepToKg) })
                    : t37('stuck.tm.hold', { from: kg(row.fromKg) })}
                </p>
              )}
              <p className="small">{t37(`stuck.why.${row.outcome}` as S37Key)}</p>
              {row.outcome === 'hit' && (
                <p className="small num">
                  {t37('stuck.tm.earned', {
                    earned: fmtNum(row.earnedKg, 1),
                    halved: row.share === 'half' ? t37('stuck.tm.halved') : '',
                    bank: fmtNum(row.bankKg, 1),
                    need: fmtNum(PB_PROGRESS.minStepKg, 1),
                  })}
                </p>
              )}
              <p className="small num muted">
                {t37('stuck.tm.evidence', { deciding: row.deciding, logged: row.logged, min: row.minRated })}
              </p>
              {row.sets.some((s) => !s.counted) && (
                <p className="small muted">
                  {t37('stuck.tm.dropped', {
                    n: row.sets.filter((s) => !s.counted).length,
                    why: dropList(row.sets.filter((s) => !s.counted).map((s) => s.drop)),
                  })}
                </p>
              )}
              {row.mismatch && <p className="small num">{t37('stuck.tm.mismatch', { applied: kg(row.appliedKg) })}</p>}
            </div>
          ))}
        </section>

        {rec && (
          <section className="card stack-sm" aria-labelledby="stuck-chart">
            <h3 id="stuck-chart">{t37('stuck.rec.title')}</h3>
            {rec.points.length === 0 && <p className="small muted">{t37('stuck.rec.none')}</p>}
            {[...rec.points].reverse().slice(0, SESSIONS_SHOWN).map((p, i) => (
              <p key={`${p.date}-${i}`} className="small num" data-testid={`stuck-rec-${p.date}`}>
                {t37('stuck.rec.row', { date: p.date, kg: fmtNum(p.kg), why: whyText(p.why) })}
              </p>
            ))}
            {rec.points.length > SESSIONS_SHOWN && <p className="small muted">{t37('stuck.chart.more', { n: rec.points.length - SESSIONS_SHOWN })}</p>}
            <p className="small muted num">
              {t37('stuck.rec.rate', {
                years: rec.years === null ? '-' : fmtNum(rec.years, 1),
                pct: rec.weeklyPct.toFixed(3),
                kg: fmtNum((rec.points.at(-1)?.kg ?? 0) * (rec.weeklyPct / 100), 2),
              })}
            </p>
          </section>
        )}

        {rec && (
          <section className="card stack-sm" aria-labelledby="stuck-ev">
            <h3 id="stuck-ev">{t37('stuck.ev.title')}</h3>
            <p className="small num">
              {rec.evidence === 0
                ? t37('stuck.ev.none', { sessions: rec.sessions })
                : t37('stuck.ev.some', { n: rec.evidence, sessions: rec.sessions })}
            </p>
            <p className="small">{t37('stuck.ev.how', { logged: rec.loggedAnswers, sessions: rec.sessions })}</p>
            {!rec.points.some((p) => p.source === 'logged') && <p className="small muted">{t37('stuck.ev.noPr')}</p>}
          </section>
        )}

        {date && (
          <section className="card stack-sm" aria-labelledby="stuck-date">
            <h3 id="stuck-date">{t37('stuck.date.title')}</h3>
            <p className="small num">
              {date.verdict.kind === 'date'
                ? t37('stuck.date.date', { date: date.verdict.date })
                : date.verdict.kind === 'reached'
                  ? t37('stuck.date.reached', { date: date.verdict.date })
                  : date.verdict.kind === 'notEnough'
                    ? t37('stuck.date.notEnough', { lifts: date.verdict.missing.map((l) => t37(`stuck.lift.${l}` as S37Key)).join(', ') })
                    : t37('stuck.date.off', { lifts: date.verdict.lifts.map((l) => t37(`stuck.lift.${l}` as S37Key)).join(', ') })}
            </p>
            {date.lifts
              .filter((l) => l.lift === lift)
              .map((l) => (
                <div key={l.lift} className="stack-xs">
                  <p className="small num muted">
                    {t37('stuck.date.lift', { points: l.points, recent: l.recent, needed: l.needed, ratio: l.ratio === null ? '-' : fmtNum(l.ratio * 100) + ' %' })}
                  </p>
                  {l.drop && <p className="small">{t37(`stuck.date.${l.drop}` as S37Key)}</p>}
                </div>
              ))}
          </section>
        )}

        {sessions && (
          <section className="card stack-sm" aria-labelledby="stuck-rest">
            <h3 id="stuck-rest">{t37('stuck.rest.title')}</h3>
            <RestLines sessions={sessions} />
          </section>
        )}

        <section className="card stack-sm" aria-labelledby="stuck-pace">
          <h3 id="stuck-pace">{t37('stuck.pace.title')}</h3>
          {!cycle || !weights ? (
            <p className="small muted">{t37('stuck.pace.none')}</p>
          ) : (
            <PaceLines cycle={cycle} weights={weights} food={food} today={today} bodyWeightKg={profile?.weightKg ?? null} />
          )}
        </section>
      </div>
    </>
  );
  // Story 40 (0.40.2): bare = rendered inside the shared Why sheet, which owns the modal and the tabs.
  return bare ? body : (
    <Sheet title={t37('stuck.title')} onClose={closeSheet} full>
      {body}
    </Sheet>
  );
}

/**
 * Story 38: the short answer, above the rows. The reviewer could work all of this out of the rows below,
 * which is the complaint: why it stayed, what earns the next increase and when it is next looked at should
 * not need adding up. Every figure comes from `summariseTm`, which reads the same trace the rows do.
 */
function TmSummaryLines({ sum }: { sum: TmSummary }) {
  const kg = (v: number | null): string => (v === null ? '-' : fmtNum(v));
  return (
    <div className="stack-xs" data-testid="stuck-tm-sum">
      <p className="small num">
        {sum.lastClosedCycle === null
          ? t37('stuck.tm.sum.new', { kg: kg(sum.currentKg) })
          : sum.held
            ? sum.heldCycles > 1
              ? t37('stuck.tm.sum.holdN', { kg: kg(sum.currentKg), n: sum.heldCycles })
              : t37('stuck.tm.sum.hold', { kg: kg(sum.currentKg) })
            : t37('stuck.tm.sum.step', { kg: kg(sum.currentKg), n: sum.lastClosedCycle })}
      </p>
      {sum.held && sum.outcome && <p className="small">{t37(`stuck.tm.sum.why.${sum.outcome}` as S37Key)}</p>}
      <p className="small num">
        {t37('stuck.tm.sum.need', { need: fmtNum(sum.needKg, 1), bank: fmtNum(sum.bankKg, 1), left: fmtNum(sum.remainingKg, 1) })}
      </p>
      <p className="small num">
        {sum.cyclesToStep === null || sum.earnPerCycleKg === null
          ? t37('stuck.tm.sum.unknown')
          : sum.cyclesToStep === 1
            ? t37('stuck.tm.sum.one', { earn: fmtNum(sum.earnPerCycleKg, 1) })
            : t37('stuck.tm.sum.many', { n: sum.cyclesToStep, earn: fmtNum(sum.earnPerCycleKg, 1) })}
      </p>
      <p className="small">{t37('stuck.tm.sum.safe')}</p>
      <p className="small muted">
        {sum.openCycle === null ? t37('stuck.tm.sum.reviewNone') : t37('stuck.tm.sum.review', { n: sum.openCycle })}
      </p>
    </div>
  );
}

/** Addition 3: the numbers behind the off-pace line, so "you are drifting" can be checked. */
function PaceLines({
  cycle,
  weights,
  food,
  today,
  bodyWeightKg,
}: {
  cycle: { startedAt: number; goal: { weeklyRatePct: number } };
  weights: readonly { date: string; weightKg: number }[];
  food: readonly { date: string; calories: number }[] | undefined;
  today: string;
  bodyWeightKg: number | null;
}) {
  // Story 39 (F-B13): the local date. In UTC+8 this read as yesterday's plan start all evening.
  const start = toYmd(new Date(cycle.startedAt));
  const days = Math.max(0, Math.round((Date.parse(today) - Date.parse(start)) / 86_400_000));
  const trend = rollingWeight(weights, today);
  const maint = measuredMaintenance({ today, from: start, food: food ?? [], weights });
  const actual = maint.kgPerWeek !== null && bodyWeightKg ? (maint.kgPerWeek / bodyWeightKg) * 100 : null;
  return (
    <>
      {trend !== null && <p className="small num">{t37('stuck.pace.trend', { kg: fmtNum(trend), days })}</p>}
      {days < GOAL_RULES.paceFromDay && <p className="small">{t37('stuck.pace.early', { days, from: GOAL_RULES.paceFromDay })}</p>}
      <p className="small num">
        {actual === null
          ? t37('stuck.pace.noRate')
          : t37('stuck.pace.rates', { planned: fmtNum(cycle.goal.weeklyRatePct), actual: fmtNum(actual) })}
      </p>
      <p className="small num muted">
        {maint.kcal !== null
          ? t37('stuck.pace.maint', { kcal: Math.round(maint.kcal), logged: maint.loggedDays, weighIns: maint.weighIns })
          : t37('stuck.pace.maintRough', { logged: maint.loggedDays, weighIns: maint.weighIns })}
      </p>
    </>
  );
}

/** Part D phase 1: ordered against actual, from the tick stamps. Read-only; nothing is prescribed from it. */
function RestLines({ sessions }: { sessions: readonly WorkoutSession[] }) {
  const by = restByKind(sessions);
  const within = by.find((r) => r.kind === 'withinExercise');
  const superset = by.find((r) => r.kind === 'supersetPartner');
  const between = by.find((r) => r.kind === 'betweenExercises');
  const spans = sessions
    .filter((s) => s.status === 'done')
    .map((s) => sessionRest(s))
    .filter((r) => r.stamped > 1 && r.spanSec !== null);
  if (!within?.medianSec && !between?.medianSec) return <p className="small muted">{t37('stuck.rest.none')}</p>;
  const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  const mid = spans.length ? Math.round([...spans].map((r) => r.spanSec!).sort((a, b) => a - b)[spans.length >> 1]! / 60) : null;
  return (
    <>
      {within?.medianSec != null && (
        <p className="small num" data-testid="rest-within">
          {t37('stuck.rest.within', { actual: mmss(within.medianSec), ordered: within.orderedMedianSec == null ? '-' : mmss(within.orderedMedianSec) })}
        </p>
      )}
      {superset?.medianSec != null && (
        <p className="small num">
          {t37('stuck.rest.superset', { actual: mmss(superset.medianSec), ordered: superset.orderedMedianSec == null ? '-' : mmss(superset.orderedMedianSec) })}
        </p>
      )}
      {between?.medianSec != null && <p className="small num">{t37('stuck.rest.between', { actual: mmss(between.medianSec) })}</p>}
      {mid !== null && <p className="small num">{t37('stuck.rest.session', { min: mid, n: spans.length })}</p>}
      <p className="small muted">{t37('stuck.rest.how', { short: PB_REST_ACTUAL.minSec, long: Math.round(PB_REST_ACTUAL.maxSec / 60) })}</p>
    </>
  );
}
