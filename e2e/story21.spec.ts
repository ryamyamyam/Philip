import { expect, test, type Page } from '@playwright/test';
import { fresh, noHorizontalScroll, openSettings, setManualTargets, tab, readPhilip } from './helpers';
import { buildSession } from '../src/lib/training/session';
import { createSession } from '../src/lib/training/sessionLog';
import type { WorkoutSession } from '../src/db/types';

/**
 * Story 21 (D-044), the clock on Tue 1 Dec 2026, test data only: Home fits with a real training state
 * (the Story 18 fit test only ran on a fresh install, so the Strength board, the Deload pill and the
 * long Philip lines never showed), the Strength chart, Goals grouped by goal, Progress estimation's
 * Est. 1RM view and n/a, the custom export range, and the live Focus editor.
 */
const main = (page: Page) => page.getByRole('main');
test.use({ serviceWorkers: 'block' });

const TMS = { squat: 135, bench: 90, rdl: 103.5, ohp: 45 };
const ms = (ymd: string) => new Date(`${ymd}T12:00:00`).getTime();

function session(date: string, week: 1 | 2 | 3 | 4, day: 1 | 2 | 3 | 4, cycle = 1, status: WorkoutSession['status'] = 'done'): WorkoutSession {
  const s = createSession(buildSession({ cycle, week, day, phase: 'gain', tms: TMS, weightUnit: 'kg' }), `s-${date}`, date, ms(date));
  if (status === 'skipped') return { ...s, status: 'skipped', exercises: [], finishedAt: ms(date) };
  return {
    ...s,
    cycle,
    status,
    finishedAt: ms(date) + 3_000_000,
    reviewed: true,
    exercises: s.exercises.map((e) => ({ ...e, actual: e.actual.map((a) => {
      const p = e.prescription.find((x) => x.order === a.order)!;
      return { ...a, kg: p.kg, reps: p.kind === 'amrap' ? p.repMin + 1 : (p.targetReps ?? p.repMin), done: true };
    }) })),
  };
}

// Cycle 1 (2–29 Nov) done; cycle 2 from 30 Nov: day 1 done, day 2 skipped (his case: OHP n/a).
const LOG = [
  session('2026-11-02', 1, 1), session('2026-11-03', 1, 2), session('2026-11-05', 1, 3), session('2026-11-06', 1, 4),
  session('2026-11-09', 2, 1), session('2026-11-10', 2, 2), session('2026-11-12', 2, 3), session('2026-11-13', 2, 4),
  session('2026-11-16', 3, 1), session('2026-11-17', 3, 2), session('2026-11-19', 3, 3), session('2026-11-20', 3, 4),
  session('2026-11-23', 4, 1), session('2026-11-24', 4, 2), session('2026-11-26', 4, 3), session('2026-11-27', 4, 4),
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

const GOAL = { startWeightKg: 78.6, startBfPct: 15, endWeightKg: 80, weeklyRatePct: 0.3, bfLinePct: 16, source: 'philip', targetPlanId: null, deadline: '2026-12-17' };

/** Two cycles under one goal; `extra` sessions in cycle 2. */
async function setUp(page: Page, extra: WorkoutSession[] = [], now = '2026-12-01T10:00:00') {
  await page.clock.setFixedTime(new Date(now));
  await fresh(page, { at: 'home' });
  await setManualTargets(page, { calories: '2600', protein: '160', fat: '75', carbs: '300' });
  await seed(page, {
    trainingProgram: [{ id: 'me', startedAt: ms('2026-11-02'), bar: { barKg: 20, plateUnit: 'kg', plates: [25, 20, 15, 10, 5, 2.5, 1.25] }, weightUnit: 'kg', unavailableEquipment: [], currentCycle: 2, trainingDays: [1, 2, 4, 5], createdAt: ms('2026-11-02'), updatedAt: ms('2026-11-02') }],
    cycles: [
      { index: 1, block: 'A', startedAt: new Date('2026-11-02T08:00:00').getTime(), phase: 'gain', tms: TMS, goal: GOAL },
      { index: 2, block: 'B', startedAt: new Date('2026-11-30T08:00:00').getTime(), phase: 'gain', tms: TMS, goal: GOAL },
    ],
    tmHistory: (['squat', 'bench', 'rdl', 'ohp'] as const).map((lift, i) => ({ id: i + 1, lift, tmKg: TMS[lift], effectiveCycle: 1, reason: 'setup', createdAt: ms('2026-11-02') })),
    workoutSessions: [...LOG, ...extra],
    weightEntries: [0, 2, 4].map((d, i) => ({ date: `2026-11-${String(30 - d).padStart(2, '0')}`, weightKg: [78.9, 78.8, 78.7][i], createdAt: 1, updatedAt: 1 })),
    meta: [{ key: 'lastBackupAt', value: Date.now() }],
  });
  await page.reload();
}

for (const width of [375, 393, 440]) {
  test(`§1 Home fits ${width}×793 with a real training state (Strength board, deload pill, Philip's line)`, { tag: '@smoke' }, async ({ page }) => {
    await page.setViewportSize({ width, height: 793 });
    // Cycle 1 weeks 1–3 done and cycle 1 current: the next card is week 4 (deload).
    await page.clock.setFixedTime(new Date('2026-12-01T10:00:00'));
    await fresh(page, { at: 'home' });
    await setManualTargets(page, { calories: '2600', protein: '160', fat: '75', carbs: '300' });
    await seed(page, {
      trainingProgram: [{ id: 'me', startedAt: ms('2026-11-02'), bar: { barKg: 20, plateUnit: 'kg', plates: [25, 20, 15, 10, 5, 2.5, 1.25] }, weightUnit: 'kg', unavailableEquipment: [], currentCycle: 1, trainingDays: [1, 2, 4, 5], createdAt: ms('2026-11-02'), updatedAt: ms('2026-11-02') }],
      cycles: [{ index: 1, block: 'A', startedAt: new Date('2026-11-02T08:00:00').getTime(), phase: 'gain', tms: TMS, goal: GOAL }],
      tmHistory: (['squat', 'bench', 'rdl', 'ohp'] as const).map((lift, i) => ({ id: i + 1, lift, tmKg: TMS[lift], effectiveCycle: 1, reason: 'setup', createdAt: ms('2026-11-02') })),
      workoutSessions: LOG.slice(0, 12),
      weightEntries: [0, 2, 4].map((d, i) => ({ date: `2026-11-${String(30 - d).padStart(2, '0')}`, weightKg: [78.9, 78.8, 78.7][i], createdAt: 1, updatedAt: 1 })),
      meta: [{ key: 'lastBackupAt', value: Date.now() }],
    });
    await page.reload();
    await tab(page, 'Home').click();
    await expect(page.getByTestId('today-line')).toBeVisible();
    await expect(main(page).getByText('Deload', { exact: true })).toBeVisible();
    await noHorizontalScroll(page);
    if (process.env.MEASURE) console.log(width, JSON.stringify(await page.evaluate(() => Array.from(document.querySelectorAll('.home-stack > *, .tl > *, .tl-window, .home-dialog, .view-home > *')).map((e) => [e.className.toString().slice(0, 40), Math.round(e.getBoundingClientRect().height)]))));
    const overflow = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
    expect(overflow).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `e2e/screenshots/s21-${width}-home.png` });
  });
}

const group = (page: Page, name: string) => main(page).locator('details.settings-group', { has: page.getByRole('heading', { name, exact: true }) });
const openGroup = async (page: Page, name: string) => {
  await tab(page, 'Progress').click();
  await group(page, name).getByRole('heading', { name, exact: true }).click();
};

test.describe('393×793', () => {
  test.use({ viewport: { width: 393, height: 793 } });

  test('§2 Strength (Story 31: record line): the planned line starts at the last point, the PR is labelled, copy matches', { tag: '@smoke' }, async ({ page }) => {
    await setUp(page, [session('2026-11-30', 1, 1, 2)]);
    await openGroup(page, 'Strength');
    // The first chart is the back squat.
    const squat = main(page).locator('.strength-plot').first();
    await expect(squat.locator('[data-label="pr"]')).toHaveText(/^PR \d+(\.\d)? (kg|lb)$/);
    const last = squat.locator('rect[data-dot]').last();
    const plan = squat.locator('[data-line="plan"]');
    // Story 42: the attributes were sampled once, before the chart had settled, which made this the
    // only flake of the first parallel run. Poll the drawn values instead.
    await expect(async () => {
      const lx = Number(await last.getAttribute('x')) + 3;
      const ly = Number(await last.getAttribute('y')) + 3;
      expect(Math.abs(Number(await plan.getAttribute('x1')) - lx)).toBeLessThan(1);
      expect(Math.abs(Number(await plan.getAttribute('y1')) - ly)).toBeLessThan(1);
    }).toPass({ timeout: 5_000 });
    await expect(main(page).getByText('How this line works')).toBeVisible();
    await noHorizontalScroll(page);
    await squat.scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'e2e/screenshots/s21-strength.png' });
  });

  test('§3 Goals: one goal over two cycles; cycle 1 Done, cycle 2 Current', async ({ page }) => {
    await setUp(page);
    await openGroup(page, 'Goals');
    const groups = page.getByTestId('goal-group');
    await expect(groups).toHaveCount(1);
    await expect(groups.first()).toContainText(/Goal: .+ → .+ by 12\/17/);
    await expect(groups.first()).toContainText('In progress');
    const cycles = groups.first().getByTestId('goal-cycle');
    await expect(cycles.nth(0)).toContainText('Cycle 2');
    await expect(cycles.nth(0)).toContainText('Current');
    await expect(cycles.nth(1)).toContainText('Cycle 1');
    await expect(cycles.nth(1)).toContainText('Done');
    await noHorizontalScroll(page);
  });

  test('§4 Progress estimation: n/a for a skipped day; the Est. 1RM switch shows one number per cell', async ({ page }) => {
    await setUp(page, [session('2026-11-30', 1, 1, 2), session('2026-12-01', 1, 2, 2, 'skipped')]);
    await openGroup(page, 'Progress estimation');
    const est = page.getByTestId('progress-estimate');
    const row = (name: string) => est.getByRole('table').getByRole('row').filter({ has: page.getByRole('rowheader', { name }) });
    await expect(row('Bench press').getByRole('cell').nth(0)).toHaveText('n/a');
    await est.getByRole('radio', { name: 'Est. 1RM' }).click();
    await expect(est.getByRole('radio', { name: 'Est. 1RM' })).toHaveAttribute('aria-checked', 'true');
    const squat = row('Back squat').getByRole('cell');
    // Week 1: Monday's squat is done and the next one (moved up after the skipped day) is planned this week.
    await expect(squat.nth(0)).toContainText(/^\d+(\.\d)?/);
    await expect(squat.nth(1)).toContainText(/^\d+(\.\d)?/);
    await expect(squat.nth(1)).toContainText('plan');
    await expect(row('Bench press').getByRole('cell').nth(0)).toHaveText('n/a');
    await noHorizontalScroll(page);
    await page.screenshot({ path: 'e2e/screenshots/s21-estimate.png' });
  });

  test('§5 Export: Custom range back to the first workout, swapped dates fixed, file name shows the range', async ({ page }) => {
    await setUp(page, [session('2026-11-30', 1, 1, 2)]);
    await tab(page, 'Home').click();
    await main(page).getByRole('button', { name: /^Workout/ }).click();
    await page.locator('.view-workout .pm-status-row').getByRole('button', { name: 'Export' }).click();
    const sheet = page.getByTestId('export-sheet');
    await sheet.getByRole('radio', { name: 'Custom' }).click();
    await page.getByTestId('export-from').fill('2026-12-01');
    await page.getByTestId('export-to').fill('2026-11-02');
    await expect(page.getByTestId('export-range')).toHaveText('11/2 to 12/1');
    // 16 in cycle 1, Monday's, and today's planned one.
    await expect(page.getByTestId('export-preview')).toContainText(/^18 workouts/);
    await noHorizontalScroll(page);
  });

  test('§6 Focus: from the Cycle plan, live time meter, calendar-week counts, a suggestion changes the draft', async ({ page }) => {
    await setUp(page);
    await tab(page, 'Home').click();
    await main(page).getByRole('button', { name: /^Workout/ }).click();
    await page.locator('.view-workout .pm-status-row').getByRole('button', { name: 'Cycle plan' }).click();
    await page.getByTestId('plan-focus').getByRole('button', { name: 'Change focus' }).click();
    const f = page.getByTestId('focus-settings');
    await expect(f).toBeVisible();
    const pick = (muscle: string, level: string) => f.getByRole('radiogroup', { name: muscle, exact: true }).getByRole('radio', { name: level, exact: true }).click();
    for (const m of ['Upper chest', 'Shoulders and side delts', 'Arms', 'Core']) await pick(m, 'Grow more');
    for (const m of ['Chest', 'Quads', 'Hamstrings and glutes', 'Calves']) await pick(m, 'Maintain');
    await expect(page.getByTestId('focus-meter')).toContainText('4 days × 60 min');
    await expect(page.getByTestId('focus-table')).toContainText('per calendar week at 4 days a week');
    // Fewer minutes than the aims need: Philip offers a change; taking it updates the draft.
    // (Only the draft changes; nothing is saved without Yes, confirm.)
    const sug = page.getByTestId('focus-suggestions');
    if (await sug.count()) {
      await sug.getByRole('button').first().click();
      await expect(page.getByTestId('focus-meter')).toContainText(/days × \d+ min/);
    }
    await expect(page.getByTestId('focus-table').locator('tr[data-muscle="chest"] .pm-pill')).toHaveText('covered by upper chest');
    await noHorizontalScroll(page);
    await page.screenshot({ path: 'e2e/screenshots/s21-focus.png', fullPage: true });
  });

  test('0.21.2: on a day with nothing planned, Home says Rest day and when the next one is; the calendar offers it only as an extra', async ({ page }) => {
    // Training days Mon/Tue/Thu/Fri; Monday's workout done; Wednesday 2 Dec has nothing planned.
    await setUp(page, [session('2026-11-30', 1, 1, 2), session('2026-12-01', 1, 2, 2)], '2026-12-02T10:00:00');
    await tab(page, 'Home').click();
    const card = main(page).getByRole('button', { name: /^Workout/ });
    await expect(card).toContainText('Rest day');
    await expect(card).toContainText(/Next: Day 3, Romanian deadlift · Thu/);
    const overflow = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
    expect(overflow).toBeLessThanOrEqual(0);
    await card.click();
    // Story 35: the box pages at two rows, so read the line by tapping through it.
    expect(await readPhilip(main(page), 'Rest day.')).toMatch(/Rest day\. Next up: Day 3, Romanian deadlift, Thu/);
    const anyway = main(page).getByRole('button', { name: 'Train today anyway: Day 3, Romanian deadlift' });
    await expect(anyway).toBeVisible();
    await expect(anyway).toHaveClass(/btn-secondary/);
  });
});
