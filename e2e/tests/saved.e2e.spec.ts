import { test, expect } from '../fixtures/test-fixtures';

test.describe('Saved titles', () => {
  test('shows an empty state', async ({ savedPage, page }) => {
    await savedPage.gotoSaved();

    await expect(savedPage.emptyState).toBeVisible();
    await savedPage.startSearchingLink.click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Where can I stream it in the United States?'
    );
  });

  test('saves a title, updates the header badge, lists it, and removes it', async ({
    homePage,
    titlePage,
    savedPage,
    page,
  }) => {
    await expect(homePage.savedLink).toHaveAccessibleName('Saved titles');
    await expect(homePage.savedLink).toHaveText('');

    await titlePage.gotoTitle('movie', 550);
    await titlePage.saveButton.click();
    await expect(titlePage.saveButton).toHaveText('Saved');
    await expect(titlePage.saveButton).toHaveAttribute('aria-pressed', 'true');
    await expect(homePage.savedLink).toHaveAccessibleName('Saved titles (1 saved)');
    await expect(homePage.savedLink.getByText('1', { exact: true })).toBeVisible();

    await homePage.savedLink.click();
    await expect(savedPage.heading).toBeVisible();
    await expect(savedPage.savedCards).toHaveCount(1);
    await expect(savedPage.savedCards.first()).toContainText('Fight Club');

    await page.reload();
    await expect(savedPage.savedCards).toHaveCount(1);
    await expect(homePage.savedLink).toHaveAccessibleName('Saved titles (1 saved)');

    await savedPage.removeButton('Fight Club').click();
    await expect(savedPage.emptyState).toBeVisible();
    await expect(homePage.savedLink).toHaveAccessibleName('Saved titles');
    await expect(homePage.savedLink).toHaveText('');
  });

  test('opens a saved title and preserves the return path across country comparison', async ({
    titlePage,
    countriesPage,
    savedPage,
    page,
  }) => {
    await titlePage.gotoTitle('movie', 550);
    await titlePage.saveButton.click();

    await page.goto('/saved?country=DE');
    await expect(savedPage.heading).toBeVisible();
    await savedPage.savedCards.getByRole('link', { name: /Fight Club/ }).click();
    await page.waitForURL(
      (url) =>
        url.pathname === '/title/movie/550' &&
        url.searchParams.get('country') === 'DE' &&
        url.searchParams.get('returnTo') === '/saved?country=DE'
    );
    await expect(titlePage.backLink).toHaveText('Back to saved');

    await titlePage.compareButton.click();
    await titlePage.comparisonDialog.getByRole('link', { name: 'Open full page' }).click();
    await expect(countriesPage.heading).toHaveText('Fight Club: availability by country');
    await countriesPage.backLink.click();
    await expect(titlePage.backLink).toHaveText('Back to saved');

    await titlePage.backLink.click();
    await expect(page).toHaveURL(/\/saved\?country=DE$/);
    await expect(savedPage.heading).toBeVisible();
  });
});
