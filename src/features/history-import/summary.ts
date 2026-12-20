/** Story 32 (D-055): numbers from the imported history (preview, Progress › Past training, Philip's brief). */
import type { ImportedHistory } from '../../db/types';
import { LIFTS, type LiftId } from '../../lib/training/program';

/** Epley, sets of 1–10 reps only (above that the estimate drifts; PB-8.1 uses the same formula). */
export const e1rmOf = (kg: number, reps: number): number | null => (reps < 1 || reps > 10 ? null : reps === 1 ? kg : kg * (1 + reps / 30));

export interface HistorySummary {
  sessions: number;
  sets: number;
  from: string | null;
  to: string | null;
  /** Names that didn't match a Philip exercise (kept by name), most sets first. */
  unmapped: { name: string; sets: number }[];
  /** Per Big 4 lift: the best estimate per year from his sets, and his tested PRs. */
  lifts: Record<LiftId, { years: { year: string; kg: number }[]; tested: { date: string; kg: number; note?: string }[] }>;
  /** Sessions per week over the whole range. */
  perWeek: number;
}

export function summarize(h: ImportedHistory): HistorySummary {
  let sets = 0;
  const unmapped = new Map<string, number>();
  const best: Record<LiftId, Map<string, number>> = { squat: new Map(), bench: new Map(), rdl: new Map(), ohp: new Map() };
  for (const s of h.sessions) {
    for (const e of s.exercises) {
      sets += e.sets.length;
      if (!e.exerciseId) unmapped.set(e.name, (unmapped.get(e.name) ?? 0) + e.sets.length);
      if (!e.lift) continue;
      const y = s.date.slice(0, 4);
      for (const [kg, reps] of e.sets) {
        const v = e1rmOf(kg, reps);
        if (v !== null && v > (best[e.lift].get(y) ?? 0)) best[e.lift].set(y, v);
      }
    }
  }
  const from = h.sessions[0]?.date ?? null;
  const to = h.sessions[h.sessions.length - 1]?.date ?? null;
  const days = from && to ? (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1 : 0;
  return {
    sessions: h.sessions.length,
    sets,
    from,
    to,
    unmapped: [...unmapped.entries()].map(([name, n]) => ({ name, sets: n })).sort((a, b) => b.sets - a.sets),
    lifts: Object.fromEntries(
      LIFTS.map((l) => [
        l,
        {
          years: [...best[l].entries()].sort(([a], [b]) => a.localeCompare(b)).map(([year, kg]) => ({ year, kg: Math.round(kg * 2) / 2 })),
          tested: h.prs.filter((p) => p.lift === l).map((p) => ({ date: p.date, kg: p.kg, ...(p.note ? { note: p.note } : {}) })),
        },
      ]),
    ) as HistorySummary['lifts'],
    perWeek: days > 0 ? Math.round((h.sessions.length / (days / 7)) * 10) / 10 : 0,
  };
}
