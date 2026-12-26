import { useExtras } from '../features/extras/flags';
import { Suspense, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { NamePlate } from '../components/NamePlate';
import { StatPanel } from '../components/StatPanel';
import { StatRow } from '../components/StatRow';
import { NumberField } from '../components/NumberField';
import { useToast } from '../components/Toast';
import { WeightChart } from '../components/WeightChart';
import { addTargetPlan, deleteWeight, logWeight, restoreWeight } from '../db/repo';
import { DialogBar } from '../components/DialogBar';
import { GymCharacter } from '../components/GymCharacter';
import { setAskDraft } from '../lib/coach/askDraft';
import { refreshPlan, reviewWeighIn, type TargetRefresh as TargetRefreshT } from '../lib/weighIn';
import { t27 } from '../i18n/s27';
import type { Profile, TargetPlan, WeightEntry } from '../db/types';
import { useProfile, useTargetPlans, useTrainingProgram, useWeightEntries } from '../hooks/useData';
import { overridesFor } from '../lib/goal/carbDays';
import { referenceWeightKg } from '../lib/targets';
import { planForDate, planStartedOn } from '../lib/nutrition';
import { trainingDaysOrDefault } from '../lib/training/schedule';
import { t, type StringKey } from '../i18n';
import { addDays, isValidYmd, todayYmd } from '../lib/date';
import { fmtDate, fmtNum } from '../lib/format';
import { KG_PER_LB, validateNumber, type FieldError } from '../lib/numbers';
import { goalDate, latestWeight, weightPlanLine, weightProgress, WEIGHT_LOG_RANGE, type WeightStatus } from '../lib/weight';
import { TREND_RULES } from '../lib/weightTrend';
import { useUI } from '../ui';
import { StrengthPanel } from './StrengthPanel';
import { GoalHistory } from './goal/GoalHistory';
import { StrengthGoal } from './StrengthGoal';
import { useGoalState } from '../hooks/useGoal';
import { tg } from '../i18n/goal';
import { t18 } from '../i18n/s18';
import { t24 } from '../i18n/s24';
import { t35 } from '../i18n/s35';
import { BODY_FAT_SOURCES, SCALE_FIELDS, TAPE_FIELDS, type BodyFatSource, type ScaleKey, type TapeKey } from '../db/types';
import { bodyFatReadings, currentBodyFat, lastBodyFatSource } from '../lib/bodyFat';
import { BODY_FAT_RANGE } from '../lib/targets';
import { CollapsibleGroup } from '../components/CollapsibleGroup';
import '../i18n/lazyEn';
import { lazyRetry } from '../lib/lazyRetry';

/** Story 18: the table and its projection load only when the group is opened. */
const ProgressEstimation = lazyRetry(() => import('./progress/ProgressEstimation'));
const RateCheck = lazyRetry(() => import('./goal/RateCheck'));
// Story 36 (OBS-1F810A): what each imported bulk or cut block did.
const PastBlocks = lazyRetry(() => import('../features/body-import/PastBlocks'));
// Story 36 (OBS-8C73DF): the faceless figure drawn from his numbers.
const BodyFigure = lazyRetry(() => import('./progress/BodyFigure'));


const STATUS_KEY: Record<WeightStatus, StringKey> = {
  onTrack: 'progress.status.onTrack',
  ahead: 'progress.status.ahead',
  behind: 'progress.status.behind',
  off: 'progress.status.off',
  reached: 'progress.status.reached',
  needMore: 'progress.status.needMore',
};
const BADGE_KEY: Record<WeightStatus, StringKey> = {
  onTrack: 'progress.badge.onTrack',
  ahead: 'progress.badge.ahead',
  behind: 'progress.badge.behind',
  off: 'progress.badge.off',
  reached: 'progress.badge.reached',
  needMore: 'progress.badge.needMore',
};
const BADGE_TONE: Record<WeightStatus, 'success' | 'warning' | 'neutral'> = {
  onTrack: 'success',
  reached: 'success',
  ahead: 'warning',
  behind: 'warning',
  off: 'warning',
  needMore: 'neutral',
};
const STATUS_TONE: Record<WeightStatus, string> = {
  onTrack: 'tone-success',
  reached: 'tone-success',
  ahead: 'tone-warning',
  behind: 'tone-warning',
  off: 'tone-warning',
  needMore: '',
};

/**
 * Progress (Story 3): one question — am I changing weight at the rate I planned?
 * Status line, actual-vs-plan chart, the weigh-in form and a collapsed history.
 * Targets and the calculator live in Settings › Daily nutrition targets.
 */
export default function ProgressView() {
  const extras = useExtras();
  const plans = useTargetPlans();
  const profile = useProfile();
  const entries = useWeightEntries();
  /** Story 40 (0.40.1): for the Goals header line; already loaded elsewhere on this screen. */
  const program = useTrainingProgram();
  const { navigate } = useUI();
  // OBS-3037F2: after a weigh-in, Philip reacts (targets check + training note + Ask Philip).
  // Story 27: each weigh-in gets its own take (the targets renew once per weigh-in), shown once the
  // live weight list has the new entry, so the take never reads the list from before it.
  const [logged, setLogged] = useState<{ n: number; date: string; kg: number } | null>(null);
  const loggedIn = !!logged && !!entries?.some((e) => e.date === logged.date && Math.abs(e.weightKg - logged.kg) < 1e-6);
  const today = todayYmd();
  const lb = profile?.unitPrefs.weight === 'lb';
  const unit = lb ? 'lb' : 'kg';
  const toUnit = (kg: number) => (lb ? kg / KG_PER_LB : kg);
  const fmtW = (kg: number) => fmtNum(toUnit(kg), 1);

  const line = useMemo(() => (profile && plans ? weightPlanLine(plans, profile, today) : null), [plans, profile, today]);
  const progress = useMemo(() => (entries ? weightProgress(entries, line, today) : null), [entries, line, today]);
  const reach = line ? goalDate(line) : null;

  if (!profile || !plans || !entries || !progress) return <div className="view" />;

  const latest = entries[entries.length - 1] ?? null;
  const goalKg = line?.targetKg ?? profile.targetWeightKg ?? null;
  // The one red accent: behind plan or off maintenance (the status line says it in words).
  const notable = progress.status === 'behind' || progress.status === 'off';

  return (
    <div className="view view-progress">
      <header className="view-header">
        <h1>{t('progress.title')}</h1>
      </header>
      {/* Story 18 (D-041): Settings-style groups (closed until tapped, open while the app runs; Story 31: Body starts closed too). */}
      <div className="stack">
        {/*
          * Story 40 (0.40.1): Body stays closed by default (Story 31), so the header carries the answer
          * it used to cost a tap to see. Strength and estimation get no line on purpose: their numbers
          * live in their lazy chunks, and a summary may not pull one in.
          */}
        <CollapsibleGroup
          id="progress-body"
          title={t('progress.body')}
          summary={latest ? t('progress.sum.body', { value: fmtW(latest.weightKg), unit, status: t(BADGE_KEY[progress.status]) }) : null}
        >
          <StatPanel title={t('progress.weight')}>
            {latest && (
              <NamePlate
                title={t('progress.plate.latest', { value: fmtW(latest.weightKg), unit })}
                subtitle={goalKg != null ? t('progress.plate.goal', { value: fmtW(goalKg), unit }) : t('progress.plate.noGoal')}
                badge={{ label: t(BADGE_KEY[progress.status]), tone: BADGE_TONE[progress.status] }}
              />
            )}
            <p className={`progress-status ${STATUS_TONE[progress.status]}`} role="status">
              <strong>{t(STATUS_KEY[progress.status], { value: fmtNum(Math.abs(toUnit(progress.diffKg ?? 0)), 1), unit })}</strong>
            </p>
            {/* Story 39 (G-B11): the weight that status was measured from, which is not the headline's. */}
            {progress.basisKg != null && progress.diffKg != null && (
              <p className="small muted num" data-testid="progress-basis">
                {t(progress.basisIsTrend ? 'progress.basis.trend' : 'progress.basis.latest', { value: fmtW(progress.basisKg), unit })}
              </p>
            )}
            {line && (progress.actualRateKg != null || progress.expectedTodayKg != null || (reach && line.targetKg != null)) && (
              <dl className="pm-rows">
                {progress.actualRateKg != null && (
                  <>
                    <StatRow label={t('progress.row.rate')} value={t('progress.perWeek', { value: signed(toUnit(progress.actualRateKg)), unit })} notable={notable} />
                    <StatRow label={t('progress.row.planRate')} value={t('progress.perWeek', { value: signed(toUnit(line.rateKg)), unit })} />
                  </>
                )}
                {progress.expectedTodayKg != null && (
                  <StatRow label={t('progress.row.today')} value={`${fmtW(progress.expectedTodayKg)} ${unit}`} />
                )}
                {reach && line.targetKg != null && (
                  <StatRow label={t('progress.row.reach')} value={`${fmtW(line.targetKg)} ${unit} · ${fmtDate(reach)}`} />
                )}
              </dl>
            )}
            {(entries.length > 0 || line) && <WeightChart entries={entries} line={line} today={today} toUnit={toUnit} unit={unit} />}
            {!line && (
              <>
                <p className="subtle">{t('progress.noLine')}</p>
                <button type="button" className="btn btn-secondary btn-block" onClick={() => navigate('targets')}>
                  <Icon name="progress" /> {t('progress.setUp')}
                </button>
              </>
            )}
          </StatPanel>
          <WeighIn tapeOn={extras.measurements} entries={entries} lb={lb} unit={unit} onLogged={(date, kg) => setLogged((cur) => ({ n: (cur?.n ?? 0) + 1, date, kg }))} />
          {logged && loggedIn && latest && (
            <WeighInTake key={logged.n} plans={plans} profile={profile} entries={entries} today={today} unit={unit} toUnit={toUnit} latestKg={latest.weightKg} onDone={() => setLogged(null)} />
          )}
          <BodyFatPanel entries={entries} />
          {extras.measurements && <Measurements entries={entries} />}
          <Suspense fallback={null}>
            <BodyFigure />
            <PastBlocks />
          </Suspense>
          {entries.length > 0 && <WeightHistory entries={entries} fmtW={fmtW} unit={unit} />}
        </CollapsibleGroup>
        <CollapsibleGroup id="progress-strength" title={t('progress.strength')} lazy>
          <StrengthPanel />
        </CollapsibleGroup>
        <CollapsibleGroup
          id="progress-goals"
          title={t18('progress.goals')}
          summary={program?.currentCycle ? t('progress.sum.cycle', { n: program.currentCycle }) : null}
          lazy
        >
          <Suspense fallback={null}>
            <RateCheck />
          </Suspense>
          <GoalHistory unit={unit === 'lb' ? 'lb' : 'kg'} />
          <StrengthGoal />
        </CollapsibleGroup>
        {extras.planTools && (
          <CollapsibleGroup id="progress-estimate" title={t18('progress.estimate')} lazy>
            <Suspense fallback={<div className="est-placeholder" aria-hidden="true" />}>
              <ProgressEstimation />
            </Suspense>
          </CollapsibleGroup>
        )}
      </div>
    </div>
  );
}

function signed(n: number): string {
  const v = fmtNum(Math.abs(n), 2);
  return n > 0 ? `+${v}` : n < 0 ? `−${v}` : v;
}

/** Story 35: labels for each tape site, in the order they are measured. */
const TAPE_LABEL: Record<TapeKey, () => string> = {
  shoulderCm: () => t24('body.shoulders'),
  chestCm: () => t35('body.chest'),
  waistCm: () => t24('body.waist'),
  upperArmCm: () => t35('body.upperArm'),
  thighCm: () => t35('body.thigh'),
};
const TAPE_ROW_LABEL: Record<TapeKey, () => string> = {
  shoulderCm: () => t24('body.shouldersRow'),
  chestCm: () => t35('body.chestRow'),
  waistCm: () => t24('body.waistRow'),
  upperArmCm: () => t35('body.upperArmRow'),
  thighCm: () => t35('body.thighRow'),
};
const BF_SOURCE_LABEL: Record<BodyFatSource, () => string> = {
  scale: () => t35('bf.source.scale'),
  calipers: () => t35('bf.source.calipers'),
  dexa: () => t35('bf.source.dexa'),
  guess: () => t35('bf.source.guess'),
};
const EMPTY_TAPE: Record<TapeKey, string> = { shoulderCm: '', chestCm: '', waistCm: '', upperArmCm: '', thighCm: '' };
/** Story 36: what the scale reads beside weight and body fat. All optional; only weight is required. */
const SCALE_LABEL: Record<ScaleKey, () => string> = {
  musclePct: () => t35('scale.musclePct'),
  bmrKcal: () => t35('scale.bmrKcal'),
  bodyAge: () => t35('scale.bodyAge'),
  visceralLevel: () => t35('scale.visceralLevel'),
};
const SCALE_ROW_LABEL: Record<ScaleKey, () => string> = {
  musclePct: () => t35('scale.musclePctRow'),
  bmrKcal: () => t35('scale.bmrKcalRow'),
  bodyAge: () => t35('scale.bodyAgeRow'),
  visceralLevel: () => t35('scale.visceralLevelRow'),
};
const EMPTY_SCALE: Record<ScaleKey, string> = { musclePct: '', bmrKcal: '', bodyAge: '', visceralLevel: '' };
/** Story 36: a body age or a visceral level is a bare number; the other two carry a unit. */
const SCALE_UNIT: Record<ScaleKey, string> = { musclePct: ' %', bmrKcal: ' kcal', bodyAge: '', visceralLevel: '' };

/**
 * Story 39 (G-A3): the weigh-in this one should be checked against, when the new number is far enough
 * from it to be worth a question (kg), else null. Measured against the newest weigh-in on or before the
 * date, today's own included, because the value being replaced is the right thing to compare with.
 */
export function farOffFrom(entries: readonly WeightEntry[], date: string, kg: number): WeightEntry | null {
  const last = latestWeight(entries, date as never);
  return last && Math.abs(kg - last.weightKg) > TREND_RULES.outlierKg ? last : null;
}

function WeighIn({
  lb,
  unit,
  onLogged,
  tapeOn,
  entries,
}: {
  lb: boolean;
  unit: string;
  onLogged: (date: string, kg: number) => void;
  tapeOn: boolean;
  entries: WeightEntry[];
}) {
  const toast = useToast();
  const today = todayYmd();
  const [value, setValue] = useState('');
  const [date, setDate] = useState(today);
  const [error, setError] = useState<FieldError | null>(null);
  // Story 35: body fat is always offered; the tape sites sit behind the Extra features switch.
  const [bodyFat, setBodyFat] = useState('');
  const [pickedSource, setPickedSource] = useState<BodyFatSource | null>(null);
  const [tape, setTape] = useState<Record<TapeKey, string>>(EMPTY_TAPE);
  const [scale, setScale] = useState<Record<ScaleKey, string>>(EMPTY_SCALE);
  const [extraError, setExtraError] = useState<FieldError | null>(null);
  /**
   * Story 39 (G-A3): a weigh-in far from the last one is asked about before it is saved. One mistyped
   * 88 after 80, 80.1, 80.2 used to go straight in, drag the trend to 87.7 and move the calories with it.
   * Holding the typed kg here means Yes saves exactly what he typed, without retyping.
   */
  const [confirmKg, setConfirmKg] = useState<number | null>(null);
  const dateId = useId();
  const sourceId = useId();
  // "Remember last": the method falls back to the newest logged one until he picks another.
  const source: BodyFatSource = pickedSource ?? lastBodyFatSource(entries) ?? 'scale';
  const range = lb
    ? { min: Math.ceil(WEIGHT_LOG_RANGE.min / KG_PER_LB), max: Math.floor(WEIGHT_LOG_RANGE.max / KG_PER_LB) }
    : WEIGHT_LOG_RANGE;

  const save = async (confirmed = false) => {
    const v = validateNumber(value, { ...range, required: true });
    if (v.error || v.value == null || !isValidYmd(date)) {
      setError(v.error ?? 'invalid');
      return;
    }
    const bf = validateNumber(bodyFat, { ...BODY_FAT_RANGE, required: false });
    if (bf.error) {
      setExtraError(bf.error);
      return;
    }
    const sites: Partial<Record<TapeKey, number | null>> = {};
    for (const f of TAPE_FIELDS) {
      const r = validateNumber(tape[f.key], { ...f.range, required: false });
      if (r.error) {
        setExtraError(r.error);
        return;
      }
      sites[f.key] = r.value ?? null;
    }
    /**
     * Story 39 (G-A3): ask before a jump goes in, once per typed number. Measured against the newest
     * weigh-in on or before this date, today's own included: retyping today's 89.8 as 86 moves the trend
     * exactly as far as a wrong number on a new day does, and the value being replaced is the right thing
     * to measure against. A weigh-in no further than `outlierKg` from it goes straight in, as before.
     */
    const kgTyped = lb ? v.value * KG_PER_LB : v.value;
    if (!confirmed && farOffFrom(entries, date, kgTyped) !== null) {
      setConfirmKg(kgTyped);
      return;
    }
    setConfirmKg(null);
    // Story 36: the scale's own readings, each optional on its own.
    const reads: Partial<Record<ScaleKey, number | null>> = {};
    for (const f of SCALE_FIELDS) {
      const r = validateNumber(scale[f.key], { ...f.range, required: false });
      if (r.error) {
        setExtraError(r.error);
        return;
      }
      reads[f.key] = r.value ?? null;
    }
    const saved = await logWeight(date, kgTyped, undefined, {
      ...sites,
      ...reads,
      bodyFatPct: bf.value ?? null,
      bodyFatSource: bf.value != null ? source : null,
    });
    setValue('');
    setBodyFat('');
    setTape(EMPTY_TAPE);
    setScale(EMPTY_SCALE);
    toast(t('progress.logged', { value: fmtNum(v.value, 1), unit }));
    onLogged(saved.date, saved.weightKg);
  };

  return (
    <StatPanel title={t('progress.logWeight')}>
      <form
        className="weight-form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <NumberField
          label={t('progress.weightLabel', { unit })}
          value={value}
          onChange={(v) => {
            setValue(v);
            setError(null);
          }}
          error={error}
          min={range.min}
          max={range.max}
        />
        <NumberField
          label={t35('bf.label')}
          value={bodyFat}
          onChange={(x) => {
            setBodyFat(x);
            setExtraError(null);
          }}
          error={extraError}
          min={BODY_FAT_RANGE.min}
          max={BODY_FAT_RANGE.max}
          hint={t35('bf.hint')}
        />
        <div className="field">
          <label className="field-label" htmlFor={sourceId}>
            {t35('bf.source')}
          </label>
          <select
            id={sourceId}
            className="select"
            value={source}
            onChange={(e) => setPickedSource(e.target.value as BodyFatSource)}
          >
            {BODY_FAT_SOURCES.map((x) => (
              <option key={x} value={x}>
                {BF_SOURCE_LABEL[x]()}
              </option>
            ))}
          </select>
        </div>
        {tapeOn &&
          TAPE_FIELDS.map((f) => (
            <NumberField
              key={f.key}
              label={TAPE_LABEL[f.key]()}
              value={tape[f.key]}
              onChange={(x) => {
                setTape((cur) => ({ ...cur, [f.key]: x }));
                setExtraError(null);
              }}
              error={null}
              min={f.range.min}
              max={f.range.max}
            />
          ))}
        {tapeOn && <p className="small muted">{t35('body.tapeHint')}</p>}
        {tapeOn &&
          SCALE_FIELDS.map((f) => (
            <NumberField
              key={f.key}
              label={SCALE_LABEL[f.key]()}
              value={scale[f.key]}
              onChange={(x) => {
                setScale((cur) => ({ ...cur, [f.key]: x }));
                setExtraError(null);
              }}
              error={null}
              min={f.range.min}
              max={f.range.max}
            />
          ))}
        {tapeOn && <p className="small muted">{t35('scale.hint')}</p>}
        <div className="field">
          <label className="field-label" htmlFor={dateId}>
            {t('entry.date')}
          </label>
          <input id={dateId} className="input input-date" type="date" value={date} max={addDays(today, 1)} onChange={(e) => setDate(e.target.value)} />
        </div>
        <button type="submit" className="btn btn-primary weight-save">
          {t('progress.logWeight')}
        </button>
        {/* Story 39 (G-A3): plain text, because a wrong number here moves the targets (D-020). */}
        {confirmKg !== null && (
          <div className="stack-sm weight-confirm" role="alert" data-testid="weight-confirm">
            <p>
              {t('progress.farOff', {
                value: fmtNum(lb ? confirmKg / KG_PER_LB : confirmKg, 1),
                last: fmtNum(lb ? (latestWeight(entries, date)?.weightKg ?? 0) / KG_PER_LB : (latestWeight(entries, date)?.weightKg ?? 0), 1),
                unit,
              })}
            </p>
            <div className="row-wrap">
              <button type="button" className="btn btn-sm btn-primary" onClick={() => void save(true)}>
                {t('progress.farOffYes')}
              </button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setConfirmKg(null)}>
                {t('progress.farOffNo')}
              </button>
            </div>
          </div>
        )}
      </form>
    </StatPanel>
  );
}

/**
 * Story 35: body fat in Progress › Body — what the targets are using, the latest reading with its
 * method, the change since the first, and the readings themselves. Numbers only, no comment.
 */
function BodyFatPanel({ entries }: { entries: WeightEntry[] }) {
  const readings = bodyFatReadings(entries);
  const using = currentBodyFat(entries);
  const latest = readings[readings.length - 1];
  const first = readings[0];
  const change = latest && first && first !== latest ? latest.pct - first.pct : null;
  return (
    <StatPanel title={t35('bf.title')}>
      {!latest || !using ? (
        <p className="small muted">{t35('bf.none')}</p>
      ) : (
        <>
          <dl className="pm-rows" data-testid="body-fat">
            <StatRow
              label={t35('bf.usingRow')}
              value={
                using.from.length > 1
                  ? t35('bf.usingMany', { pct: fmtNum(using.pct, 1), n: using.from.length })
                  : t35('bf.usingOne', { pct: fmtNum(using.pct, 1) })
              }
            />
            <StatRow
              label={t35('bf.latestRow')}
              value={t35('bf.latest', { pct: fmtNum(latest.pct, 1), source: BF_SOURCE_LABEL[latest.source](), date: fmtDate(latest.date) })}
            />
            {change !== null && first && (
              <StatRow label={t35('bf.changeRow')} value={t35('bf.change', { d: signed(change), date: fmtDate(first.date) })} />
            )}
          </dl>
          <details className="pm-panel weight-history">
            <summary className="pm-panel-head">{t35('bf.historyTitle')}</summary>
            <dl className="pm-rows">
              {[...readings].reverse().slice(0, 30).map((r) => (
                <StatRow
                  key={r.date}
                  label={fmtDate(r.date)}
                  value={t35('bf.historyRow', { pct: fmtNum(r.pct, 1), source: BF_SOURCE_LABEL[r.source]() })}
                />
              ))}
            </dl>
          </details>
        </>
      )}
      <p className="small muted">{t35('bf.hint')}</p>
    </StatPanel>
  );
}

/**
 * Story 24/35: the latest tape measurements, the shoulder-to-waist ratio and the change since the
 * first of each. Numbers only.
 */
function Measurements({ entries }: { entries: WeightEntry[] }) {
  const tape = entries.filter((e) => TAPE_FIELDS.some((f) => e[f.key] != null));
  const reads = entries.filter((e) => SCALE_FIELDS.some((f) => e[f.key] != null));
  const last = (k: TapeKey) => [...tape].reverse().find((e) => e[k] != null) ?? null;
  const first = (k: TapeKey) => tape.find((e) => e[k] != null) ?? null;
  /** Story 36: the scale's own readings, in their own units and with the same change-since line. */
  const scaleRow = (k: ScaleKey) => {
    const a = reads.find((e) => e[k] != null) ?? null;
    const b = [...reads].reverse().find((e) => e[k] != null) ?? null;
    if (!b) return null;
    const d = a && a !== b ? (b[k] ?? 0) - (a[k] ?? 0) : null;
    return (
      <StatRow
        key={k}
        label={SCALE_ROW_LABEL[k]()}
        value={`${fmtNum(b[k] ?? 0, 1)}${SCALE_UNIT[k]}${d !== null ? ` (${t24('body.change', { d: signed(d), date: fmtDate(a!.date) })})` : ''} · ${fmtDate(b.date)}`}
      />
    );
  };
  const row = (k: TapeKey) => {
    const a = first(k);
    const b = last(k);
    if (!b) return null;
    const d = a && a !== b ? (b[k] ?? 0) - (a[k] ?? 0) : null;
    return (
      <StatRow
        key={k}
        label={TAPE_ROW_LABEL[k]()}
        value={`${fmtNum(b[k] ?? 0, 1)} cm${d !== null ? ` (${t24('body.change', { d: signed(d), date: fmtDate(a!.date) })})` : ''} · ${fmtDate(b.date)}`}
      />
    );
  };
  const w = last('waistCm')?.waistCm;
  const sh = last('shoulderCm')?.shoulderCm;
  return (
    <StatPanel title={t24('body.measureTitle')}>
      {tape.length === 0 && reads.length === 0 ? (
        <p className="small muted">{t24('body.none')}</p>
      ) : (
        <dl className="pm-rows" data-testid="measurements">
          {TAPE_FIELDS.map((f) => row(f.key))}
          {SCALE_FIELDS.map((f) => scaleRow(f.key))}
          {w && sh ? <StatRow label={t24('body.ratio')} value={fmtNum(sh / w, 2)} /> : null}
        </dl>
      )}
      <p className="small muted">{t24('body.measureHint')}</p>
    </StatPanel>
  );
}

function WeightHistory({ entries, fmtW, unit }: { entries: WeightEntry[]; fmtW: (kg: number) => string; unit: string }) {
  const toast = useToast();
  const plans = useTargetPlans();
  const recent = [...entries].reverse().slice(0, 30);
  /**
   * Story 39 (G-B5): a deleted weigh-in that had moved the targets leaves them where it put them. The
   * numbers are his to keep or drop, so this offers the old ones back rather than changing them for him.
   * Plans are append-only, so putting them back means a new plan carrying the old numbers from today.
   */
  const [putBack, setPutBack] = useState<{ date: string; before: TargetPlan } | null>(null);
  const remove = async (date: string) => {
    const made = plans ? planStartedOn(plans, date) : null;
    const removed = await deleteWeight(date);
    if (removed) toast(t('progress.deleted', { date: fmtDate(date) }), { label: t('common.undo'), run: () => void restoreWeight(removed) });
    setPutBack(made ? { date, before: made.before } : null);
  };
  const restoreTargets = async () => {
    if (!putBack) return;
    const b = putBack.before;
    await addTargetPlan({
      effectiveFrom: todayYmd(),
      calories: b.calories,
      proteinG: b.proteinG,
      fatG: b.fatG,
      carbsG: b.carbsG,
      method: b.method,
      inputsSnapshot: b.inputsSnapshot,
      weekdayOverrides: b.weekdayOverrides,
    });
    setPutBack(null);
    toast(t('progress.targetsBack'));
  };
  return (
    <details className="pm-panel weight-history">
      <summary className="pm-panel-head">
        <span className="pm-panel-title">{t('progress.history')}</span>
      </summary>
      {/* Safety-adjacent and about his numbers, so plain text (D-020). */}
      {putBack && (
        <div className="stack-sm weight-confirm" role="status" data-testid="targets-back">
          <p>{t('progress.targetsMoved', { date: fmtDate(putBack.date), kcal: fmtNum(putBack.before.calories, 0) })}</p>
          <div className="row-wrap">
            <button type="button" className="btn btn-sm btn-primary" onClick={() => void restoreTargets()}>
              {t('progress.targetsBackYes')}
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setPutBack(null)}>
              {t('progress.targetsBackNo')}
            </button>
          </div>
        </div>
      )}
      <ul className="list">
        {recent.map((e) => (
          <li key={e.date} className="list-item">
            <span className="list-text">
              <span className="list-title">{fmtDate(e.date, 'weekday')}</span>
            </span>
            <span className="list-value num">
              {fmtW(e.weightKg)} {unit}
            </span>
            <button type="button" className="icon-btn" aria-label={t('progress.delete', { date: fmtDate(e.date) })} onClick={() => void remove(e.date)}>
              <Icon name="trash" />
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}

/**
 * OBS-3037F2: Philip's reaction to a weigh-in. Local math only (no AI): recalculates the targets
 * with the new weight and offers them through the same append-only plan path as Targets. The Gemini
 * follow-up is one tap away in Ask Philip, pre-filled, and only sent when the owner taps Send.
 */
function WeighInTake({
  plans,
  profile,
  entries,
  today,
  unit,
  toUnit,
  latestKg,
  onDone,
}: {
  plans: TargetPlan[];
  profile: Profile;
  entries: WeightEntry[];
  today: string;
  unit: string;
  toUnit: (kg: number) => number;
  latestKg: number;
  onDone: () => void;
}) {
  const { navigate, openSheet } = useUI();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const program = useTrainingProgram();
  // 0.12.3: with a cycle running, Philip re-plans everything (food, P/F/C, lift weights, cardio, days) for a yes/no each.
  const goal = useGoalState();
  const canReplan = !!goal?.cycle && !goal.cycle.endedEarly && !goal.cycleDone;
  const replan = () => {
    onDone();
    openSheet(goal?.open ? { kind: 'goal' } : { kind: 'goal', manual: true, autoAsk: !goal?.openManual });
  };
  const review = useMemo(() => reviewWeighIn(plans, profile, entries, today), [plans, profile, entries, today]);
  const r = review.refresh;
  const fmtW = (kg: number) => fmtNum(toUnit(kg), 1);
  // The take renders below the form: bring it into view so the reaction isn't missed.
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, []);

  // Story 27: a weigh-in renews the targets by itself, from today (append-only), with Undo. Same safety
  // rules as before: never a plan set by hand, never one the calculator flags for review, only a real change.
  const [auto, setAuto] = useState<{ from: TargetRefreshT['from']; to: TargetRefreshT['to']; why: TargetRefreshT['why']; prev: TargetPlan | null; undone: boolean } | null>(null);
  const applied = useRef(false);
  const apply = async (refresh: TargetRefreshT) => {
    setBusy(true);
    // Story 12 update: a plan with carb days keeps them, re-split on the new numbers.
    const prev = planForDate(plans, today);
    const carry = prev?.inputsSnapshot?.carbDays === true && program?.carbDays !== false;
    await addTargetPlan(refreshPlan(refresh, today, carry ? overridesFor(refresh.to, trainingDaysOrDefault(program?.trainingDays), refresh.inputs.sex, true, referenceWeightKg(refresh.inputs.weightKg, refresh.inputs.heightCm)) : null));
    setBusy(false);
    setAuto({ from: refresh.from, to: refresh.to, why: refresh.why, prev, undone: false });
  };
  useEffect(() => {
    if (applied.current || !r || review.progress.status === 'reached') return;
    applied.current = true;
    void apply(r);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the weigh-in just logged
  }, [r]);
  /** Undo: the plan before goes back on top, effective today (plans stay append-only). */
  const undo = async () => {
    if (!auto?.prev) return;
    const { id: _id, createdAt: _c, ...back } = auto.prev;
    void _id;
    void _c;
    /**
     * Story 39 (G-B1): the planned weight line carries over. The plan going back on top is effective
     * today, so without its own `lineStartKg`/`lineStartDate` the line restarted here at the old
     * weight -- undoing a refresh moved the line he was being measured against. A plan from Update
     * goals carries no line of its own, which is how this showed up.
     */
    const refreshed = planForDate(plans, today);
    const keptLine =
      back.inputsSnapshot?.lineStartKg != null
        ? null
        : refreshed?.inputsSnapshot?.lineStartKg != null
          ? { lineStartKg: refreshed.inputsSnapshot.lineStartKg, lineStartDate: refreshed.inputsSnapshot.lineStartDate }
          : null;
    await addTargetPlan({ ...back, effectiveFrom: today, ...(keptLine ? { inputsSnapshot: { ...back.inputsSnapshot, ...keptLine } } : {}) });
    setAuto({ ...auto, undone: true });
    toast(t27('weighIn.undone'));
  };
  const ask = () => {
    setAskDraft(t('weighIn.askQuestion', { weight: fmtW(latestKg), unit }));
    navigate('ask');
  };

  let line: string;
  if (auto && !auto.undone)
    line = t27('weighIn.auto', {
      fromKcal: fmtNum(auto.from.calories, 0),
      toKcal: fmtNum(auto.to.calories, 0),
      fromP: fmtNum(auto.from.proteinG, 0),
      toP: fmtNum(auto.to.proteinG, 0),
      // Story 39 (G-B10): the change says why it happened.
      why: t(`weighIn.why.${auto.why}`),
    });
  else if (auto?.undone) line = t('weighIn.kept');
  else if (review.progress.status === 'reached') line = t('weighIn.reached');
  else if (review.noPlan) line = t('weighIn.noPlan');
  else if (r)
    line = t('weighIn.refresh', {
      weight: fmtW(r.weightKg),
      unit,
      source: t(`weighIn.source.${r.weightSource}`),
      fromKcal: fmtNum(r.from.calories, 0),
      toKcal: fmtNum(r.to.calories, 0),
      fromP: fmtNum(r.from.proteinG, 0),
      toP: fmtNum(r.to.proteinG, 0),
      why: t(`weighIn.why.${r.why}`),
    });
  else if (review.needsReview) line = '';
  else if (review.unchecked) line = t('weighIn.unchecked');
  else line = t('weighIn.fits');

  return (
    <StatPanel title={t('weighIn.title')}>
      <div ref={ref} className="stack-sm weigh-in-take" role="status">
        {line && (
          <DialogBar speaker={t('coach.speaker')} portrait={<GymCharacter pose="point-up" scale={2} className="pm-dialog-portrait" />}>
            {line}
          </DialogBar>
        )}
        {/* Safety text stays plain (D-020). */}
        {review.needsReview && !r && review.progress.status !== 'reached' && <p className="banner banner-warning">{t('weighIn.review')}</p>}
        {canReplan && (
          <button type="button" className="btn btn-primary btn-block" onClick={replan}>
            <Icon name="sparkle" /> {tg('replan.weighIn')}
          </button>
        )}
        {auto && !auto.undone && (
          <>
            <p className="small num" data-testid="weighin-auto">
              {t('weighIn.newMacros', { kcal: fmtNum(auto.to.calories, 0), p: fmtNum(auto.to.proteinG, 0), f: fmtNum(auto.to.fatG, 0), c: fmtNum(auto.to.carbsG, 0) })}
            </p>
            {auto.prev && (
              <button type="button" className="btn btn-secondary btn-block" disabled={busy} onClick={() => void undo()}>
                {t27('weighIn.undo')}
              </button>
            )}
          </>
        )}
        {(review.noPlan || review.needsReview || review.progress.status === 'reached') && (
          <button type="button" className="btn btn-secondary btn-block" onClick={() => navigate('targets')}>
            {t('weighIn.toTargets')}
          </button>
        )}
        <p className="small muted">{t('weighIn.training')}</p>
        {profile.geminiKey && !canReplan && (
          <button type="button" className="btn btn-ghost btn-block" onClick={ask}>
            <Icon name="sparkle" /> {t('weighIn.ask')}
          </button>
        )}
      </div>
    </StatPanel>
  );
}
