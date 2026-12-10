import { test, expect } from '../fixtures/test-fixtures';
import { mockTitleDetails } from '../helpers/api-mock';
import { sampleTitleDetails, WATCH_LINK } from '../helpers/test-data';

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

  test('renders 3:4 top-aligned cast portraits, missing-photo fallbacks, and 2-line character clamping without overflow', async ({
    titlePage,
    page,
  }) => {
    const longRole = 'Tyler Durden, Underground Soap Salesman and Fight Club Co-Founder';
    await mockTitleDetails(page, {
      ...sampleTitleDetails,
      cast: [
        sampleTitleDetails.cast[0],
        { id: 287, name: 'Brad Pitt', character: longRole },
        { id: 1283, name: 'Helena Bonham Carter', character: 'Marla Singer' },
        { id: 7470, name: 'Meat Loaf', character: 'Robert "Bob" Paulson' },
        { id: 7499, name: 'Jared Leto', character: 'Angel Face' },
        { id: 7471, name: 'Zach Grenier', character: 'Richard Chesler' },
      ],
    });

    await titlePage.gotoTitle('movie', 550);
    await titlePage.waitForTitle();

    const cards = titlePage.castSection.getByRole('listitem');
    await expect(cards).toHaveCount(6);

    const firstImg = cards.nth(0).locator('img');
    await expect(firstImg).toBeVisible();
    await expect(firstImg).toHaveCSS('object-fit', 'cover');
    await expect(firstImg).toHaveCSS('object-position', '50% 0%');

    const fallbackCard = cards.nth(1);
    await expect(fallbackCard.locator('img')).toHaveCount(0);
    const fallbackPlaceholder = fallbackCard.locator('[aria-hidden="true"]').first();
    await expect(fallbackPlaceholder).toBeVisible();
    await expect(fallbackPlaceholder.locator('svg')).toBeVisible();

    const roleText = fallbackCard.getByText(longRole);
    await expect(roleText).toHaveCSS('-webkit-line-clamp', '2');
    await expect(roleText).toHaveCSS('overflow', 'hidden');

    for (const viewport of [
      { width: 1280, height: 800 },
      { width: 768, height: 1024 },
      { width: 375, height: 667 },
    ]) {
      await page.setViewportSize(viewport);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect(overflow).toBeLessThanOrEqual(0);

      const frameBox = (await cards.nth(0).locator('a > div').boundingBox())!;
      expect(frameBox.width / frameBox.height).toBeCloseTo(0.75, 1);

      const secondCardBox = (await cards.nth(1).boundingBox())!;
      const firstCardBox = (await cards.nth(0).boundingBox())!;
      expect(Math.abs(firstCardBox.width - secondCardBox.width)).toBeLessThanOrEqual(2);
      expect(Math.abs(firstCardBox.height - secondCardBox.height)).toBeLessThanOrEqual(2);
    }
  });

  test('shows where to watch in the user country', async ({ titlePage }) => {
    await titlePage.gotoTitle('movie', 550);

    await expect(titlePage.availabilityHeading).toHaveText('Where to watch in the United States');
    await expect(titlePage.verdict).toContainText('Free to watch');
    await expect(titlePage.availability).toContainText('Stream with a subscription');
    await expect(titlePage.provider('Netflix')).toBeVisible();
    await expect(titlePage.watchOptionsLink).toHaveAttribute('href', WATCH_LINK);
    await expect(titlePage.watchOptionsLink).toHaveAttribute('target', '_blank');
  });

  test('opens the direct streaming service when a provider link is activated by keyboard', async ({
    titlePage,
    page,
    context,
  }) => {
    const netflixSearchUrl = 'https://www.netflix.com/search?q=Fight%20Club';
    await context.route('https://www.netflix.com/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<h1>Netflix Search</h1>' })
    );
    await titlePage.gotoTitle('movie', 550);
    const netflix = titlePage.provider('Netflix').getByRole('link', {
      name: 'Netflix (search on Netflix, opens in a new tab)',
    });
    await expect(netflix).toHaveAttribute('href', netflixSearchUrl);
    await expect(netflix).toHaveAttribute('rel', 'noopener noreferrer');
    const borderColor = await netflix.evaluate((element) => getComputedStyle(element).borderColor);
    await netflix.hover();
    await expect(netflix).not.toHaveCSS('border-color', borderColor);

    await titlePage.compareButton.focus();
    await page.keyboard.press('Tab');
    await expect(netflix).toBeFocused();
    await expect(netflix).toHaveCSS('outline-style', 'solid');
    await expect(netflix).toHaveCSS('outline-width', '2px');
    const [watchPage] = await Promise.all([
      page.waitForEvent('popup'),
      page.keyboard.press('Enter'),
    ]);
    await expect(watchPage).toHaveURL(netflixSearchUrl);
    await expect(page).toHaveURL('/title/movie/550');
  });

  test.describe('on a narrow touch screen', () => {
    test.use({ hasTouch: true, viewport: { width: 320, height: 740 } });

    test('keeps watch links within the panel and offers a 44px provider target', async ({
      titlePage,
      page,
      context,
    }) => {
      const netflixSearchUrl = 'https://www.netflix.com/search?q=Fight%20Club';
      await context.route('https://www.netflix.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: '<h1>Netflix Search</h1>' })
      );
      await titlePage.gotoTitle('movie', 550);
      const providerLink = titlePage.provider('Netflix').getByRole('link');
      await expect(providerLink).toBeVisible();
      await expect(titlePage.watchOptionsLink).toBeVisible();
      const panel = (await titlePage.availability.boundingBox())!;
      for (const link of [providerLink, titlePage.watchOptionsLink]) {
        const bounds = (await link.boundingBox())!;
        expect(bounds.x).toBeGreaterThanOrEqual(panel.x);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(panel.x + panel.width);
      }
      expect((await providerLink.boundingBox())!.height).toBeGreaterThanOrEqual(44);

      const [watchPage] = await Promise.all([page.waitForEvent('popup'), providerLink.tap()]);
      await expect(watchPage).toHaveURL(netflixSearchUrl);
    });
  });

  test('uses the country and watch options from the URL', async ({ titlePage, page }) => {
    const germanWatchLink = `${WATCH_LINK}?locale=DE`;
    const indieStream = { id: 99999, name: 'Indie Stream' };
    await mockTitleDetails(page, {
      ...sampleTitleDetails,
      availability: {
        ...sampleTitleDetails.availability,
        DE: {
          ...sampleTitleDetails.availability.DE,
          watchLink: germanWatchLink,
          rent: [...sampleTitleDetails.availability.DE.rent, indieStream],
        },
      },
    });
    await titlePage.gotoTitle('movie', 550, 'DE');

    await expect(titlePage.availabilityHeading).toHaveText('Where to watch in Germany');
    await expect(titlePage.verdict).toContainText('Rent or buy only');
    await expect(titlePage.verdict).toContainText(
      'Available to rent or buy from Apple TV, Indie Stream.'
    );
    const appleLinks = titlePage.provider('Apple TV').getByRole('link');
    await expect(appleLinks).toHaveCount(2);
    for (const link of await appleLinks.all()) {
      await expect(link).toHaveAttribute(
        'href',
        'https://tv.apple.com/de/search?term=Fight%20Club'
      );
    }
    await expect(
      titlePage.provider('Indie Stream').getByRole('link', {
        name: 'Indie Stream (view watch options on TMDB, opens in a new tab)',
      })
    ).toHaveAttribute('href', germanWatchLink);
    await expect(titlePage.watchOptionsLink).toHaveAttribute('href', germanWatchLink);
  });

  test('keeps mapped providers directly linked and leaves unmapped providers unlinked when the active country has no watch link', async ({
    titlePage,
    page,
  }) => {
    const indieStream = { id: 99999, name: 'Indie Stream' };
    await mockTitleDetails(page, {
      ...sampleTitleDetails,
      availability: {
        ...sampleTitleDetails.availability,
        GB: {
          ...sampleTitleDetails.availability.GB,
          watchLink: undefined,
          flatrate: [...sampleTitleDetails.availability.GB.flatrate, indieStream],
        },
      },
    });
    await titlePage.gotoTitle('movie', 550, 'GB');

    await expect(
      titlePage.provider('Netflix').getByRole('link', {
        name: 'Netflix (search on Netflix, opens in a new tab)',
      })
    ).toHaveAttribute('href', 'https://www.netflix.com/search?q=Fight%20Club');
    await expect(titlePage.provider('Indie Stream')).toBeVisible();
    await expect(titlePage.provider('Indie Stream').getByRole('link')).toHaveCount(0);
    await expect(titlePage.watchOptionsLink).toHaveCount(0);
    await expect(titlePage.availability).toContainText('Availability data from TMDB / JustWatch.');
  });

  test('opens comparison dialog from unavailable CTA without leaving the title page', async ({
    titlePage,
    page,
  }) => {
    await titlePage.gotoTitle('movie', 550, 'FR');

    await expect(titlePage.verdict).toContainText('Not available here');
    const unavailableCta = page.getByRole('button', { name: 'See the 3 countries that carry it' });
    await unavailableCta.click();

    await expect(titlePage.comparisonDialog).toBeVisible();
    await expect(page).toHaveURL(/\/title\/movie\/550\?country=FR$/);
    await expect(titlePage.comparisonDialog.getByLabel('Filter countries')).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(titlePage.comparisonDialog).toBeHidden();
    await expect(unavailableCta).toBeFocused();
  });

  test('goes back to search', async ({ titlePage, page }) => {
    await titlePage.gotoTitle('movie', 550);
    await titlePage.backLink.click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Where can I stream it in the United States?'
    );
  });

  test('browses a cast member filmography with carried-over filters, refines with search/filters, and dismisses the actor chip', async ({
    homePage,
    titlePage,
    page,
  }) => {
    const searchRequests: URLSearchParams[] = [];
    await page.route('**/api/search*', async (route) => {
      const url = new URL(route.request().url());
      if (url.searchParams.get('mode') !== 'autocomplete') {
        searchRequests.push(url.searchParams);
      }
      await route.fallback();
    });

    await page.addInitScript(() => localStorage.setItem('wts.services', '[8]'));
    await page.goto('/?q=fight&type=movie&genre=18&mine=1&country=DE');
    await homePage.waitForResults();

    await homePage.openTitleCard('Fight Club');
    await titlePage.waitForTitle();

    const castLink = titlePage.castSection.getByRole('link', { name: /Edward Norton/ });
    await expect(castLink).toBeVisible();
    await castLink.focus();
    await expect(castLink).toBeFocused();

    searchRequests.length = 0;
    await page.keyboard.press('Enter');

    await page.waitForURL(
      (url) => url.pathname === '/' && url.searchParams.get('person') === '819'
    );
    const landedUrl = new URL(page.url());
    expect(landedUrl.searchParams.get('person')).toBe('819');
    expect(landedUrl.searchParams.get('personName')).toBe('Edward Norton');
    expect(landedUrl.searchParams.get('type')).toBe('movie');
    expect(landedUrl.searchParams.get('genre')).toBe('18');
    expect(landedUrl.searchParams.get('mine')).toBe('1');
    expect(landedUrl.searchParams.get('country')).toBe('DE');
    expect(landedUrl.searchParams.get('q')).toBeNull();
    expect(landedUrl.searchParams.get('page')).toBeNull();

    await expect(page.getByRole('heading', { level: 2 })).toHaveText(
      'Featuring Edward Norton on your services in Germany'
    );
    const actorChip = page.getByRole('button', { name: /Featuring Edward Norton/ });
    await expect(actorChip).toBeVisible();

    await expect.poll(() => searchRequests.length).toBeGreaterThan(0);
    const initialParams = searchRequests[searchRequests.length - 1];
    expect(initialParams.get('personId')).toBe('819');
    expect(initialParams.get('type')).toBe('movie');
    expect(initialParams.get('genreIds')).toBe('18');
    expect(initialParams.get('providerIds')).toBe('8');
    expect(initialParams.get('watchRegion')).toBe('DE');

    // Refine within the actor's filmography using search query and media type toggle
    await homePage.search('Fight');
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(
      'Results for “Fight” featuring Edward Norton'
    );
    await expect.poll(() => searchRequests[searchRequests.length - 1]?.get('query')).toBe('Fight');
    expect(searchRequests[searchRequests.length - 1].get('personId')).toBe('819');

    await page.getByRole('button', { name: 'All', exact: true }).click();
    await expect.poll(() => new URL(page.url()).searchParams.get('type')).toBeNull();
    expect(new URL(page.url()).searchParams.get('person')).toBe('819');

    // Result cards carry the actor filter in returnTo
    const firstResultHref = await homePage.titleCards.first().getAttribute('href');
    const resultReturnTo = new URL(firstResultHref!, 'https://app.test').searchParams.get(
      'returnTo'
    );
    expect(resultReturnTo).toContain('person=819');
    expect(resultReturnTo).toContain('personName=Edward+Norton');

    // Dismissing the actor chip cleanly returns to normal search state
    await actorChip.click();
    await expect(actorChip).toBeHidden();
    await expect(page.getByRole('heading', { level: 2 })).toHaveText('Results for “Fight”');
    const clearedUrl = new URL(page.url());
    expect(clearedUrl.searchParams.get('person')).toBeNull();
    expect(clearedUrl.searchParams.get('personName')).toBeNull();
    await expect.poll(() => searchRequests[searchRequests.length - 1]?.get('personId')).toBeNull();
  });

  test('defaults Only my services on when clicking a cast card from a direct title visit with configured services', async ({
    titlePage,
    page,
  }) => {
    await page.addInitScript(() => localStorage.setItem('wts.services', '[8]'));
    await titlePage.gotoTitle('movie', 550, 'DE');
    await titlePage.waitForTitle();

    await titlePage.castSection.getByRole('link', { name: /Brad Pitt/ }).click();
    await page.waitForURL(
      (url) => url.pathname === '/' && url.searchParams.get('person') === '287'
    );

    const landedUrl = new URL(page.url());
    expect(landedUrl.searchParams.get('personName')).toBe('Brad Pitt');
    expect(landedUrl.searchParams.get('mine')).toBe('1');
    expect(landedUrl.searchParams.get('country')).toBe('DE');
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(
      'Featuring Brad Pitt on your services in Germany'
    );
  });
});

test.describe('Country comparison', () => {
  test('shows priority-based smart trigger copy for other countries', async ({
    titlePage,
    page,
  }) => {
    await titlePage.gotoTitle('movie', 550, 'US');
    await expect(titlePage.compareButton).toHaveText('Stream in 1 other country');

    await titlePage.gotoTitle('movie', 550, 'DE');
    await expect(titlePage.compareButton).toHaveText('Stream in 2 other countries');

    await page.evaluate(() => localStorage.setItem('wts.services', '[8]'));
    await titlePage.gotoTitle('movie', 550, 'DE');
    await expect(titlePage.compareButton).toHaveText('On your services in 2 other countries');

    for (const viewport of [
      { width: 320, height: 667 },
      { width: 375, height: 667 },
      { width: 768, height: 1024 },
      { width: 1280, height: 800 },
    ]) {
      await page.setViewportSize(viewport);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect(overflow).toBeLessThanOrEqual(0);
      const panelBox = (await titlePage.availability.boundingBox())!;
      const buttonBox = (await titlePage.compareButton.boundingBox())!;
      expect(buttonBox.x).toBeGreaterThanOrEqual(panelBox.x);
      expect(buttonBox.x + buttonBox.width).toBeLessThanOrEqual(panelBox.x + panelBox.width);
    }

    await titlePage.compareButton.click();
    const dialog = titlePage.comparisonDialog;
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Filter countries')).toHaveValue('');
    await expect(dialog.getByRole('button', { name: 'Stream / Free only' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    await expect(dialog.getByRole('button', { name: 'On my services' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    await expect(dialog.locator('ul > li').getByRole('heading', { level: 3 })).toHaveCount(3);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    await titlePage.gotoTitle('movie', 550, 'US');
    await expect(titlePage.compareButton).toHaveText('On your services in 1 other country');

    await mockTitleDetails(page, {
      ...sampleTitleDetails,
      availability: {
        US: sampleTitleDetails.availability.US,
        DE: sampleTitleDetails.availability.DE,
      },
    });
    await titlePage.gotoTitle('movie', 550, 'US');
    await expect(titlePage.compareButton).toHaveText('Compare 2 countries');
  });

  test('opens an in-page comparison dialog with search, filters, pinning, and focus return', async ({
    titlePage,
    countriesPage,
    page,
  }) => {
    await page.addInitScript(() => localStorage.setItem('wts.services', '[8]'));
    await titlePage.gotoTitle('movie', 550, 'US');

    await expect(titlePage.compareButton).toHaveText('On your services in 1 other country');
    await titlePage.compareButton.click();

    const dialog = titlePage.comparisonDialog;
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(/\/title\/movie\/550\?country=US$/);

    const filterInput = dialog.getByLabel('Filter countries');
    await expect(filterInput).toBeFocused();

    const countryNames = dialog.locator('ul > li').getByRole('heading', { level: 3 });
    await expect(countryNames).toHaveText(['United States', 'Germany', 'United Kingdom']);

    const dialogUsCard = dialog
      .locator('ul > li')
      .filter({ has: page.getByRole('heading', { name: 'United States', exact: true }) });
    await expect(
      dialogUsCard.getByRole('link', { name: 'Netflix (search on Netflix, opens in a new tab)' })
    ).toHaveAttribute('href', 'https://www.netflix.com/search?q=Fight%20Club');

    const dialogDeCard = dialog
      .locator('ul > li')
      .filter({ has: page.getByRole('heading', { name: 'Germany', exact: true }) });
    await expect(
      dialogDeCard
        .getByRole('link', { name: 'Apple TV (search on Apple TV, opens in a new tab)' })
        .first()
    ).toHaveAttribute('href', 'https://tv.apple.com/de/search?term=Fight%20Club');

    const streamFree = dialog.getByRole('button', { name: 'Stream / Free only' });
    await streamFree.click();
    await expect(streamFree).toHaveAttribute('aria-pressed', 'true');
    await expect(countryNames).toHaveText(['United States', 'United Kingdom']);
    await expect(dialog.getByRole('status')).toHaveText('Showing 2 of 3 countries');

    await filterInput.fill('King');
    await expect(countryNames).toHaveText(['United Kingdom']);
    await expect(dialog.getByRole('status')).toHaveText('Showing 1 of 3 countries');

    const onMyServices = dialog.getByRole('button', { name: 'On my services' });
    await onMyServices.click();
    await expect(onMyServices).toHaveAttribute('aria-pressed', 'true');
    await expect(countryNames).toHaveText(['United Kingdom']);

    await filterInput.fill('');
    await streamFree.click();
    await onMyServices.click();
    await expect(dialog.getByRole('status')).toHaveCount(0);

    await dialog.getByRole('button', { name: 'Unpin Germany' }).click();
    await expect(countryNames).toHaveText(['United States', 'United Kingdom', 'Germany']);

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(titlePage.compareButton).toBeFocused();

    await titlePage.compareButton.click();
    await dialog.getByRole('link', { name: 'Open full page' }).click();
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

  test('filters countries by name, Stream / Free only, and services with polite count status', async ({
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

    await countriesPage.streamFreeButton.click();
    await expect(countriesPage.streamFreeButton).toHaveAttribute('aria-pressed', 'true');
    await expect(countriesPage.countryNames).toHaveText(['United States', 'United Kingdom']);
    await expect(countriesPage.filterStatus).toHaveText('Showing 2 of 3 countries');

    await countriesPage.filterInput.fill('German');
    await expect(countriesPage.noMatches).toBeVisible();
    await expect(countriesPage.filterStatus).toHaveText('Showing 0 of 3 countries');

    await countriesPage.filterInput.fill('');
    await countriesPage.streamFreeButton.click();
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
