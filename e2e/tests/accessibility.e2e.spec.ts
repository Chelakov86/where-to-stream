import { test, expect } from '../fixtures/test-fixtures';
import { mockSearchError } from '../helpers/api-mock';

test.describe('Accessibility', () => {
  test('has landmarks and a single page heading', async ({ homePage, page }) => {
    await expect(homePage.header).toBeVisible();
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.getByRole('contentinfo')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  });

  test('labels the header controls', async ({ homePage }) => {
    await expect(homePage.savedLink).toBeVisible();
    await expect(homePage.servicesButton).toHaveAccessibleName('My services (0 selected)');
    await expect(homePage.countryButton).toHaveAccessibleName(
      'Country: United States. Change country'
    );
  });

  test('exposes combobox semantics on the search box', async ({ homePage, page }) => {
    const input = homePage.searchInput;
    await expect(input).toHaveAttribute('aria-autocomplete', 'list');
    await expect(input).toHaveAttribute('aria-controls', 'search-suggestions');
    await expect(input).toHaveAttribute('aria-expanded', 'false');

    await homePage.typeSearchQuery('Fig');
    await expect(homePage.suggestionList).toHaveAttribute('role', 'listbox');
    await expect(input).toHaveAttribute('aria-expanded', 'true');

    await page.keyboard.press('ArrowDown');
    const firstId = await homePage.suggestions.first().getAttribute('id');
    await expect(input).toHaveAttribute('aria-activedescendant', firstId!);
  });

  test('uses pressed state for toggle buttons', async ({ homePage }) => {
    const all = homePage.typeGroup.getByRole('button', { name: 'All' });
    const series = homePage.typeGroup.getByRole('button', { name: 'Series' });
    await expect(all).toHaveAttribute('aria-pressed', 'true');
    await expect(series).toHaveAttribute('aria-pressed', 'false');
  });

  test('traps the services dialog and returns focus on close', async ({ homePage, page }) => {
    await homePage.openServices();
    await expect(
      homePage.servicesDialog.getByRole('searchbox', { name: 'Search services' })
    ).toBeFocused();
    await expect(homePage.servicesDialog).toHaveAccessibleDescription(
      /Pick what you already pay for/
    );

    await homePage.closeDialog();
    await expect(homePage.servicesDialog).toBeHidden();
    await expect(homePage.servicesButton).toBeFocused();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('announces load failures as alerts', async ({ homePage, page }) => {
    await mockSearchError(page, 500);
    await homePage.goto();
    await expect(homePage.errorAlert).toBeVisible();
  });

  test('labels availability on the title page', async ({ titlePage, page }) => {
    await titlePage.gotoTitle('movie', 550);
    await expect(
      page.getByRole('region', { name: /Where to watch in the United States/ })
    ).toBeVisible();
    await expect(titlePage.verdict).toBeVisible();
  });

  test('traps focus in the country comparison dialog and returns focus on close', async ({
    titlePage,
    page,
  }) => {
    await titlePage.gotoTitle('movie', 550);
    await titlePage.compareButton.click();

    const dialog = titlePage.comparisonDialog;
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAccessibleDescription(/Listed in 3 countries/);
    await expect(dialog.getByLabel('Filter countries')).toBeFocused();

    await page.keyboard.press('Shift+Tab');
    const staysInside = await dialog.evaluate((el) => el.contains(document.activeElement));
    expect(staysInside).toBe(true);

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(titlePage.compareButton).toBeFocused();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('names the country picker dialog and search combobox', async ({ homePage, page }) => {
    await homePage.countryButton.click();

    await expect(homePage.countryDialog).toBeVisible();
    await expect(homePage.countrySearchInput).toBeVisible();
    await expect(homePage.countrySearchInput).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(homePage.countryDialog).toBeHidden();
    await expect(homePage.countryButton).toBeFocused();
  });

  test('names the filters dialog and keeps keyboard focus inside it after Reset filters', async ({
    homePage,
    page,
  }) => {
    await homePage.goto('genre=28');
    await homePage.openFilters();

    const dialog = homePage.filtersPopover;
    await expect(dialog).toBeVisible();

    const resetButton = dialog.getByRole('button', { name: 'Reset filters' });
    await resetButton.focus();
    await page.keyboard.press('Enter');

    await expect(page).not.toHaveURL(/genre=/);
    await expect(resetButton).toHaveCount(0);

    const activeInsideDialog = await dialog.evaluate((el) => el.contains(document.activeElement));
    expect(activeInsideDialog).toBe(true);
    await expect(dialog.getByRole('button', { name: 'Action', exact: true })).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(homePage.filtersButton).toBeFocused();
  });

  test('retains focus inside Filters after Reset filters across genre loading, error, and empty states', async ({
    homePage,
    page,
  }) => {
    const dialog = homePage.filtersPopover;
    const resetButton = dialog.getByRole('button', { name: 'Reset filters' });

    // Loading state: focuses Year from while genres request is still pending
    let releaseGenres!: () => void;
    await page.route('**/api/genres', async (route) => {
      await new Promise<void>((resolve) => {
        releaseGenres = resolve;
      });
      await route.fulfill({ json: { movie: [], tv: [] } });
    });
    await homePage.goto('rating=7');
    await homePage.openFilters();
    await expect(dialog.getByRole('status')).toHaveText('Loading genres…');

    await resetButton.focus();
    await page.keyboard.press('Enter');

    await expect(resetButton).toHaveCount(0);
    await expect(dialog.getByRole('textbox', { name: 'Year from' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(homePage.filtersButton).toBeFocused();
    releaseGenres();

    // Error state: focuses Retry genres
    await page.unroute('**/api/genres');
    await page.route('**/api/genres', (route) =>
      route.fulfill({ status: 502, json: { error: 'down' } })
    );
    await homePage.goto('rating=7');
    await homePage.openFilters();

    await resetButton.focus();
    await page.keyboard.press('Enter');

    await expect(resetButton).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Retry genres' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(homePage.filtersButton).toBeFocused();

    // Empty state: focuses Year from
    await page.unroute('**/api/genres');
    await page.route('**/api/genres', (route) => route.fulfill({ json: { movie: [], tv: [] } }));
    await homePage.goto('rating=7');
    await homePage.openFilters();

    await resetButton.focus();
    await page.keyboard.press('Enter');

    await expect(resetButton).toHaveCount(0);
    await expect(dialog.getByRole('textbox', { name: 'Year from' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(homePage.filtersButton).toBeFocused();
  });

  test('moves focus to main content via the skip link and keeps one main landmark per route', async ({
    homePage,
    page,
  }) => {
    await page.keyboard.press('Tab');
    await expect(homePage.skipToMainLink).toBeFocused();
    await expect(homePage.skipToMainLink).toBeVisible();

    const [skipZIndex, headerZIndex] = await Promise.all([
      homePage.skipToMainLink.evaluate((el) => Number(getComputedStyle(el).zIndex)),
      homePage.header.evaluate((el) => Number(getComputedStyle(el).zIndex)),
    ]);
    expect(skipZIndex).toBeGreaterThan(headerZIndex);

    await page.keyboard.press('Enter');
    const main = page.getByRole('main');
    await expect(main).toHaveCount(1);
    await expect(main).toHaveAttribute('id', 'main-content');
    await expect(main).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(homePage.searchInput).toBeFocused();

    for (const path of [
      '/saved',
      '/title/movie/550',
      '/title/movie/550/countries',
      '/title/person/1',
      '/unknown-route',
    ]) {
      await page.goto(path);
      await expect(page.getByRole('main')).toHaveCount(1);
      await expect(page.getByRole('main')).toHaveAttribute('id', 'main-content');
      await expect(page.getByRole('link', { name: 'Skip to main content' })).toHaveAttribute(
        'href',
        '#main-content'
      );
    }
  });
});
