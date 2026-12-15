/** Story 28 (D-051): reads what an insight needs in one read transaction (lazy, with the panel). */
import { db } from '../../db/db';
import { META } from '../../db/repo';
import type { YMD } from '../../db/types';
import { addDays, daysBetween } from '../../lib/date';
import { goalSpan } from '../../lib/goal/todayLine';
import { targetForDate } from '../../lib/nutrition';
import { trainingDaysOrDefault } from '../../lib/training/schedule';
import { computeInsight, LONG_MAX_DAYS, type DayFood, type Insight, type Period } from './insights';

export interface Loaded {
  insight: Insight;
  /** What may go to Gemini: food and weight left out when he turned off sharing body data. */
  forPrompt: Insight;
}

export async function loadInsight(period: Period, today: YMD): Promise<Loaded> {
  const tables = [db.meta, db.foodEntries, db.targetPlans, db.weightEntries, db.workoutSessions, db.trainingProgram, db.cycles];
  return db.transaction('r', tables, async () => {
    const share = ((await db.meta.get(META.coachShareBody))?.value as boolean | undefined) !== false;
    const from = addDays(today, -(LONG_MAX_DAYS - 1));
    const [foods, plans, weights, sessions, program, cycles] = await Promise.all([
      db.foodEntries.where('date').between(from, today, true, true).toArray(),
      db.targetPlans.toArray(),
      db.weightEntries.toArray(),
      db.workoutSessions.toArray(),
      db.trainingProgram.get('me'),
      db.cycles.toArray(),
    ]);
    const byDay = new Map<string, DayFood>();
    for (const f of foods) {
      const d = byDay.get(f.date) ?? { date: f.date, calories: 0, proteinG: 0 };
      d.calories += f.calories;
      d.proteinG += f.proteinG;
      byDay.set(f.date, d);
    }
    const cycle = program ? (cycles.find((c) => c.index === program.currentCycle) ?? null) : null;
    const span = cycle ? goalSpan(cycle) : null;
    const weeks = span ? daysBetween(span.start, span.end) / 7 : 0;
    const gym = program ? { today, trainingDays: program.trainingDays ?? null, weekDays: program.weekDays ?? null, sessions: sessions.map((s) => ({ date: s.date, status: s.status })) } : null;
    const insight = computeInsight({
      period,
      today,
      goalStart: span?.start ?? null,
      foods: [...byDay.values()],
      target: (d) => {
        const m = targetForDate(plans, d, gym);
        return m ? { calories: m.calories, proteinG: m.proteinG } : null;
      },
      sessions,
      weights,
      trainingDays: trainingDaysOrDefault(program?.trainingDays),
      goalKgPerWeek: span && weeks > 0 ? (span.endKg - span.startKg) / weeks : null,
    });
    return { insight, forPrompt: share ? insight : { ...insight, food: null, weight: null } };
  });
}
