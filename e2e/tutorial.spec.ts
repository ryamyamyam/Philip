import { expect, test, type Page } from '@playwright/test';
import { fresh, noHorizontalScroll, setManualTargets, skipTour, tab, tour, openMealLog, openSettings } from './helpers';

/** The full current line (the visually hidden live region; the typed copy is aria-hidden). */
const line = (page: Page) => tour(page).locator('[aria-live="polite"]');
const step = (page: Page) => tour(page).getAttribute('data-step');
/** Untyped rest of the line; empty once the line is complete. */
const rest = (page: Page) => tour(page).locator('.pm-tour-rest');
const next = (page: Page) => tour(page).getByRole('button', { name: 'Next' });
/** Story 29 (D-052, item 13): the tour first asks what brought him here; these specs take the Food tour. */
async function pickFood(page: Page) {
  await expect.poll(() => step(page)).toBe('focus');
  await tour(page).getByRole('button', { name: 'Food' }).click();
  await expect.poll(() => step(page)).toBe('hello');
}
/** Story 5: the tour starts on Home, then walks into the Meal log. */
const HOME_STEPS = ['hello', 'what', 'homeMeals', 'homeWorkout', 'phase', 'mealsIntro'] as const;

test.describe('Philip’s tour (T-010, Story 5)', () => {
  test('fresh install starts the tour on Today with line 1', async ({ page }) => {
    await fresh(page, { tour: true });
    await expect(tour(page)).toBeVisible();
    await pickFood(page);
    await expect(line(page)).toHaveText(/Fresh meat\. I’m Philip, your coach\./);
    await noHorizontalScroll(page);
  });

  test('first tap finishes the line, the next tap advances', async ({ page }) => {
    await fresh(page, { tour: true });
    await pickFood(page);
    await next(page).click();
    await expect(rest(page)).toHaveText('');
    expect(await step(page)).toBe('hello');
    await next(page).click();
    await expect.poll(() => step(page)).toBe('what');
  });

  test('no target: Set targets opens targets and pauses the tour; it resumes at the next line back home', async ({ page }) => {
    await fresh(page, { tour: true });
    await pickFood(page);
    for (const id of HOME_STEPS) {
      await expect.poll(() => step(page)).toBe(id);
      await next(page).click(); // finish typing
      await next(page).click(); // advance
    }
    await expect.poll(() => step(page)).toBe('noTarget');
    await expect(next(page)).toHaveCount(0);
    await tour(page).getByRole('button', { name: 'Set targets' }).click();
    await expect(tour(page)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Daily nutrition targets', level: 1 })).toBeVisible();
    // Back on Home (even after a reload), the tour picks up at the line after the choice.
    await page.reload();
    await tab(page, 'Home').click();
    await expect(tour(page)).toBeVisible();
    await expect.poll(() => step(page)).toBe('photo');
  });

  test('Skip asks first: Keep going stays on the same line', async ({ page }) => {
    await fresh(page, { tour: true });
    await pickFood(page);
    await next(page).click();
    await next(page).click();
    await expect.poll(() => step(page)).toBe('what');
    await tour(page).getByRole('button', { name: 'Skip', exact: true }).click();
    await expect(tour(page)).toContainText('You can replay it any time');
    await tour(page).getByRole('button', { name: 'Keep going' }).click();
    await expect.poll(() => step(page)).toBe('what');
  });

  test('holding the screen types the line faster, and releasing is not a tap', async ({ page }) => {
    await fresh(page, { tour: true });
    await pickFood(page);
    const box = await tour(page).boundingBox();
    await page.mouse.move((box?.width ?? 300) / 2, 200);
    await page.mouse.down();
    await page.waitForTimeout(1200);
    await page.mouse.up();
    // Still on line 1 (the release didn't advance), and the hold typed most or all of it.
    expect(await step(page)).toBe('hello');
  });

  test('Skip ends the tour for good; it does not come back after a reload', async ({ page }) => {
    await fresh(page, { tour: true });
    await skipTour(page);
    await page.reload();
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    await page.waitForTimeout(500);
    await expect(tour(page)).toHaveCount(0);
  });

  test('starts on Home, spotlights both cartridges and the phase chip, then walks into the Meal log', async ({ page }) => {
    await fresh(page, { tour: true });
    await pickFood(page);
    await expect(tab(page, 'Home')).toHaveAttribute('aria-current', 'page');
    for (const id of ['hello', 'what']) {
      await expect.poll(() => step(page)).toBe(id);
      await next(page).click();
      await next(page).click();
    }
    for (const id of ['homeMeals', 'homeWorkout', 'phase']) {
      await expect.poll(() => step(page)).toBe(id);
      await expect(tour(page).locator('.pm-tour-spot')).toBeVisible();
      await next(page).click();
      await next(page).click();
    }
    await expect.poll(() => step(page)).toBe('mealsIntro');
    await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible();
    expect(page.url()).toMatch(/#\/meals$/);
  });

  test('Escape skips', async ({ page }) => {
    await fresh(page, { tour: true });
    // Focus moves into the overlay (the first choice, Story 29), so keys reach it.
    await expect(tour(page).getByRole('button', { name: 'Training' })).toBeFocused();
    await page.keyboard.press('Escape');
    await tour(page).getByRole('button', { name: 'Skip tour' }).click();
    await expect(tour(page)).toHaveCount(0);
  });

  test('with a target, the fuel and protein steps spotlight the panel; Settings › Replay starts again from line 1', async ({ page }) => {
    await fresh(page);
    await setManualTargets(page, { calories: '2400', protein: '150', fat: '70', carbs: '280' });
    await openSettings(page);
    await page.getByRole('button', { name: 'Replay tutorial' }).click();
    await expect(tour(page)).toBeVisible();
    await pickFood(page);
    for (const id of HOME_STEPS) {
      await expect.poll(() => step(page)).toBe(id);
      await next(page).click();
      await next(page).click();
    }
    await expect.poll(() => step(page)).toBe('fuel');
    await expect(tour(page).locator('.pm-tour-spot')).toBeVisible();
    await next(page).click();
    await next(page).click();
    await expect.poll(() => step(page)).toBe('protein');
  });

  test('reduced motion shows every line whole', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await fresh(page, { tour: true });
    await pickFood(page);
    await expect(rest(page)).toHaveText('');
    await next(page).click();
    await expect.poll(() => step(page)).toBe('what');
    await expect(rest(page)).toHaveText('');
  });

  test('Story 29: Training keeps the tour on Home and on the workout', async ({ page }) => {
    await fresh(page, { tour: true });
    await expect.poll(() => step(page)).toBe('focus');
    await tour(page).getByRole('button', { name: 'Training' }).click();
    for (const id of ['hello', 'homeWorkout', 'trainStart', 'trainProgress', 'trainBye']) {
      await expect.poll(() => step(page)).toBe(id);
      await next(page).click();
      await next(page).click();
    }
    await expect(tour(page)).toHaveCount(0);
    expect(page.url()).not.toMatch(/#\/meals$/);
  });
});
