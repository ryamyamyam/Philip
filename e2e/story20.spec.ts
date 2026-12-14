import { expect, test, type Page } from '@playwright/test';
import { fresh, noHorizontalScroll, openSettings, tab } from './helpers';
import { buildSession } from '../src/lib/training/session';
import { createSession } from '../src/lib/training/sessionLog';
import type { WorkoutSession } from '../src/db/types';

/**
 * Story 20 (D-043) at 393×793, the clock on Tue 1 Dec 2026: the owner's case (off 17–26 Nov, back for
 * four workouts, telling Philip only now with the deload next), the PB-9.2 deload question, and the
 * Focus preview (PB-4.9). Test data only.
 */
const main = (page: Page) => page.getByRole('main');
test.use({ serviceWorkers: 'block', viewport: { width: 393, height: 793 } });

const TMS = { squat: 135, bench: 90, rdl: 103.5, ohp: 45 };
const ms = (ymd: string) => new Date(`${ymd}T12:00:00`).getTime();

function done(date: string, week: 1 | 2 | 3 | 4, day: 1 | 2 | 3 | 4): WorkoutSession {
  const s = createSession(buildSession({ cycle: 1, week, day, phase: 'gain', tms: TMS, weightUnit: 'kg' }), `s-${date}`, date, ms(date));
  return {
    ...s,
    status: 'done',
    finishedAt: ms(date) + 3_000_000,
    reviewed: true,
    exercises: s.exercises.map((e) => ({ ...e, actual: e.actual.map((a) => {
      const p = e.prescription.find((x) => x.order === a.order)!;
      return { ...a, kg: p.kg, reps: p.kind === 'amrap' ? p.repMin + 1 : (p.targetReps ?? p.repMin), done: true };
    }) })),
  };
}

const LOG = [
  done('2026-11-02', 1, 1), done('2026-11-03', 1, 2), done('2026-11-05', 1, 3), done('2026-11-06', 1, 4),
  done('2026-11-09', 2, 1), done('2026-11-10', 2, 2), done('2026-11-12', 2, 3), done('2026-11-16', 2, 4),
  done('2026-11-27', 3, 1), done('2026-11-28', 3, 2), done('2026-11-29', 3, 3), done('2026-11-30', 3, 4),
];

async function seed(page: Page, stores: Record<string, unknown[]>) {
  await page.evaluate(async (stores) => {
    const db: IDBDatabase = await new Promise((res, rej) => {
      const r = indexedDB.open('philip');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const tx = db.transaction(Object.keys(stores), 'readwrite');
    for (const [name, rows] of Object.entries(stores)) for (const row of rows) tx.objectStore(name).put(row);
    await new Promise((res, rej) => {
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
    db.close();
  }, stores);
}

async function setUp(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-01T10:00:00'));
  await fresh(page, { at: 'home' });
  await seed(page, {
    trainingProgram: [{ id: 'me', startedAt: ms('2026-11-02'), bar: { barKg: 20, plateUnit: 'kg', plates: [25, 20, 15, 10, 5, 2.5, 1.25] }, weightUnit: 'kg', unavailableEquipment: [], currentCycle: 1, trainingDays: [1, 2, 4, 5], createdAt: ms('2026-11-02'), updatedAt: ms('2026-11-02') }],
    // Story 27 (PB-9.1 at 2 days): he already said No to the short gap of Nov 13–15; this file is about the long one.
    cycles: [{ index: 1, block: 'A', startedAt: new Date('2026-11-02T08:00:00').getTime(), phase: 'gain', tms: TMS, goal: { startWeightKg: 73, startBfPct: 15, endWeightKg: 74, weeklyRatePct: 0.3, bfLinePct: 16, source: 'philip', targetPlanId: null, deadline: '2026-12-06' }, breakAskDismissedAll: ['2026-11-13'] }],
    tmHistory: (['squat', 'bench', 'rdl', 'ohp'] as const).map((lift, i) => ({ id: i + 1, lift, tmKg: TMS[lift], effectiveCycle: 1, reason: 'setup', createdAt: ms('2026-11-02') })),
    workoutSessions: LOG,
    // On the goal's line (no off-track sheet in the way).
    weightEntries: [0, 2, 4].map((d, i) => ({ date: `2026-11-${String(30 - d).padStart(2, '0')}`, weightKg: [73.9, 73.85, 73.8][i], createdAt: 1, updatedAt: 1 })),
    meta: [{ key: 'lastBackupAt', value: Date.now() }],
  });
  await page.reload();
}

async function openWorkout(page: Page) {
  await tab(page, 'Home').click();
  await main(page).getByRole('button', { name: /^Workout/ }).click();
  await expect(page.getByRole('heading', { name: 'Workout', level: 1 })).toBeVisible();
}

test('Story 20 §2: Philip asks about the past gap; already back → no lighter week, shift only; then the deload question', async ({ page }) => {
  await setUp(page);
  await openWorkout(page);
  const ask = page.getByTestId('away-prompt');
  await expect(ask).toContainText(/Looks like you were off .*17 to .*26\. Were you away\?/);
  await ask.getByRole('button', { name: 'Yes, I was away' }).click();
  const panel = page.getByTestId('time-away');
  await expect(panel.getByLabel('From')).toHaveValue('2026-11-17');
  await expect(panel.getByLabel('To')).toHaveValue('2026-11-26');
  await expect(panel.getByTestId('away-back')).toContainText('4 workouts done since you came back, so no lighter week is needed.');
  await expect(panel.getByRole('radio', { name: /Keep my dates/ })).toHaveCount(0);
  await expect(panel.getByRole('radiogroup', { name: 'While away' })).toHaveCount(0);
  await panel.getByRole('button', { name: 'Yes, confirm' }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.getByTestId('away-prompt')).toHaveCount(0);
  // PB-9.2: the 10 days off count as the deload.
  await expect(page.getByTestId('deload-ask')).toContainText('Skip the deload. Your time off already did its job.');
  await noHorizontalScroll(page);
});

test('Story 20 §2: Tell Philip about a gap (Cycle plan) opens Time away with the dates filled in', async ({ page }) => {
  await setUp(page);
  await openWorkout(page);
  // "No" to the prompt: not asked again, the button still works.
  await page.getByTestId('away-prompt').getByRole('button', { name: 'No' }).click();
  await expect(page.getByTestId('away-prompt')).toHaveCount(0);
  await page.locator('.workout-head-actions').getByRole('button', { name: /Cycle plan/ }).click();
  await main(page).getByTestId('tell-gap').click();
  const panel = page.getByTestId('time-away');
  await expect(panel.getByLabel('From')).toHaveValue('2026-11-17');
  await expect(panel.getByLabel('To')).toHaveValue('2026-11-26');
  await expect(panel.getByTestId('away-back')).toBeVisible();
});

test('PB-9.2: Skip the deload → the next cycle briefing with Undo; Undo brings the deload question back', async ({ page }) => {
  await setUp(page);
  await seed(page, {
    cycles: [{ index: 1, block: 'A', startedAt: new Date('2026-11-02T08:00:00').getTime(), phase: 'gain', tms: TMS, goal: { startWeightKg: 73, startBfPct: 15, endWeightKg: 74, weeklyRatePct: 0.3, bfLinePct: 16, source: 'philip', targetPlanId: null, deadline: '2026-12-16' }, breakAskDismissedAll: ['2026-11-13'], breaks: [{ start: '2026-11-17', end: '2026-11-26', activity: 'none', choice: 'shift', tier: 'week90', reentry: null, confessed: { back: 4 }, createdAt: Date.now(), undo: { deadline: '2026-12-06', skippedIds: [], tmBefore: [] } }] }],
  });
  await page.reload();
  await openWorkout(page);
  const ask = page.getByTestId('deload-ask');
  await expect(ask).toContainText('all four training maxes step up');
  await ask.getByRole('button', { name: /Skip the deload/ }).click();
  await expect(main(page).getByRole('button', { name: 'Start cycle 2' })).toBeVisible();
  const undo = page.getByTestId('deload-undo');
  await expect(undo).toBeVisible();
  await undo.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('deload-ask')).toBeVisible();
  await page.getByTestId('deload-ask').getByRole('button', { name: 'Keep the deload' }).click();
  await expect(page.getByTestId('deload-ask')).toHaveCount(0);
  await noHorizontalScroll(page);
});

test('PB-4.9 Focus: live table before and after (Story 21: no Preview step), confirm, the summary and the Exercise menu tags', async ({ page }) => {
  await setUp(page);
  await openSettings(page);
  await page.getByTestId('focus-open').click();
  const f = page.getByTestId('focus-settings');
  const pick = (muscle: string, level: string) => f.getByRole('radiogroup', { name: muscle }).getByRole('radio', { name: level, exact: true }).click();
  await pick('Upper chest', 'Grow more');
  await pick('Core', 'Grow more');
  await pick('Quads', 'Maintain');
  await pick('Hamstrings and glutes', 'Maintain');
  await pick('Calves', 'Maintain');
  const table = f.getByTestId('focus-table');
  await expect(table.locator('tr[data-muscle="core"]')).toBeVisible();
  await expect(table).toContainText('Starts week 4 of cycle 1.');
  await expect(table).toContainText(/Every aim met inside your 60 minutes\.|Still short:/);
  await noHorizontalScroll(page);
  await table.getByTestId('focus-confirm').click();
  await expect(page.getByText('Focus set. The menu changes from week 4 of cycle 1.')).toBeVisible();
  await expect(page.getByTestId('focus-card')).toContainText('Grow more: Upper chest, Core.');
  await expect(page.getByTestId('focus-card')).toContainText('Maintain: Quads, Hamstrings and glutes, Calves.');
  // The Exercise menu (block A, day 1) shows what the focus changed.
  await expect(page.getByTestId('focus-tag').first()).toBeVisible();
});
