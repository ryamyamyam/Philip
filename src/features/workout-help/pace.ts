/**
 * Story 32 (PB-5.8, D-055): his own pace. Philip's time model (`estimateSeconds`) is the same for everyone;
 * the last done set of each session (Story 23 `doneAt`) says how long he really takes. Pace = median of
 * (last done set − start) ÷ estimate over his last done sessions. Forgotten end times don't matter: the last
 * ticked set is the end.
 */
import type { WorkoutSession } from '../../db/types';
import { PB_FIT } from '../../lib/playbook/rules';

export interface Pace {
  /** Real minutes ÷ Philip's minutes (1 = the model is right; 1.5 = he takes half again as long). */
  factor: number;
  /** Sessions it was measured on (0 = not enough yet, factor 1). */
  sessions: number;
}

const median = (xs: readonly number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/** Real minutes from start to the last ticked set, or null when the log can't tell. */
export function lastSetMinutes(s: Pick<WorkoutSession, 'startedAt' | 'exercises'>): number | null {
  let last = 0;
  for (const e of s.exercises) for (const a of e.actual) if (a.done && typeof a.doneAt === 'number' && a.doneAt > last) last = a.doneAt;
  if (!last || !s.startedAt || last <= s.startedAt) return null;
  return (last - s.startedAt) / 60_000;
}

export function personalPace(sessions: readonly WorkoutSession[]): Pace {
  const ratios: number[] = [];
  const done = sessions.filter((s) => s.status === 'done' && s.estMinutes > 0).sort((a, b) => b.startedAt - a.startedAt);
  for (const s of done) {
    if (ratios.length >= PB_FIT.paceWindow) break;
    // A time-fitted session was planned short on purpose; its own estimate is still the right yardstick.
    const real = lastSetMinutes(s);
    if (real === null) continue;
    const r = real / s.estMinutes;
    // Outside 0.5–3 the log is broken (left open, ticked later), not slow.
    if (r >= 0.5 && r <= 3) ratios.push(r);
  }
  if (ratios.length < PB_FIT.paceMinSessions) return { factor: 1, sessions: 0 };
  const f = Math.min(PB_FIT.paceMax, Math.max(PB_FIT.paceMin, median(ratios)));
  return { factor: Math.round(f * 100) / 100, sessions: ratios.length };
}

/** Philip's minutes at his pace, rounded up to 5 (his own estimate unchanged until the pace is known). */
export const realMinutes = (estMinutes: number, pace: Pace): number => (pace.sessions ? Math.ceil((estMinutes * pace.factor) / 5) * 5 : estMinutes);
