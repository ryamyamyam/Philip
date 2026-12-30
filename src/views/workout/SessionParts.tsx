/**
 * Story 23 (D-046), workout side: the gym chip, "When did you leave?", the end-time field, the machine
 * picker and the calibration line (PB-8.6). Its own lazy chunk (D-042 size budget): the session screen
 * loads it only when one of these shows.
 */
import { useEffect, useRef, useState } from 'react';
import type { Machine, SessionExercise, TrainingProgram, WorkoutSession } from '../../db/types';
import { addMachine, forgetMachineChoice, machinePhoto, setCurrentGym, pickMachine } from '../../db/gymRepo';
export { setMachineRatio } from '../../db/gymRepo';
import { t23 } from '../../i18n/s23';
import { clockOf, endFromClock, machinesFor, suggestedEnd } from '../../lib/training/machineCalc';
// The session screen calls these through this chunk (D-030: the workout chunk stays under 30 KB).
export { feelerFrom, offMachine, onMachine } from '../../lib/training/machineCalc';

const clock = (ms: number) => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(ms);

/** Today's gym. Changing it here also makes it the default for the next workout. */
export function GymChip({ program, session, onChange }: { program: TrainingProgram; session: WorkoutSession; onChange: (gymId: string) => void }) {
  const gyms = program.gyms ?? [];
  if (!gyms.length) return null;
  return (
    <label className="field gym-chip">
      <span className="field-label">{t23('gym.pick')}</span>
      <select
        className="input"
        data-testid="gym-chip"
        value={session.gymId ?? ''}
        onChange={(e) => {
          if (!e.target.value) return;
          onChange(e.target.value);
          void setCurrentGym(e.target.value);
        }}
      >
        {!session.gymId && <option value="">{t23('gym.usual')}</option>}
        {gyms.map((g) => (
          <option key={g.id} value={g.id}>
            {g.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** A clock-time field for the end of the workout, checked against the start and now. */
export function EndTimeField({ session, value, onChange, label }: { session: WorkoutSession; value: number; onChange: (ms: number | null) => void; label?: string }) {
  const [text, setText] = useState(clockOf(value));
  const [bad, setBad] = useState(false);
  return (
    <label className="field">
      <span className="field-label">{label ?? t23('leave.time')}</span>
      <input
        className="input num"
        type="time"
        data-testid="end-time"
        value={text}
        aria-invalid={bad || undefined}
        onChange={(e) => {
          setText(e.target.value);
          const ms = endFromClock(e.target.value, session.startedAt);
          const ok = ms !== null && ms <= Date.now() + 60_000;
          setBad(!ok);
          onChange(ok ? ms : null);
        }}
      />
      {bad && (
        <span className="small" role="alert">
          {t23('leave.bad', { start: clock(session.startedAt) })}
        </span>
      )}
    </label>
  );
}

/** "Still at the gym?" after 2.5 h: leave at the suggested time, pick a time, or stay. */
export function LeaveAsk({ session, onLeft, onStay }: { session: WorkoutSession; onLeft: (ms: number) => void; onStay: () => void }) {
  const suggested = suggestedEnd(session, Date.now());
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<number | null>(suggested);
  return (
    <section className="card stack-sm leave-ask" role="status" data-testid="leave-ask">
      <p className="pm-dialog-text">{t23('leave.ask', { start: clock(session.startedAt) })}</p>
      {picking ? (
        <>
          <EndTimeField session={session} value={suggested} onChange={setPicked} />
          <button type="button" className="btn btn-primary btn-block" disabled={picked === null} onClick={() => picked !== null && onLeft(picked)}>
            {t23('leave.left', { time: picked !== null ? clock(picked) : '' })}
          </button>
        </>
      ) : (
        <div className="row-wrap">
          <button type="button" className="btn btn-sm btn-primary" onClick={() => onLeft(suggested)}>
            {t23('leave.left', { time: clock(suggested) })}
          </button>
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => setPicking(true)}>
            {t23('leave.pick')}
          </button>
        </div>
      )}
      <button type="button" className="btn btn-sm btn-ghost" onClick={onStay}>
        {t23('leave.stay')}
      </button>
    </section>
  );
}

/** Finish check: when the workout ended (suggested after a long session, his own time when fixing a log). */
export function FinishTime({ session, initial, onChange }: { session: WorkoutSession; initial: number | null; onChange: (ms: number | null) => void }) {
  const [start] = useState(() => initial ?? suggestedEnd(session, Date.now()));
  // The shown time is the answer unless he changes it.
  useEffect(() => onChange(start), [start]); // onChange is stable enough: the parent only stores it
  return (
    <section className="card stack-sm" data-testid="finish-time">
      <h2>{t23(session.editing ? 'end.edit' : 'leave.title')}</h2>
      {!session.editing && <p className="small muted">{t23('leave.hint')}</p>}
      <EndTimeField session={session} value={start} onChange={onChange} label={t23('leave.time')} />
    </section>
  );
}

function Photo({ id }: { id: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void machinePhoto(id).then((p) => live && setSrc(p));
    return () => {
      live = false;
    };
  }, [id]);
  return src ? <img className="machine-photo" src={src} alt="" /> : <span className="machine-photo is-empty" aria-hidden="true" />;
}

const pct = (r: number) => Math.round(r * 100);

/** A machine photo, shrunk to 480 px on the long side as a JPEG data URL (~30–60 KB). */
async function shrink(f: Blob): Promise<string> {
  const url = URL.createObjectURL(f);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 480 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.7);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function MachineButton({ m, exerciseId, current, onPick }: { m: Machine; exerciseId: string; current: boolean; onPick: (m: Machine) => void }) {
  const r = m.ratios[exerciseId];
  return (
    <button type="button" className="btn btn-secondary machine-card" aria-pressed={current} onClick={() => onPick(m)}>
      {m.photo ? <Photo id={m.id} /> : null}
      <span>
        {m.name}
        {r ? <span className="small muted num"> · {t23('m.calibrated')} {pct(r)}%</span> : null}
      </span>
    </button>
  );
}

/**
 * Different machine: his usual one, machines for this exercise here, same-model machines from other
 * gyms, or a new one (photo and/or name). `onPicked` gets the machine (null = usual) and its saved ratio.
 */
export function MachinePicker({
  program,
  ex,
  gymId,
  onPicked,
  onClose,
}: {
  program: TrainingProgram;
  ex: SessionExercise;
  gymId: string | null;
  onPicked: (machine: Machine | null, ratio: number | null) => void;
  onClose: () => void;
}) {
  const { here, elsewhere } = machinesFor(program.machines, gymId, ex.exerciseId);
  // Machines he named for other exercises can stand in too (e.g. the leg press for calf raises).
  const other = (program.machines ?? []).filter((m) => !m.exerciseIds.includes(ex.exerciseId) && (!gymId || m.gymIds.includes(gymId)));
  const [adding, setAdding] = useState(here.length + elsewhere.length === 0);
  const [name, setName] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoErr, setPhotoErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  /**
   * 0.40.6: bring the picker into view when it opens.
   *
   * The card scrolled only for Story 22's swap nudge (`ExerciseCard`: `swapNudge && swapOpen`), and
   * "Different machine" carries no nudge, so opening it from the Story 40 More row left the picker
   * below the fold. Scrolling belongs to the picker opening, not to the route that opened it, so it
   * lives here and covers every path into it.
   */
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, []);
  const pick = async (m: Machine) => {
    const used = await pickMachine(m.id, gymId, ex.exerciseId);
    onPicked(used ?? m, (used ?? m).ratios[ex.exerciseId] ?? null);
  };
  const usual = async () => {
    await forgetMachineChoice(gymId, ex.exerciseId);
    onPicked(null, null);
  };
  const save = async () => {
    setBusy(true);
    try {
      const m = await addMachine({ name, gymId, exerciseId: ex.exerciseId, photo });
      await pick(m);
    } finally {
      setBusy(false);
    }
  };
  const readPhoto = async (f: File | undefined) => {
    if (!f) return;
    setPhotoErr(false);
    try {
      setPhoto(await shrink(f));
    } catch {
      setPhotoErr(true);
    }
  };
  return (
    <div ref={box} className="ex-swap machine-picker" role="group" aria-label={t23('m.title')} data-testid="machine-picker">
      <p className="small">{t23('m.title')}</p>
      <button type="button" className="btn btn-sm btn-secondary" aria-pressed={!ex.machineId && !ex.otherMachine} onClick={() => void usual()}>
        {t23('m.usual')}
      </button>
      {here.length > 0 && <p className="small muted">{t23('m.here')}</p>}
      {here.map((m) => (
        <MachineButton key={m.id} m={m} exerciseId={ex.exerciseId} current={ex.machineId === m.id} onPick={(x) => void pick(x)} />
      ))}
      {elsewhere.length + other.length > 0 && <p className="small muted">{t23('m.elsewhere')}</p>}
      {[...elsewhere, ...other].map((m) => (
        <MachineButton key={m.id} m={m} exerciseId={ex.exerciseId} current={ex.machineId === m.id} onPick={(x) => void pick(x)} />
      ))}
      {adding ? (
        <div className="stack-sm">
          <p className="small">{t23('m.new.hint')}</p>
          {photo && <img className="machine-photo" src={photo} alt="" />}
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => void readPhoto(e.target.files?.[0])} />
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => file.current?.click()}>
            {t23(photo ? 'm.photoRetake' : 'm.photo')}
          </button>
          {photoErr && (
            <p className="small" role="alert">
              {t23('m.photoFail')}
            </p>
          )}
          <label className="field">
            <span className="field-label">{t23('m.name')}</span>
            <input className="input" value={name} maxLength={60} data-testid="machine-name" onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="row-wrap">
            <button type="button" className="btn btn-sm btn-primary" disabled={busy || (!name.trim() && !photo)} onClick={() => void save()}>
              {t23('m.save')}
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={onClose}>
              {t23('m.cancel')}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-sm btn-secondary" onClick={() => setAdding(true)}>
          {t23('m.new')}
        </button>
      )}
    </div>
  );
}

/**
 * Under an exercise on another machine: what Philip is doing with its numbers (PB-8.6). Or, at a gym
 * where he used another machine last time, a one-tap "Use it again".
 */
export function MachineLine({ ex, program, justCalibrated, lastHere, onUseLast }: { ex: SessionExercise; program: TrainingProgram; justCalibrated: boolean; lastHere?: Machine | null; onUseLast?: () => void }) {
  if (!ex.machineId) {
    if (!lastHere || !onUseLast) return null;
    return (
      <div className="ex-corrected" role="note" data-testid="machine-last">
        <p className="small">{t23('m.last', { name: lastHere.name })}</p>
        <button type="button" className="btn btn-sm btn-secondary" onClick={onUseLast}>
          {t23('m.lastUse')}
        </button>
      </div>
    );
  }
  const m = program.machines?.find((x) => x.id === ex.machineId);
  const r = ex.machineRatio;
  return (
    <div className="ex-corrected" role="note" data-testid="machine-line">
      {m && <p className="small">{t23('cal.on', { name: m.name })}</p>}
      <p className="small">
        {r === undefined
          ? t23('cal.first', { rir: Math.max(1, ex.prescription.find((p) => p.kind !== 'warmup')?.rir ?? 2) })
          : justCalibrated
            ? t23('cal.done', { pct: pct(r) })
            : t23('cal.known', { pct: pct(r) })}
      </p>
      <p className="small muted">{t23(r === undefined ? 'cal.notYet' : 'cal.counts')}</p>
    </div>
  );
}
