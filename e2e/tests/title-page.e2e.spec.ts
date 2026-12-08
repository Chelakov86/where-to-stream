import { test, expect } from '../fixtures/test-fixtures';
import { WATCH_LINK } from '../helpers/test-data';

test.describe('Title page', () => {
  test('shows title details and cast', async ({ titlePage, page }) => {
    await titlePage.gotoTitle('movie', 550);
    await titlePage.waitForTitle();

    await expect(titlePage.heading).toHaveText('Fight Club');
    await expect(page.getByText('Mischief. Mayhem. Soap.')).toBeVisible();
    await expect(page.getByText('2h 19m')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Genres' })).toContainText('Thriller');
    await expect(titlePage.castSection).toContainText('Edward Norton');
    await expect(titlePage.trailerLink).toHaveAttribute(
      'href',
      'https://www.youtube.com/watch?v=qtRKdVHc-cE'
    );
    await expect(titlePage.trailerLink).toHaveAttribute('target', '_blank');
    await expect(titlePage.trailerLink).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(titlePage.trailerLink.getByText('(opens in a new tab)')).toHaveClass(/sr-only/);
  });

  test('shows where to watch in the user country', async ({ titlePage }) => {
    await titlePage.gotoTitle('movie', 550);

    await expect(titlePage.availabilityHeading).toHaveText('Where to watch in the United States');
    await expect(titlePage.verdict).toContainText('Free to watch');
    await expect(titlePage.availability).toContainText('Stream with a subscription');
    await expect(titlePage.provider('Netflix')).toBeVisible();
    await expect(titlePage.provider('Netflix').getByRole('link')).toHaveCount(0);
    await expect(titlePage.watchOptionsLink).toHaveAttribute('href', WATCH_LINK);
    await expect(titlePage.watchOptionsLink).toHaveAttribute('target', '_blank');
    await expect(titlePage.watchOptionsLink.getByText('(opens in a new tab)')).toHaveClass(
      /sr-only/
    );
  });

  test('keeps the TMDB action inside the panel on narrow screens', async ({ titlePage, page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await titlePage.gotoTitle('movie', 550);
    await expect(titlePage.watchOptionsLink).toBeVisible();
    const action = await titlePage.watchOptionsLink.boundingBox();
    const panel = await titlePage.availability.boundingBox();
    expect(action).not.toBeNull();
    expect(panel).not.toBeNull();
    expect(action!.x).toBeGreaterThanOrEqual(panel!.x);
    expect(action!.x + action!.width).toBeLessThanOrEqual(panel!.x + panel!.width);
    expect(
      await titlePage.watchOptionsLink.evaluate((element) => getComputedStyle(element).whiteSpace)
    ).toBe('normal');
  });

  test('uses the country from the URL', async ({ titlePage }) => {
    await titlePage.gotoTitle('movie', 550, 'DE');

    await expect(titlePage.availabilityHeading).toHaveText('Where to watch in Germany');
    await expect(titlePage.verdict).toContainText('Rent or buy only');
    await expect(titlePage.verdict).toContainText('Available to rent or buy from Apple TV.');
  });

  test('points to other countries when unavailable locally', async ({ titlePage, page }) => {
    await titlePage.gotoTitle('movie', 550, 'FR');

    await expect(titlePage.verdict).toContainText('Not available here');
    await page.getByRole('link', { name: 'See the 3 countries that carry it' }).click();
    await page.waitForURL('**/title/movie/550/countries?country=FR');
  });

  test('goes back to search', async ({ titlePage, page }) => {
    await titlePage.gotoTitle('movie', 550);
    await titlePage.backLink.click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Where can I stream it in the United States?'
    );
  });
});

test.describe('Country comparison', () => {
  test('opens from the title page', async ({ titlePage, countriesPage, page }) => {
    await titlePage.gotoTitle('movie', 550);
    await titlePage.compareLink.click();

    await page.waitForURL('**/title/movie/550/countries?country=US');
    await expect(countriesPage.heading).toHaveText('Fight Club: availability by country');
  });

  test('lists my country first, then pinned countries', async ({ countriesPage }) => {
    await countriesPage.gotoCountries('movie', 550);

    await expect(countriesPage.countryNames).toHaveText([
      'United States',
      'Germany',
      'United Kingdom',
    ]);
    await expect(countriesPage.card('United States')).toContainText('Your country');
  });

  test('pins and unpins countries', async ({ countriesPage, page }) => {
    await countriesPage.gotoCountries('movie', 550);

    await countriesPage.pinButton('Germany').click();
    await expect(countriesPage.countryNames).toHaveText([
      'United States',
      'United Kingdom',
      'Germany',
    ]);
    await expect(countriesPage.pinButton('Germany')).toHaveAttribute('aria-pressed', 'false');

    await page.reload();
    await expect(countriesPage.countryNames).toHaveText([
      'United States',
      'United Kingdom',
      'Germany',
    ]);
  });

  test('filters countries by name and services with polite count status', async ({
    countriesPage,
    page,
  }) => {
    await page.addInitScript(() => localStorage.setItem('wts.services', '[8]'));
    await countriesPage.gotoCountries('movie', 550);

    await expect(countriesPage.filterStatus).toHaveCount(0);

    await countriesPage.filterInput.fill('   ');
    await expect(countriesPage.filterStatus).toHaveCount(0);

    await countriesPage.filterInput.fill('king');
    await expect(countriesPage.countryNames).toHaveText(['United Kingdom']);
    await expect(countriesPage.filterStatus).toHaveText('Showing 1 of 3 countries');

    await countriesPage.filterInput.fill('atlantis');
    await expect(countriesPage.noMatches).toBeVisible();
    await expect(countriesPage.filterStatus).toHaveText('Showing 0 of 3 countries');

    await countriesPage.filterInput.fill('');
    await expect(countriesPage.filterStatus).toHaveCount(0);

    await countriesPage.onMyServicesButton.click();
    await expect(countriesPage.countryNames).toHaveText(['United States', 'United Kingdom']);
    await expect(countriesPage.filterStatus).toHaveText('Showing 2 of 3 countries');

    await countriesPage.onMyServicesButton.click();
    await expect(countriesPage.filterStatus).toHaveCount(0);
  });

  test('keeps vertical spacing above service guidance and visually hides new-tab text', async ({
    countriesPage,
    page,
  }) => {
    await countriesPage.gotoCountries('movie', 550);

    for (const viewport of [
      { width: 1280, height: 720 },
      { width: 375, height: 667 },
    ]) {
      await page.setViewportSize(viewport);
      for (const services of ['[]', '[8]']) {
        await page.evaluate((value) => localStorage.setItem('wts.services', value), services);
        await countriesPage.gotoCountries('movie', 550);

        const filterInputBox = (await countriesPage.filterInput.boundingBox())!;
        const onMyServicesBox = (await countriesPage.onMyServicesButton.boundingBox())!;
        const chooseServicesBox = (await page
          .getByRole('button', { name: 'Choose services', exact: true })
          .boundingBox())!;
        const filterBarBottom = Math.max(
          filterInputBox.y + filterInputBox.height,
          onMyServicesBox.y + onMyServicesBox.height
        );
        let guidanceTop = chooseServicesBox.y;
        if (services === '[]') {
          const guidanceTextBox = (await page
            .getByText('Select your streaming services to use this filter.')
            .boundingBox())!;
          guidanceTop = Math.min(guidanceTextBox.y, chooseServicesBox.y);
        }
        expect(guidanceTop - filterBarBottom).toBeGreaterThanOrEqual(8);
      }
    }

    const tmdbLink = countriesPage.card('United States').getByRole('link', {
      name: 'View watch options on TMDB for the United States (opens in a new tab)',
    });
    await expect(tmdbLink.getByText('(opens in a new tab)')).toHaveClass(/sr-only/);
  });

  test('goes back to the title', async ({ countriesPage, page }) => {
    await countriesPage.gotoCountries('movie', 550, 'DE');
    await countriesPage.backLink.click();
    await page.waitForURL('**/title/movie/550?country=DE');
  });
});
