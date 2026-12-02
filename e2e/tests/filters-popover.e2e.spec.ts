import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../fixtures/test-fixtures';

async function expectWithinViewport(page: Page, dialog: Locator) {
  const header = page.getByRole('banner');
  await expect(async () => {
    const [panel, banner, viewportHeight] = await Promise.all([
      dialog.boundingBox(),
      header.boundingBox(),
      page.evaluate(() => window.innerHeight),
    ]);
    if (!panel || !banner) throw new Error('Expected the Filters popover and header to be visible');
    expect(panel.y).toBeGreaterThan(banner.y + banner.height);
    expect(panel.y + panel.height).toBeLessThanOrEqual(viewportHeight);
  }).toPass({ timeout: 5000 });
}

for (const viewport of [
  { width: 1280, height: 720 },
  { width: 375, height: 667 },
]) {
  const mobile = viewport.width === 375;

  test.describe(`Filters at ${viewport.width}×${viewport.height}`, () => {
    test.use({
      viewport,
      isMobile: mobile,
      hasTouch: mobile,
      contextOptions: { reducedMotion: 'reduce' },
    });

    test('fits below the header and scrolls to filters with pointer input', async ({
      homePage,
      page,
    }) => {
      const activate = (control: Locator) => (mobile ? control.tap() : control.click());
      await activate(homePage.filtersButton);

      const dialog = homePage.filtersPopover;
      const genres = dialog.getByRole('group', { name: 'Genres' });
      const action = genres.getByRole('button', { name: 'Action', exact: true });
      const from = dialog.getByRole('textbox', { name: 'Year from' });
      const to = dialog.getByRole('textbox', { name: 'Year to' });
      const error = dialog.getByRole('alert');
      const reset = dialog.getByRole('button', { name: 'Reset filters' });
      await expect(action).toBeVisible();
      await expectWithinViewport(page, dialog);

      await activate(action);
      await expect(page).toHaveURL(/genre=28/);
      await activate(from);
      await from.fill('2025');
      await expect(page).toHaveURL(/from=2025/);
      await activate(to);
      await to.fill('2010');
      await expect(error).toContainText('Year from must be no later than Year to');
      await expect(reset).toBeVisible();
      await expectWithinViewport(page, dialog);
      await expect
        .poll(() => dialog.evaluate((el) => el.scrollHeight - el.clientHeight))
        .toBeGreaterThan(0);
      await expect(reset).not.toBeInViewport();

      const pageScroll = await page.evaluate(() => window.scrollY);
      await activate(dialog.getByRole('button', { name: '7+', exact: true }));
      await expect(page).toHaveURL(/rating=7/);
      const language = dialog.getByRole('combobox', { name: 'Original language' });
      await activate(language);
      await language.selectOption('de');
      await expect(page).toHaveURL(/lang=de/);
      expect(await dialog.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
      await activate(reset);
      await expect(page).not.toHaveURL(/genre=|from=|to=|rating=|lang=/);
      await expect(error).toHaveCount(0);
      expect(await page.evaluate(() => window.scrollY)).toBe(pageScroll);
    });

    test('tabs through the scrollable filters and returns focus on Escape', async ({
      homePage,
      page,
    }) => {
      await homePage.goto('from=2010&to=2020');
      const dialog = homePage.filtersPopover;
      const genres = dialog.getByRole('group', { name: 'Genres' }).getByRole('button');
      const from = dialog.getByRole('textbox', { name: 'Year from' });
      const to = dialog.getByRole('textbox', { name: 'Year to' });
      const ratings = dialog.getByRole('group', { name: 'Minimum rating' }).getByRole('button');
      const language = dialog.getByRole('combobox', { name: 'Original language' });
      const reset = dialog.getByRole('button', { name: 'Reset filters' });

      // Wait for genres so the keyboard opener can focus the first genre button.
      await homePage.openFilters();
      await expect(genres.first()).toHaveAccessibleName('Action');
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(homePage.filtersButton).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(genres.first()).toBeFocused();
      await page.keyboard.press('Space');
      await expect(page).toHaveURL(/genre=28/);

      for (const control of [...(await genres.all()).slice(1), from, to]) {
        await page.keyboard.press('Tab');
        await expect(control).toBeFocused();
      }
      await page.keyboard.press('ControlOrMeta+a');
      await page.keyboard.insertText('2000');
      await expect(dialog.getByRole('alert')).toBeVisible();
      await expect(page).toHaveURL(/from=2010&to=2020/);
      await expectWithinViewport(page, dialog);

      for (const control of [...(await ratings.all()), language, reset]) {
        await page.keyboard.press('Tab');
        await expect(control).toBeFocused();
      }
      await expect(reset).toBeInViewport({ ratio: 1 });
      expect(await dialog.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(homePage.filtersButton).toBeFocused();
    });
  });
}
