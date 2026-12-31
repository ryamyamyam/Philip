import { expect, test, type Page } from '@playwright/test';
import { fresh, seedWeights, tab, openSettings, openProgressGroup, liftsInKg } from './helpers';

/** Story 11: goal reached → next goal → Philip's plan → Apply / Undo; Claude paste; Home reminder. */
const main = (page: Page) => page.getByRole('main');
const sheet = (page: Page, name = 'Goal reached') => page.getByRole('dialog', { name });
const SHOTS = process.env.STORY11_SHOTS;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false });
};

// Gemini is mocked with page.route(), which misses service-worker fetches (see photo.spec.ts).
test.use({ serviceWorkers: 'block', viewport: { width: 393, height: 793 } });

const PLAN = {
  message: 'Goal hit two weeks early. Same pace again, a little more protein.',
  kcal: { value: 2900, why: 'Your logs say maintenance is about 2,650.' },
  proteinG: { value: 150, why: 'Two grams per kilo while we build.' },
  cardioMin: { value: 15, why: 'Recovery first.' },
  days: null,
  swaps: [],
  remember: [],
};

function mockGemini(page: Page, reply: object) {
  const prompts: string[] = [];
  void page.route('https://generativelanguage.googleapis.com/**', async (route) => {
    const body = route.request().postDataJSON() as { contents: { parts: { text: string }[] }[] };
    prompts.push(body.contents[0]?.parts[0]?.text ?? '');
    await route.fulfill({ json: { candidates: [{ content: { parts: [{ text: JSON.stringify(reply) }] }, finishReason: 'STOP' }] } });
  });
  return prompts;
}

async function setKey(page: Page) {
  await openSettings(page);
  await page.getByRole('textbox', { name: 'Gemini API key' }).fill('test-key-123');
  await page.getByRole('region', { name: 'Gemini key on this phone' }).getByRole('button', { name: 'Save', exact: true }).click();
  // Story 42 (0.42.2): the toast clears itself after 3 s (`Toast.tsx:22`), so a worker that stalls
  // between the click and the assertion sees nothing and the test is "flaky". Assert the thing the
  // toast is announcing - the key is stored - which cannot expire.
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const db: IDBDatabase = await new Promise((res) => {
          const r = indexedDB.open('philip');
          r.onsuccess = () => res(r.result);
        });
        const got = await new Promise<{ geminiKey?: string | null } | undefined>((res) => {
          const q = db.transaction('profile').objectStore('profile').get('me');
          q.onsuccess = () => res(q.result);
        });
        db.close();
        return got?.geminiKey ?? null;
      }),
    )
    .toBe('test-key-123');
}

/** Program set up and cycle 1 started on 2 Nov at 73 kg (Philip's goal: 74 kg). */
async function startCycleOne(page: Page) {
  await tab(page, 'Home').click();
  await main(page).getByRole('button', { name: /^Workout/ }).click();
  const lift = (name: string) => main(page).getByRole('group', { name });
  await liftsInKg(page);
  await lift('Back squat').getByLabel('Weight (kg)').fill('150');
  await lift('Bench press').getByLabel('Weight (kg)').fill('100');
  await lift('Romanian deadlift').getByLabel('Weight (kg)').fill('115');
  await lift('Overhead press').getByLabel('Weight (kg)').fill('50');
  await main(page).getByRole('button', { name: 'Save my numbers' }).click();
  await seedWeights(page, [73, 73.2, 72.8]);
  await page.reload();
  await main(page).getByRole('button', { name: 'Start cycle 1' }).click();
  await expect(main(page).getByRole('button', { name: /(?:Today’s workout|Train today anyway): Day 1/ })).toBeVisible();
}

/** 18 Nov: yesterday 74.2 kg; logging 165 lb (74.8 kg) today puts the 7-day average over 74 kg. */
async function reachGoal(page: Page) {
  await page.clock.setFixedTime(new Date('2026-11-18T10:00:00'));
  await page.reload();
  await seedWeights(page, [73, 74.2]);
  await page.reload();
  await expect(sheet(page)).toHaveCount(0);
  await tab(page, 'Progress').click();
  await openProgressGroup(page, 'body'); // Story 31: Body starts closed
  const card = page.getByRole('region', { name: 'Log weight' });
  await card.getByLabel(/^Weight/).fill('165');
  await card.getByRole('button', { name: 'Log weight' }).click();
}

test('goal reached pops up; "Same again" is preselected; Philip plans; Apply starts cycle 2; Undo puts it back', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-02T10:00:00'));
  const prompts = mockGemini(page, PLAN);
  await fresh(page, { at: 'home' });
  await setKey(page);
  await startCycleOne(page);
  await reachGoal(page);

  const s = sheet(page);
  await expect(s).toBeVisible();
  await expect(s).toContainText('Goal hit. I knew you had it.');
  await expect(s.getByRole('radio', { name: 'Same again' })).toHaveAttribute('aria-checked', 'true');
  await expect(s).toContainText('Cycle 1 ends today. Cycle 2 (Block B) starts with this goal.');
  await shot(page, '1-goal-reached');
  await s.getByRole('button', { name: 'Ask Philip for the plan' }).click();

  await expect(s).toContainText('Goal hit two weeks early.');
  await expect(s).toContainText('Protein');
  await expect(s).toContainText('149 g'); // bulk protein tops out at 2.0 g/kg (Story 12 update): 150 is capped
  expect(prompts.at(-1)).toContain("reached this cycle's goal");
  expect(prompts.at(-1)).toContain('New goal: bulk');
  expect(prompts.at(-1)).toContain("--- Philip's brief");
  await shot(page, '2-review');

  // Keep the cardio as it is (switch it off), apply the rest.
  await s.getByRole('checkbox', { name: /Cardio walk/ }).uncheck();
  await s.getByRole('button', { name: 'Yes, let’s go' }).click();
  await expect(s).toHaveCount(0);
  const toast = page.getByRole('status').filter({ hasText: 'New plan is live.' });
  await expect(toast).toBeVisible();

  await tab(page, 'Home').click();
  // 0.21.2: today isn't a planned day, so the card says Rest day and names cycle 2's first workout.
  await expect(main(page).getByRole('button', { name: /^Workout/ })).toContainText(/Block B|Next: Day 1, Back squat/);
  await expect(main(page)).toContainText('Goal');

  // Progress › Goals shows the reached goal; Undo there puts cycle 1 back.
  await tab(page, 'Progress').click();
  await openProgressGroup(page, 'body'); // Story 31: Body starts closed
  await openProgressGroup(page, 'goals');
  const goals = page.getByRole('region', { name: 'Goals' }).last();
  await expect(goals).toContainText('Reached');
  await goals.getByRole('button', { name: 'Undo last plan' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Plan undone.' })).toBeVisible();
  await tab(page, 'Home').click();
  // 0.21.2: the card may read Rest day (no block shown), so check the program itself: back on cycle 1.
  await expect.poll(() => page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((res, rej) => { const r = indexedDB.open('philip'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const v: { currentCycle: number } = await new Promise((res) => { const q = db.transaction('trainingProgram').objectStore('trainingProgram').get('me'); q.onsuccess = () => res(q.result); });
    db.close();
    return v.currentCycle;
  })).toBe(1);
});

test('no key: ask Philip in Claude by pasting his reply; "Later" leaves a reminder on Home', async ({ page, context, browserName }) => {
  // WebKit has no clipboard permissions to grant (see qa-feedback.spec.ts); the copy check runs in Chromium.
  const chromium = browserName === 'chromium';
  if (chromium) await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.clock.setFixedTime(new Date('2026-11-02T10:00:00'));
  await fresh(page, { at: 'home' });
  await startCycleOne(page);
  await reachGoal(page);

  const s = sheet(page);
  await expect(s).toBeVisible();
  // "Later": the sheet closes, Home keeps the reminder and reopens it.
  await s.getByRole('button', { name: 'Close' }).click();
  await tab(page, 'Home').click();
  await expect(main(page)).toContainText('You hit your goal.');
  await shot(page, '3-home-reminder');
  await main(page).getByRole('button', { name: 'Next goal' }).click();
  await expect(s).toBeVisible();

  await s.getByRole('button', { name: 'Ask Philip for the plan' }).click();
  await expect(s).toContainText('Philip needs a way to think');
  await s.getByRole('button', { name: 'Ask Philip in Claude' }).click();
  if (chromium) {
    await s.getByRole('button', { name: 'Copy prompt' }).click();
    await expect(s.getByRole('button', { name: 'Prompt copied' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Reply with JSON only');
  }

  await s.getByLabel('Claude’s reply').fill('not json');
  await s.getByRole('button', { name: 'Use this reply' }).click();
  await expect(s.getByRole('alert')).toContainText('isn’t the plan JSON');
  await s.getByLabel('Claude’s reply').fill('Here you go:\n```json\n' + JSON.stringify(PLAN) + '\n```');
  await s.getByRole('button', { name: 'Use this reply' }).click();
  await expect(s).toContainText('Philip (via Claude)');

  await s.getByRole('button', { name: 'Not now, keep my plan' }).click();
  await expect(s).toHaveCount(0);
  await tab(page, 'Home').click();
  await expect(main(page)).not.toContainText('You hit your goal.');
  // Story 27 (PB-9.1 at 2 days): 16 days with no workout logged, so Philip's Home line asks about it.
  await expect(main(page)).toContainText('16 days without a workout. Were you away?');
  await expect(main(page).getByRole('button', { name: 'Tell Philip' })).toBeVisible();
});
