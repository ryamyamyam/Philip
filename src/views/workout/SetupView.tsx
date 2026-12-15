import { useState } from 'react';
import { DialogBar } from '../../components/DialogBar';
import { GymCharacter } from '../../components/GymCharacter';
import { useToast } from '../../components/Toast';
import { setUpTraining } from '../../db/repo';
import { t, type StringKey } from '../../i18n';
import { parseDecimal } from '../../lib/numbers';
import { barKgFrom, BAR_KG, defaultBarIn, defaultUnit, KG_PLATES, LB_PLATES, toUnit, type PlateUnit } from '../../lib/training/plates';
import { defaultDaysFor } from '../../lib/training/schedule';
import { AVAILABILITY_RULES } from '../../lib/training/availability';
import { SESSION_BUDGET_MIN } from '../../lib/training/session';
import { CARDIO_MINUTES } from '../../lib/training/cardio';
import { tg } from '../../i18n/goal';
import { LIFTS, type LiftId } from '../../lib/training/program';
import { tmFromOneRmKg, tmFromSet, type TmEstimate } from '../../lib/training/setupEstimate';
import { fmtIn, fromDisplay } from './units';
import '../../i18n/lazyEn';

const LIFT_KEY: Record<LiftId, StringKey> = { squat: 'exercise.squat', bench: 'exercise.bench', rdl: 'exercise.rdl', ohp: 'exercise.ohp' };

interface Row {
  mode: '1rm' | 'set';
  weight: string;
  reps: string;
}

function estimate(row: Row, unit: PlateUnit): TmEstimate | null {
  const w = parseDecimal(row.weight);
  if (w === null || !Number.isFinite(w) || w <= 0) return null;
  const kg = fromDisplay(w, unit);
  if (row.mode === '1rm') return tmFromOneRmKg(kg);
  const reps = parseDecimal(row.reps);
  return reps === null ? null : tmFromSet(kg, reps);
}

/**
 * Training setup (Story 5 §4.1, T-013): a known 1RM or a recent hard set per lift (kg or lb), shown
 * as e1RM and training max; a blank lift is calibrated in its first session. Bar and plates too.
 * Nothing is seeded: every number comes from the owner.
 */
export function SetupView() {
  const toast = useToast();
  // Story 29 (D-052, item 5): both switches start from one default (lb in US English, else kg), and the
  // bar is typed in the plate unit (45 lb or 20 kg).
  const [unit, setUnit] = useState<PlateUnit>(defaultUnit);
  const [plateUnit, setPlateUnitRaw] = useState<PlateUnit>(defaultUnit);
  const [barIn, setBarIn] = useState(() => String(defaultBarIn(defaultUnit())));
  const setPlateUnit = (u: PlateUnit) => {
    // The standard bar follows the switch; a number he typed is converted.
    const v = parseDecimal(barIn);
    if (v === defaultBarIn(plateUnit) || v === null) setBarIn(String(defaultBarIn(u)));
    else setBarIn(String(Math.round(toUnit(barKgFrom(v, plateUnit) ?? v, u) * 10) / 10));
    setPlateUnitRaw(u);
  };
  // Story 29 (D-052, item 9): days a week and lifting minutes, saved with the program.
  const [days, setDays] = useState(4);
  const [strength, setStrength] = useState<number>(SESSION_BUDGET_MIN);
  const [cardio, setCardio] = useState(() => Math.max(CARDIO_MINUTES.maintain, AVAILABILITY_RULES.cardioMin.min));
  const [rows, setRows] = useState<Record<LiftId, Row>>({
    squat: { mode: '1rm', weight: '', reps: '' },
    bench: { mode: '1rm', weight: '', reps: '' },
    rdl: { mode: '1rm', weight: '', reps: '' },
    ohp: { mode: '1rm', weight: '', reps: '' },
  });
  const [saving, setSaving] = useState(false);
  const set = (lift: LiftId, patch: Partial<Row>) => setRows((r) => ({ ...r, [lift]: { ...r[lift], ...patch } }));
  const bar = barKgFrom(parseDecimal(barIn), plateUnit);
  const barOk = bar !== null;
  const ests = Object.fromEntries(LIFTS.map((l) => [l, estimate(rows[l], unit)])) as Record<LiftId, ReturnType<typeof estimate>>;
  const anyBad = LIFTS.some((l) => rows[l].weight.trim() !== '' && ests[l] === null);

  const save = async () => {
    if (bar === null || anyBad) return;
    setSaving(true);
    const tms: Partial<Record<LiftId, number>> = {};
    for (const l of LIFTS) {
      const e = ests[l];
      if (e) tms[l] = e.tm;
    }
    await setUpTraining({
      bar: { barKg: bar, plateUnit, plates: [...(plateUnit === 'lb' ? LB_PLATES : KG_PLATES)] },
      weightUnit: plateUnit,
      tms,
      time: { days: defaultDaysFor(days), strengthMin: strength, cardioMin: cardio },
    });
    toast(t('setup.saved'));
  };

  return (
    <div className="stack workout-setup">
      <DialogBar speaker={t('coach.speaker')} portrait={<GymCharacter pose="cross-smug" framing="bust" scale={2} className="pm-dialog-portrait" />}>
        {t('setup.intro')}
      </DialogBar>

      <section className="card stack-sm" aria-labelledby="setup-lifts">
        <div className="setup-head">
          <h2 id="setup-lifts">{t('setup.lifts')}</h2>
          <UnitSwitch value={unit} onChange={setUnit} label={t('setup.entryUnit')} />
        </div>
        <p className="small muted">{t('setup.liftsHint')}</p>
        {LIFTS.map((l) => {
          const r = rows[l];
          const e = ests[l];
          const bad = r.weight.trim() !== '' && e === null;
          return (
            <fieldset key={l} className="setup-lift">
              <legend>{t(LIFT_KEY[l])}</legend>
              <div className="segmented" role="radiogroup" aria-label={t('setup.mode')}>
                {(['1rm', 'set'] as const).map((m) => (
                  <button key={m} type="button" role="radio" aria-checked={r.mode === m} onClick={() => set(l, { mode: m })}>
                    {t(m === '1rm' ? 'setup.mode1rm' : 'setup.modeSet')}
                  </button>
                ))}
              </div>
              <div className="setup-inputs">
                <label className="field">
                  <span className="field-label">{t(unit === 'kg' ? 'setup.weightKg' : 'setup.weightLb')}</span>
                  <input className="input num" inputMode="decimal" value={r.weight} aria-invalid={bad || undefined} onChange={(ev) => set(l, { weight: ev.target.value })} />
                </label>
                {r.mode === 'set' && (
                  <label className="field">
                    <span className="field-label">{t('setup.reps')}</span>
                    <input className="input num" inputMode="numeric" value={r.reps} aria-invalid={bad || undefined} onChange={(ev) => set(l, { reps: ev.target.value })} />
                  </label>
                )}
              </div>
              <p className="small setup-result num" aria-live="polite">
                {e
                  ? t('setup.result', { oneRm: fmtIn(e.oneRm, unit), tm: fmtIn(e.tm, unit) })
                  : bad
                    ? t('setup.invalid')
                    : t('setup.blank')}
              </p>
              {e?.rough && <p className="small warn-text">{t('setup.rough')}</p>}
            </fieldset>
          );
        })}
      </section>

      <section className="card stack-sm" aria-labelledby="setup-bar">
        <h2 id="setup-bar">{t('setup.bar')}</h2>
        <div className="setup-head">
          <span className="field-label">{t('setup.plates')}</span>
          <UnitSwitch value={plateUnit} onChange={setPlateUnit} label={t('setup.plates')} />
        </div>
        <p className="small muted num">{(plateUnit === 'lb' ? LB_PLATES : KG_PLATES).join(' · ')} {plateUnit}</p>
        <BarField value={barIn} unit={plateUnit} ok={barOk} onChange={setBarIn} />
      </section>

      <section className="card stack-sm" aria-labelledby="time-h">
        <h2 id="time-h">{tg('time.title')}</h2>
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
          <MinutesSelect label={tg('time.strength')} value={strength} rule={AVAILABILITY_RULES.strengthMin} onChange={setStrength} />
          <MinutesSelect label={tg('time.cardio')} value={cardio} rule={AVAILABILITY_RULES.cardioMin} onChange={setCardio} />
        </div>
      </section>

      <button type="button" className="btn btn-primary btn-block" disabled={saving || !barOk || anyBad} onClick={() => void save()}>
        {t('setup.save')}
      </button>
    </div>
  );
}

/** Story 29 (D-052, item 5): the empty bar in the plate unit, with a field error (also in Settings › Training). */
export function BarField({ value, unit, ok, onChange }: { value: string; unit: PlateUnit; ok: boolean; onChange: (v: string) => void }) {
  const errId = `bar-err-${unit}`;
  const lo = Math.ceil(toUnit(BAR_KG.min, unit));
  const hi = Math.floor(toUnit(BAR_KG.max, unit));
  return (
    <label className="field">
      <span className="field-label">{t('setup.barIn', { unit })}</span>
      <input className="input num" inputMode="decimal" value={value} aria-invalid={!ok || undefined} aria-describedby={ok ? undefined : errId} onChange={(e) => onChange(e.target.value)} />
      {!ok && (
        <span id={errId} className="field-error" role="alert">
          {t('setup.barError', { min: lo, max: hi, unit })}
        </span>
      )}
    </label>
  );
}

function MinutesSelect({ label, value, rule, onChange }: { label: string; value: number; rule: { min: number; max: number; step: number }; onChange: (n: number) => void }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <select className="input num" value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {Array.from({ length: (rule.max - rule.min) / rule.step + 1 }, (_, i) => rule.min + i * rule.step).map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
    </label>
  );
}

export function UnitSwitch({ value, onChange, label }: { value: PlateUnit; onChange: (u: PlateUnit) => void; label: string }) {
  return (
    <div className="segmented segmented-sm" role="radiogroup" aria-label={label}>
      {(['kg', 'lb'] as const).map((u) => (
        <button key={u} type="button" role="radio" aria-checked={value === u} onClick={() => onChange(u)}>
          {u}
        </button>
      ))}
    </div>
  );
}
