import { expect, test, type Page } from '@playwright/test';
import { fresh, seedWeights, tab, liftsInKg } from './helpers';

/**
 * Story 29 (D-052): optimizations from the 0.28.1 code review.
 * The service worker is blocked so page.route() sees every chunk request (as on webkit-iphone).
 */
test.use({ serviceWorkers: 'block' });

test.describe('Story 29 item 3: crash safety', () => {
  test('a chunk that fails reloads once, then shows the plain fallback; Reload works', async ({ page }) => {
    await fresh(page, { at: 'home' });
    let loads = 0;
    page.on('load', () => loads++);
    await page.route(/\/assets\/SettingsView-[^/]+\.js$/, (r) => r.abort());

    await tab(page, 'Settings').click();
    const alert = page.getByRole('alert').filter({ hasText: 'Something broke on this screen' });
    await expect(alert).toBeVisible();
    // One reload for the deploy case, not a loop.
    expect(loads).toBe(1);
    await page.waitForTimeout(500);
    expect(loads).toBe(1);
    // The tab bar stays, so the rest of the app is still reachable.
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();

    await alert.getByRole('button', { name: 'Details' }).click();
    await expect(alert.locator('.error-details')).not.toBeEmpty();

    await page.unroute(/\/assets\/SettingsView-[^/]+\.js$/);
    await alert.getByRole('button', { name: 'Reload' }).click();
    await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible();
    // The chunk loaded, so the next deploy gets its own reload again.
    expect(await page.evaluate(() => sessionStorage.getItem('philip-chunk-reload'))).toBeNull();
  });
});

const main = (page: Page) => page.getByRole('main');

/** Setup with TMs in kg (plates in lb, the default), cycle 1, Day 1 open (as story25.spec.ts). */
async function startDay1(page: Page) {
  await page.clock.setFixedTime(new Date('2026-11-02T10:00:00'));
  await fresh(page);
  await tab(page, 'Home').click();
  await main(page).getByRole('button', { name: /^Workout/ }).click();
  const lift = (name: string) => main(page).getByRole('group', { name });
  await liftsInKg(page);
  await lift('Back squat').getByLabel('Weight (kg)').fill('150');
  await lift('Bench press').getByLabel('Weight (kg)').fill('100');
  await lift('Romanian deadlift').getByLabel('Weight (kg)').fill('115');
  await lift('Overhead press').getByLabel('Weight (kg)').fill('50');
  await main(page).getByRole('button', { name: 'Save my numbers' }).click();
  await seedWeights(page, [75, 75.2, 74.8]);
  await page.reload();
  await main(page).getByRole('button', { name: 'Start cycle 1' }).click();
  await main(page).getByRole('button', { name: /(?:Today’s workout|Train today anyway): Day 1/ }).click();
  await main(page).getByRole('button', { name: 'Start workout' }).click();
  return main(page).getByRole('region', { name: 'Back squat', exact: true });
}

async function resume(page: Page) {
  await tab(page, 'Home').click();
  await main(page).getByRole('button', { name: /^Workout/ }).click();
  await main(page).getByRole('button', { name: /Resume:|(?:Today’s workout|Train today anyway)/ }).click();
  return main(page).getByRole('region', { name: 'Back squat', exact: true });
}

test.describe('Story 29 items 4 and 15: set fields', () => {
  test('typing key by key and fill() both survive Done and a reload', async ({ page }) => {
    const squat = await startDay1(page);
    const kg = (n: number) => squat.getByRole('textbox', { name: `Set ${n}: your weight in lb` });
    const reps = (n: number) => squat.getByRole('textbox', { name: `Set ${n}: your reps` });
    await expect(kg(1)).toHaveAttribute('enterkeyhint', 'next');
    await expect(kg(1)).toHaveAttribute('autocomplete', 'off');

    // Key by key, as on the phone's keyboard, then Done straight away (no pause).
    await kg(1).pressSequentially('135', { delay: 60 });
    await reps(1).pressSequentially('5', { delay: 60 });
    await squat.getByRole('button', { name: 'Set 1: mark done' }).click();
    await expect(squat.getByRole('button', { name: 'Set 1: done' })).toHaveAttribute('aria-pressed', 'true');
    await expect(kg(1)).toHaveValue('135');

    // fill() (a paste or autofill) on the next set.
    await kg(2).fill('185');
    await reps(2).fill('3');
    await squat.getByRole('button', { name: 'Set 2: mark done' }).click();
    await expect(squat.getByRole('button', { name: 'Set 2: done' })).toHaveAttribute('aria-pressed', 'true');

    // Item 1: the last work set asks for reps left as soon as reps are in, before Done.
    await expect(squat.getByTestId('rir-ask')).toHaveCount(0);
    await reps(6).fill('7');
    await expect(squat.getByTestId('rir-ask')).toBeVisible();

    // Typed but not ticked: saved after the pause.
    await reps(3).pressSequentially('2', { delay: 60 });
    await page.waitForTimeout(700);

    await page.reload();
    const again = await resume(page);
    const kg2 = (n: number) => again.getByRole('textbox', { name: `Set ${n}: your weight in lb` });
    const reps2 = (n: number) => again.getByRole('textbox', { name: `Set ${n}: your reps` });
    await expect(kg2(1)).toHaveValue('135');
    await expect(reps2(1)).toHaveValue('5');
    await expect(again.getByRole('button', { name: 'Set 1: done' })).toHaveAttribute('aria-pressed', 'true');
    await expect(kg2(2)).toHaveValue('185');
    await expect(reps2(2)).toHaveValue('3');
    await expect(again.getByRole('button', { name: 'Set 2: done' })).toHaveAttribute('aria-pressed', 'true');
    await expect(reps2(3)).toHaveValue('2');
  });

  test('a field follows a change to the stored set made elsewhere', async ({ page }) => {
    const squat = await startDay1(page);
    const kg = (n: number) => squat.getByRole('textbox', { name: `Set ${n}: your weight in lb` });
    await expect(kg(3)).toHaveValue('');
    // Change set 3's weight in the database, as an accepted check-in or a note's weight would.
    await page.evaluate(async () => {
      const db: IDBDatabase = await new Promise((res, rej) => {
        const r = indexedDB.open('philip');
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      const tx = db.transaction('workoutSessions', 'readwrite');
      const store = tx.objectStore('workoutSessions');
      const all: { status: string; exercises: { slot: string; actual: { order: number; kg: number | null }[] }[] }[] = await new Promise((res) => {
        const r = store.getAll();
        r.onsuccess = () => res(r.result);
      });
      const s = all.find((x) => x.status === 'in_progress')!;
      const ex = s.exercises.find((e) => e.slot === 'main')!;
      ex.actual = ex.actual.map((a) => (a.order === 2 ? { ...a, kg: 70 } : a));
      store.put(s);
      await new Promise((res) => (tx.oncomplete = res));
      db.close();
    });
    // Any save through the app re-reads the session; set 3 shows the stored number.
    await squat.getByRole('textbox', { name: 'Set 1: your reps' }).fill('5');
    await squat.getByRole('textbox', { name: 'Set 1: your reps' }).blur();
    // 70 kg in the lifter's plate unit (lb).
    await expect(kg(3)).toHaveValue(/^154(\.\d)?$/);
  });
});

/** Writes a Gemini key straight into the profile (test data only). */
async function seedKey(page: Page) {
  await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((res, rej) => {
      const r = indexedDB.open('philip');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const tx = db.transaction('profile', 'readwrite');
    const store = tx.objectStore('profile');
    const p: Record<string, unknown> = await new Promise((res) => {
      const r = store.get('me');
      r.onsuccess = () => res(r.result as Record<string, unknown>);
    });
    store.put({ ...p, geminiKey: 'test-key-123' });
    await new Promise((res) => (tx.oncomplete = res));
    db.close();
  });
}

function mockGemini(page: Page, replies: object[]) {
  const prompts: string[] = [];
  void page.route('https://generativelanguage.googleapis.com/**', async (route) => {
    const body = route.request().postDataJSON() as { contents: { parts: { text: string }[] }[] };
    prompts.push(body.contents[0]?.parts[0]?.text ?? '');
    const r = replies[Math.min(prompts.length - 1, replies.length - 1)];
    await route.fulfill({ json: { candidates: [{ content: { parts: [{ text: JSON.stringify(r) }] }, finishReason: 'STOP' }] } });
  });
  return prompts;
}

test.describe('Story 29 item 8: a blank training max from Talk to Philip', () => {
  test('Philip proposes the TM from the set he typed; Yes sets it', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-02T10:00:00'));
    const prompts = mockGemini(page, [{ message: 'Up for you to confirm.', outside: false, remember: [], setTm: [{ lift: 'bench', kg: 100, reps: 5 }] }]);
    await fresh(page);
    await tab(page, 'Home').click();
    await main(page).getByRole('button', { name: /^Workout/ }).click();
    const lift = (name: string) => main(page).getByRole('group', { name });
    await liftsInKg(page);
    await lift('Back squat').getByLabel('Weight (kg)').fill('150');
    // Bench left blank.
    await lift('Romanian deadlift').getByLabel('Weight (kg)').fill('115');
    await lift('Overhead press').getByLabel('Weight (kg)').fill('50');
    await main(page).getByRole('button', { name: 'Save my numbers' }).click();
    await seedWeights(page, [75, 75.2, 74.8]);
    await seedKey(page);
    await page.reload();
    await main(page).getByRole('button', { name: 'Start cycle 1' }).click();

    await tab(page, 'Home').click();
    await main(page).getByRole('button', { name: 'Talk to Philip' }).click();
    await main(page).getByRole('textbox', { name: 'Your question' }).fill('my bench is stuck at 100 kg for 5');
    await main(page).getByRole('button', { name: 'Send' }).click();
    const card = main(page).getByTestId('set-tm');
    await expect(card).toBeVisible();
    expect(prompts[0]).toContain('bench not set yet (calibrated on its day)');
    // 100 kg × 5 → Epley 116.7 → 90 % → 105 kg, shown in the plate unit (lb by default).
    await expect(card).toContainText('Start Bench press at a');
    await card.getByRole('button', { name: 'Yes' }).click();
    await expect(card).toHaveCount(0);
    const stored = await page.evaluate(async () => {
      const db: IDBDatabase = await new Promise((res) => {
        const r = indexedDB.open('philip');
        r.onsuccess = () => res(r.result);
      });
      const all: { lift: string; tmKg: number; reason: string }[] = await new Promise((res) => {
        const r = db.transaction('tmHistory').objectStore('tmHistory').getAll();
        r.onsuccess = () => res(r.result);
      });
      db.close();
      return all.filter((x) => x.lift === 'bench');
    });
    expect(stored).toEqual([expect.objectContaining({ lift: 'bench', tmKg: 105, reason: 'setup' })]);
  });
});

test.describe('Story 29 items 2, 5, 9: training within five minutes', () => {
  test('fresh install to the first logged set without Targets or the Meal log', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-02T10:00:00'));
    const visited: string[] = [];
    page.on('framenavigated', (f) => {
      if (f === page.mainFrame()) visited.push(f.url());
    });
    await fresh(page, { at: 'home', extras: false });
    await main(page).getByRole('button', { name: /^Workout/ }).click();

    // Setup: lb by default on a US-English phone, the bar in the plate unit, days and minutes.
    const lift = (name: string) => main(page).getByRole('group', { name });
    await lift('Back squat').getByLabel('Weight (lb)').fill('315');
    await lift('Bench press').getByLabel('Weight (lb)').fill('225');
    await lift('Romanian deadlift').getByLabel('Weight (lb)').fill('275');
    await lift('Overhead press').getByLabel('Weight (lb)').fill('135');
    const bar = main(page).getByRole('textbox', { name: 'Empty bar (lb)' });
    await expect(bar).toHaveValue('45');
    await bar.fill('100');
    await expect(main(page).getByText('Enter the empty bar’s weight, 12 to 66 lb.')).toBeVisible();
    await expect(main(page).getByRole('button', { name: 'Save my numbers' })).toBeDisabled();
    await bar.fill('45');
    await main(page).getByRole('radiogroup', { name: 'Days a week' }).getByRole('radio', { name: '5' }).click();
    await main(page).getByRole('combobox', { name: 'Lifting, min/session' }).selectOption('50');
    await main(page).getByRole('button', { name: 'Save my numbers' }).click();

    // Briefing: no body weight yet → typed right here; food targets wait.
    await main(page).getByRole('textbox', { name: 'Today’s weight (lb)' }).fill('170');
    await main(page).getByRole('button', { name: 'Save weight' }).click();
    await expect(main(page).getByRole('checkbox', { name: 'Food targets later' })).toBeChecked();
    await main(page).getByRole('button', { name: 'Start cycle 1' }).click();
    await main(page).getByRole('button', { name: /(?:Today’s workout|Train today anyway): Day 1/ }).click();
    await main(page).getByRole('button', { name: 'Start workout' }).click();
    const squat = main(page).getByRole('region', { name: 'Back squat', exact: true });
    await squat.getByRole('listitem').nth(3).getByRole('button', { name: 'Set 4: as ordered' }).click();
    await expect(squat.getByRole('button', { name: 'Set 4: done' })).toHaveAttribute('aria-pressed', 'true');

    expect(visited.some((u) => /#\/(targets|meals)/.test(u))).toBe(false);
    const stored = await page.evaluate(async () => {
      const db: IDBDatabase = await new Promise((res) => {
        const r = indexedDB.open('philip');
        r.onsuccess = () => res(r.result);
      });
      const get = <T,>(store: string, key: IDBValidKey): Promise<T> =>
        new Promise((res) => {
          const r = db.transaction(store).objectStore(store).get(key);
          r.onsuccess = () => res(r.result as T);
        });
      const program = await get<{ bar: { barKg: number }; trainingDays: number[]; availability: { strengthMin: number } }>('trainingProgram', 'me');
      const cycle = await get<{ goal: { targetPlanId: number | null } }>('cycles', 1);
      const plans: unknown[] = await new Promise((res) => {
        const r = db.transaction('targetPlans').objectStore('targetPlans').getAll();
        r.onsuccess = () => res(r.result);
      });
      const extras = await get<{ value: unknown }>('meta', 'extras');
      db.close();
      return { program, cycle, plans: plans.length, extras: extras?.value };
    });
    expect(stored.program.bar.barKg).toBe(20.41);
    expect(stored.program.trainingDays).toHaveLength(5);
    expect(stored.program.availability.strengthMin).toBe(50);
    expect(stored.cycle.goal.targetPlanId).toBeNull();
    expect(stored.plans).toBe(0);
    expect(stored.extras).toEqual({ strengthBoard: true });
  });
});

test.describe('Story 29 item 6: one place to switch coaching on', () => {
  test('no key and no pairing: the report shows the button and it lands on Philip’s brain', async ({ page }) => {
    const squat = await startDay1(page);
    await squat.getByRole('listitem').nth(3).getByRole('button', { name: 'Set 4: as ordered' }).click();
    await main(page).getByRole('button', { name: 'Finish workout' }).click();
    await main(page).getByRole('button', { name: 'Yes, that is right' }).click();
    await expect(main(page)).toContainText('Philip’s report and chat need his brain switched on');
    await main(page).getByRole('button', { name: 'Open Philip’s brain' }).click();
    const card = page.getByRole('region', { name: 'Philip’s brain' });
    await expect(card).toBeInViewport();
    await expect(card.getByTestId('brain-status')).toContainText('Off.');
    // Both ways to switch it on live in the card; the photo section points here.
    await expect(card.getByRole('region', { name: 'Gemini key on this phone' })).toBeVisible();
    await expect(card.getByRole('heading', { name: 'Philip in the cloud' })).toBeVisible();
    await card.getByRole('textbox', { name: 'Gemini API key' }).fill('test-key-123');
    await card.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(card.getByTestId('brain-status')).toContainText('the Gemini key on this phone');
  });
});
