import { test, expect } from '../fixtures/test-fixtures';
import { mockSearch, setupDefaultMocks } from '../helpers/api-mock';
import { sampleSearchResults } from '../helpers/test-data';

test.describe('Search Functionality', () => {
  test('loads cleanly with favicon, valid Permissions-Policy, and eager first-row posters', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const policyOrLcpWarnings: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      const text = msg.text();
      if (msg.type() === 'error') {
        consoleErrors.push(text);
      }
      if (/permissions-policy|interest-cohort|largest contentful paint/i.test(text)) {
        policyOrLcpWarnings.push(`[${msg.type()}] ${text}`);
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await setupDefaultMocks(page);
    const sevenResults = [
      ...sampleSearchResults,
      {
        ...sampleSearchResults[0],
        id: 680,
        title: 'Pulp Fiction',
        year: 1994,
        posterUrl: 'https://image.tmdb.org/t/p/w342/pulp.jpg',
      },
      {
        ...sampleSearchResults[1],
        id: 1399,
        title: 'Game of Thrones',
        year: 2011,
        posterUrl: 'https://image.tmdb.org/t/p/w342/got.jpg',
      },
      {
        ...sampleSearchResults[0],
        id: 155,
        title: 'The Dark Knight',
        year: 2008,
        posterUrl: 'https://image.tmdb.org/t/p/w342/tdk.jpg',
      },
    ];
    await mockSearch(page, sevenResults);

    const response = await page.goto('/');
    expect(response?.status()).toBe(200);

    const permissionsPolicy = response?.headers()['permissions-policy'];
    expect(permissionsPolicy).toBe('camera=(), microphone=(), geolocation=()');
    expect(permissionsPolicy).not.toContain('interest-cohort');

    const cards = page.locator('section[aria-labelledby="results-heading"] ul > li');
    await expect(cards).toHaveCount(7);

    const loadingAttrs = await cards
      .locator('img')
      .evaluateAll((imgs) => imgs.map((img) => img.getAttribute('loading')));
    expect(loadingAttrs).toEqual(['eager', 'eager', 'eager', 'eager', 'eager', 'lazy', 'lazy']);

    const faviconResponse = await page.request.get('/favicon.ico');
    expect(faviconResponse.status()).toBe(200);
    expect((await faviconResponse.body()).byteLength).toBeGreaterThan(0);

    const iconHrefs = await page
      .locator('head link[rel="icon"]')
      .evaluateAll((links) =>
        links
          .map((link) => link.getAttribute('href'))
          .filter((href): href is string => Boolean(href))
      );
    expect(iconHrefs.length).toBeGreaterThan(0);
    expect(iconHrefs.some((href) => href.includes('icon.svg'))).toBe(true);
    for (const href of iconHrefs) {
      const iconResponse = await page.request.get(href);
      expect(iconResponse.status()).toBe(200);
      expect((await iconResponse.body()).byteLength).toBeGreaterThan(0);
    }

    expect(consoleErrors).toEqual([]);
    expect(policyOrLcpWarnings).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('shows popular titles in the user country before searching', async ({ homePage }) => {
    await expect(homePage.heroHeading).toHaveText('Where can I stream it in the United States?');
    await expect(homePage.resultsHeading).toHaveText('Popular in the United States');
    await homePage.waitForResults();
    await expect(homePage.titleCards).toHaveCount(sampleSearchResults.length);
  });

  test('requests popular titles for the country', async ({ homePage }) => {
    const request = homePage.nextSearchRequest();
    await homePage.goto();
    const params = new URL((await request).url()).searchParams;

    expect(params.get('query')).toBe('');
    expect(params.get('watchRegion')).toBe('US');
    expect(params.get('sort')).toBe('popularity');
  });

  test('searches as you type and keeps the query in the URL', async ({ homePage, page }) => {
    await homePage.search('Fight Club');

    await expect(homePage.resultsHeading).toHaveText('Results for “Fight Club”');
    await homePage.waitForResults();
    expect(new URL(page.url()).searchParams.get('q')).toBe('Fight Club');
  });

  test('opens a title from the results', async ({ homePage, page }) => {
    await homePage.waitForResults();
    await homePage.openTitleCard('Fight Club');

    await page.waitForURL(
      (url) =>
        url.pathname === '/title/movie/550' &&
        url.searchParams.get('country') === 'US' &&
        url.searchParams.has('returnTo')
    );
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fight Club');
  });

  test('shows a no results message', async ({ homePage }) => {
    await homePage.search('nonexistent movie');
    await expect(homePage.emptyState).toHaveText('No titles found');
  });

  test('restores a search from a shared URL', async ({ homePage }) => {
    await homePage.goto('q=Breaking&type=tv');

    await expect(homePage.searchInput).toHaveValue('Breaking');
    await expect(homePage.resultsHeading).toHaveText('Results for “Breaking”');
    await expect(homePage.typeGroup.getByRole('button', { name: 'Series' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  test('clears the search back to popular titles', async ({ homePage, page }) => {
    await homePage.search('Fight Club');
    await homePage.clearSearchButton.click();

    await expect(homePage.resultsHeading).toHaveText('Popular in the United States');
    expect(new URL(page.url()).searchParams.has('q')).toBe(false);
  });

  test('paginates through results', async ({ homePage, page }) => {
    await mockSearch(page, sampleSearchResults, { totalPages: 3 });
    await homePage.goto('q=test');
    await homePage.waitForResults();

    await expect(homePage.previousPageButton).toBeDisabled();
    await homePage.nextPageButton.click();
    await expect(page).toHaveURL(/page=2/);
    await expect(homePage.pagination).toContainText('Page 2 of 3');

    await homePage.nextPageButton.click();
    await expect(homePage.pagination).toContainText('Page 3 of 3');
    await expect(homePage.nextPageButton).toBeDisabled();

    await page.goBack();
    await expect(homePage.pagination).toContainText('Page 2 of 3');
  });
});
