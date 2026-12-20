/**
 * Story 9: reads everything Philip's brief needs from the database in one read transaction and
 * builds it. Kept apart from `lib/coach/brief.ts` so the builder stays pure and unit-tested.
 */
import { db, type PhilipDB } from './db';
import type { WorkoutSession } from './types';
import { META } from './repo';
import { t, type StringKey } from '../i18n';
import { addDays } from '../lib/date';
import { targetForDate } from '../lib/nutrition';
import { buildBrief, type BriefChatLine, type BriefFoodDay } from '../lib/coach/brief';

const exName = (id: string) => t(`exercise.${id}` as StringKey);

/**
 * Story 29 (D-052, item 17): the brief reads recent sessions only, through the indexes: the current cycle
 * and the two before it ([cycle+week+day]) plus anything dated in the last BRIEF_DAYS (own-menu sessions
 * are cycle 0). Every section of the brief already looks at the newest few, so the text is the same.
 */
export const BRIEF_CYCLES = 3;
export const BRIEF_DAYS = 84;

export async function recentSessions(database: PhilipDB, currentCycle: number, today: string): Promise<WorkoutSession[]> {
  const [byCycle, byDate] = await Promise.all([
    currentCycle >= 1
      ? database.workoutSessions
          .where('[cycle+week+day]')
          // Week and day are small whole numbers, so plain numeric bounds cover them (Dexie.maxKey is [[]]
          // where arrays are keys, which fake-indexeddb rejects inside a compound bound).
          .between([Math.max(1, currentCycle - (BRIEF_CYCLES - 1)), 0, 0], [currentCycle, 99, 99], true, true)
          .toArray()
      : Promise.resolve([]),
    database.workoutSessions.where('date').aboveOrEqual(addDays(today, -BRIEF_DAYS)).toArray(),
  ]);
  const byId = new Map<string, WorkoutSession>();
  for (const s of [...byCycle, ...byDate]) byId.set(s.id, s);
  return [...byId.values()];
}

/** `fullHistory` reads every session (the pre-Story 29 read; tests compare the two). */
export async function loadBrief(today: string, opts: { excludeSessionId?: string | null; excludeAsk?: boolean; fullHistory?: boolean } = {}, database: PhilipDB = db): Promise<string> {
  const tables = [database.profile, database.meta, database.weightEntries, database.foodEntries, database.targetPlans, database.trainingProgram, database.cycles, database.tmHistory, database.workoutSessions, database.coachNotes, database.coachMessages];
  return database.transaction('r', tables, async () => {
    const share = ((await database.meta.get(META.coachShareBody))?.value as boolean | undefined) !== false;
    const profile = await database.profile.get('me');
    // Story 26: 28 days of food, for measured maintenance (the food line still covers the last 7).
    const from = addDays(today, -27);
    const program = await database.trainingProgram.get('me');
    const [weights, foods, plans, cycles, tmHistory, sessions, notes, ask] = await Promise.all([
      share ? database.weightEntries.toArray() : Promise.resolve([]),
      share ? database.foodEntries.where('date').between(from, today, true, true).toArray() : Promise.resolve([]),
      share ? database.targetPlans.toArray() : Promise.resolve([]),
      database.cycles.toArray(),
      database.tmHistory.toArray(),
      opts.fullHistory ? database.workoutSessions.toArray() : recentSessions(database, program?.currentCycle ?? 0, today),
      database.coachNotes.toArray(),
      opts.excludeAsk ? Promise.resolve([]) : database.coachMessages.orderBy('at').reverse().limit(12).toArray(),
    ]);
    const byDay = new Map<string, BriefFoodDay>();
    for (const f of foods) {
      const d = byDay.get(f.date) ?? { date: f.date, calories: 0, proteinG: 0, fatG: 0, carbsG: 0, items: 0 };
      d.calories += f.calories;
      d.proteinG += f.proteinG;
      // Story 31 (OBS-466B8D): today's fat, carbs and entries too, so Philip can read today's intake.
      d.fatG = (d.fatG ?? 0) + f.fatG;
      d.carbsG = (d.carbsG ?? 0) + f.carbsG;
      d.items = (d.items ?? 0) + 1;
      byDay.set(f.date, d);
    }
    const chat: BriefChatLine[] = [
      ...ask.map((m) => ({ from: m.from, text: m.text, at: m.at, where: 'Ask' })),
      ...sessions.filter((s) => s.id !== opts.excludeSessionId).flatMap((s) => (s.coach?.messages ?? []).map((m) => ({ from: m.from, text: m.text, at: m.at, where: `workout ${s.date}` }))),
    ];
    return buildBrief({
      today,
      profile:
        share && profile
          ? {
              sex: profile.sex,
              birthDate: profile.birthDate,
              heightCm: profile.heightCm,
              bodyFatPct: profile.bodyFatPct,
              targetWeightKg: profile.targetWeightKg,
              targetBodyFatPct: profile.targetBodyFatPct,
            }
          : null,
      weights,
      food: share ? { days: [...byDay.values()], target: targetForDate(plans, today, program ? { today, trainingDays: program.trainingDays ?? null, weekDays: program.weekDays ?? null, sessions } : null) } : null,
      currentCycle: program?.currentCycle ?? 0,
      cycles,
      tmHistory,
      sessions,
      notes,
      chat,
      excludeSessionId: opts.excludeSessionId ?? null,
      name: exName,
      focus: program?.focus ?? null,
      unit: program?.weightUnit ?? 'kg',
    });
  });
}
