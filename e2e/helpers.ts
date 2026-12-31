import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Clean install. Philip's tour (T-010) shows on a fresh install; it is skipped here so specs that
 * aren't about the tour start on a plain Today. Pass `{ tour: true }` to keep it (tutorial.spec.ts).
 */
export async function install(page: Page, opts: { tour?: boolean; extras?: boolean } = {}) {
  await page.goto('./');
  await page.evaluate(async () => {
    await new Promise<void>((res) => {
      const r = indexedDB.deleteDatabase('philip');
      r.onsuccess = r.onerror = r.onblocked = () => res();
    });
  });
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  // Story 28 (D-051): the extras are hidden on a fresh install; the older specs test them, so switch them
  // on unless a spec asks for the default (`extras: false`).
  if (opts.extras !== false) await setExtras(page, true);
  if (opts.tour) return;
  await skipTour(page);
}

/**
 * Clean install. Philip's tour (T-010) shows on a fresh install; it is skipped here so specs that
 * aren't about the tour start on a plain Today. Pass `{ tour: true }` to keep it (tutorial.spec.ts).
 *
 * Story 42 (0.42.2, D-065): the `setup` project runs `install` once and saves the result as
 * storageState with its IndexedDB, so an ordinary test opens the app already installed, with the tour
 * skipped and the extras on. Only a test that needs a virgin app — the tour specs, and the ones that
 * want the extras at their default — pays for the install, the reload and the two tour taps.
 */
export async function fresh(page: Page, opts: { tour?: boolean; at?: 'home' | 'meals'; extras?: boolean } = {}) {
  if (opts.tour === true || opts.extras === false) {
    await install(page, opts);
  } else {
    await page.goto('./');
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  }
  if (opts.tour) return;
  // Story 5: the app opens on Home. Most specs are about the Meal log, so they start there.
  if ((opts.at ?? 'meals') === 'meals') await openMealLog(page);
}

/** Home › Meal log (the former Today screen; Story 5). Always shows today's date. */
export async function openMealLog(page: Page) {
  await tab(page, 'Home').click();
  await page.getByRole('main').getByRole('button', { name: /^Meal log/ }).click();
  await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible();
}

/** Philip's guided tour overlay. */
export function tour(page: Page) {
  return page.getByRole('dialog', { name: 'Philip’s tour' });
}

/** Waits for the tour and skips it (it shows on Today after a fresh install, Delete all, or a Replace restore). */
export async function skipTour(page: Page) {
  await expect(tour(page)).toBeVisible();
  await tour(page).getByRole('button', { name: 'Skip', exact: true }).click();
  // Skip asks first (owner feedback, Nov 5), so a stray tap never throws you out.
  await tour(page).getByRole('button', { name: 'Skip tour' }).click();
  await expect(tour(page)).toHaveCount(0);
}

/** Opens the "Enter yourself" page (Story 27: its own page, #/meals/type). Keeps the selected date. */
export async function openAdd(page: Page) {
  if (await addPanel(page).isVisible()) return;
  if (!(await page.locator('.view-today').isVisible())) await openMealLog(page);
  await page.getByRole('main').getByRole('button', { name: 'Enter yourself' }).click();
  await expect(addPanel(page)).toBeVisible();
}

/** The add panel on the Enter yourself page. */
export function addPanel(page: Page) {
  return page.getByRole('region', { name: 'Add food' });
}

/** Picks a meal in the review sheet's meal picker. */
export async function pickMeal(page: Page, meal: string) {
  await page.getByRole('dialog').getByRole('radio', { name: meal }).click();
}

/** Enter yourself → Type the numbers → fill the one row → Save to {meal}. */
export async function addManualFood(
  page: Page,
  f: { name: string; grams?: string; calories: string; protein: string; fat: string; carbs: string; meal?: string },
) {
  await openAdd(page);
  await addPanel(page).getByRole('button', { name: 'Type the numbers' }).click();
  const dlg = page.getByRole('dialog', { name: 'Review' });
  await pickMeal(page, f.meal ?? 'Breakfast');
  await dlg.getByLabel('Food name').fill(f.name);
  if (f.grams) await dlg.getByLabel('Weight (g)').fill(f.grams);
  await dlg.getByLabel('Calories (kcal)').fill(f.calories);
  await dlg.getByLabel('Protein (g)').fill(f.protein);
  await dlg.getByLabel('Fat (g)').fill(f.fat);
  await dlg.getByLabel('Carbs (g)').fill(f.carbs);
  await dlg.getByRole('button', { name: `Save to ${f.meal ?? 'Breakfast'}` }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** Settings › Meal log › Daily nutrition targets (Story 3; the group is Story 33). */
export async function openTargets(page: Page) {
  await openSettings(page);
  await page.getByRole('button', { name: 'Change daily nutrition targets' }).click();
  await expect(page.getByRole('heading', { name: 'Daily nutrition targets', level: 1 })).toBeVisible();
}

export async function setManualTargets(page: Page, m: { calories: string; protein: string; fat: string; carbs: string }) {
  await openTargets(page);
  await page.getByRole('tab', { name: 'Manual' }).click();
  const form = page.getByRole('region', { name: 'Manual' });
  await form.getByLabel('Calories (kcal)').fill(m.calories);
  await form.getByLabel('Protein (g)').fill(m.protein);
  await form.getByLabel('Fat (g)').fill(m.fat);
  await form.getByLabel('Carbs (g)').fill(m.carbs);
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await openMealLog(page);
}

export async function noHorizontalScroll(page: Page) {
  // Story 42: sampled once, this measured the layout before a lazily loaded stylesheet or font had been
  // applied, and overflowed by 50 px under parallel load. Poll the settled layout instead.
  await expect(async () => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  }).toPass({ timeout: 4_000 });
}

/** UX-2: the Today tab always resets the date to today. */
export async function backToToday(page: Page) {
  await openMealLog(page);
  await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible();
}

/** Marks a backup as just made, so the backup pop-up (OBS-3AD584) stays out of the way of seeded screens. */
export async function markBackedUp(page: Page) {
  await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((res, rej) => {
      const r = indexedDB.open('philip');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const tx = db.transaction('meta', 'readwrite');
    tx.objectStore('meta').put({ key: 'lastBackupAt', value: Date.now() });
    await new Promise((res) => (tx.oncomplete = res));
    db.close();
  });
}

/** Today's local date as YYYY-MM-DD in the page. */
export function pageToday(page: Page): Promise<string> {
  return page.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
}

export function tab(page: Page, name: 'Home' | 'Progress' | 'Settings') {
  return page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name, exact: true });
}

/** Writes weigh-ins straight into IndexedDB (n days back from today). Test data only. */
export async function seedWeights(page: Page, kgs: number[]) {
  await page.evaluate(async (list) => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('philip');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const tx = db.transaction('weightEntries', 'readwrite');
    list.forEach((kg, i) => {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      tx.objectStore('weightEntries').put({ date: ymd, weightKg: kg, createdAt: 1, updatedAt: 1 });
    });
    await new Promise((res) => (tx.oncomplete = res));
    db.close();
  }, kgs);
}

/** OBS-46BCAD: Settings groups are collapsible; open every one (on the Settings screen already shown). */
export async function expandSettings(page: Page) {
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible();
  const groups = page.locator('details.settings-group');
  await expect(groups.first()).toBeVisible();
  for (const g of await groups.all()) if (!(await g.evaluate((d) => (d as HTMLDetailsElement).open))) await g.locator('summary').click();
}

/** Opens Settings from the tab bar with every group expanded. */
export async function openSettings(page: Page) {
  await tab(page, 'Settings').click();
  await expandSettings(page);
}

/** Story 18: Progress is in collapsible groups; open one (no-op when it's already open). */
export async function openProgressGroup(page: Page, id: 'body' | 'strength' | 'goals' | 'estimate') {
  const group = page.locator(`#progress-${id}`);
  await expect(group).toBeVisible();
  if ((await group.getAttribute('open')) === null) await group.locator('> summary').click();
  await expect(group).toHaveAttribute('open', '');
}

/** Story 28 (D-051): Settings › App › Extra features, all on (or all off), written straight to meta. */
export async function setExtras(page: Page, on: boolean) {
  await page.evaluate(async (on) => {
    const db: IDBDatabase = await new Promise((res, rej) => {
      const r = indexedDB.open('philip');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const tx = db.transaction('meta', 'readwrite');
    tx.objectStore('meta').put({ key: 'extras', value: { strengthBoard: on, gyms: on, planTools: on, measurements: on, calibration: on, diagnostics: on } });
    await new Promise((res) => (tx.oncomplete = res));
    db.close();
  }, on);
}

/**
 * Story 29 (D-052, item 5): setup's unit switches start in lb on a US-English phone (Playwright's default
 * locale). Specs written for kg lift numbers switch the lift entry to kg first.
 */
export async function liftsInKg(page: Page) {
  await page.getByRole('radiogroup', { name: 'Unit for these numbers' }).getByRole('radio', { name: 'kg' }).click();
}

/**
 * Story 35 (D-058): Philip's box is capped at two rows, so a line of more than one sentence needs a
 * tap to read in full. Taps through every page of the first dialog bar inside `scope` and returns
 * the whole line, so a spec can assert on what Philip said rather than on what fits one page.
 *
 * The box resets to page 1 whenever its text changes, so one call per message. There is no way back
 * from the last page, which is the app's behaviour, not a limitation of this helper — so when a
 * message replaces one already on screen, pass `startsWith` and the read waits for it.
 */
export async function readPhilip(scope: Locator, startsWith?: string): Promise<string> {
  const inner = scope.locator('.pm-dialog');
  const bar = (await inner.count()) ? inner.first() : scope;
  // When the box already holds an older message, reading it the instant after a click races the
  // re-render: page 1 comes back stale and the first tap then lands on the new message's page 2.
  // `startsWith` is the new message's first page, so the read waits for it before tapping.
  if (startsWith) await expect(bar.locator('.pm-dialog-text')).toContainText(startsWith);
  const parts: string[] = [];
  for (let i = 0; i < 8; i++) {
    parts.push((await bar.locator('.pm-dialog-text').innerText()).trim());
    const more = bar.getByRole('button', { name: 'More' });
    if (!(await more.count())) break;
    await more.click();
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * Story 40 (0.40.3): an exercise card's secondary actions (Swap, Different machine, Skip, Note) sit
 * behind "More". No-op when the card is already open. "Hurts" is not behind it.
 */
export async function openCardActions(card: Locator) {
  const more = card.getByRole('button', { name: 'More', exact: true });
  if ((await more.getAttribute('aria-expanded')) !== 'true') await more.click();
}

/**
 * Story 40 (0.40.1): kg/lb has one control now -- the always-visible QuickBar switch (Story 31).
 * Settings › Units keeps height only, so specs that forced kg through that radiogroup come here.
 */
export async function setBodyWeightUnit(page: Page, want: 'kg' | 'lb') {
  const other = want === 'kg' ? 'lb' : 'kg';
  const toWant = page.getByRole('button', { name: `Weight in ${other}. Switch to ${want}` });
  if ((await toWant.count()) > 0) await toWant.click();
  await expect(page.getByRole('button', { name: `Weight in ${want}. Switch to ${other}` })).toBeVisible();
}
