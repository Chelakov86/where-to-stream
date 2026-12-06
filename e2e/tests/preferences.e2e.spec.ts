import { test, expect } from '../fixtures/test-fixtures';
import { sampleProviders } from '../helpers/test-data';

test.describe('My services', () => {
  test('shows the provider API order when changing the country', async ({ homePage, page }) => {
    const [netflix, disneyPlus] = sampleProviders;
    await page.route('**/api/providers?watchRegion=US', (route) =>
      route.fulfill({ json: { providers: [netflix, disneyPlus] } })
    );
    await page.route('**/api/providers?watchRegion=DE', (route) =>
      route.fulfill({
        json: {
          providers: [
            { ...disneyPlus, priority: 1 },
            { ...netflix, priority: 2 },
          ],
        },
      })
    );

    await homePage.openServices();
    const services = homePage.servicesDialog
      .getByRole('list', { name: 'Available services' })
      .getByRole('button');
    await expect(services).toHaveText([netflix.name, disneyPlus.name]);

    await homePage.servicesDialog
      .getByRole('combobox', { name: /^Country: United States/ })
      .click();
    await page.getByRole('option', { name: 'Germany', exact: true }).click();

    await expect(services).toHaveText([disneyPlus.name, netflix.name]);
  });

  test('picks streaming services and remembers them', async ({ homePage, page }) => {
    await homePage.openServices();
    await homePage.toggleService('Netflix');
    await expect(
      homePage.servicesDialog.getByRole('button', { name: 'Netflix', exact: true })
    ).toHaveAttribute('aria-pressed', 'true');
    await homePage.closeDialog();

    await expect(homePage.servicesButton).toHaveAccessibleName('My services (1 selected)');
    await page.reload();
    await expect(homePage.servicesButton).toHaveAccessibleName('My services (1 selected)');
  });

  test('filters popular titles to my services', async ({ homePage, page }) => {
    await homePage.openServices();
    await homePage.toggleService('Netflix');
    await homePage.toggleService('Disney Plus');
    await homePage.closeDialog();

    const request = homePage.nextSearchRequest();
    await homePage.onlyMineSwitch.click();

    await expect(page).toHaveURL(/mine=1/);
    expect(new URL((await request).url()).searchParams.get('providerIds')).toBe('8,337');
    await expect(homePage.resultsHeading).toHaveText('Popular on your services in United States');
  });

  test('tailors empty state when Only my services hides matches and recovers without dropping other filters', async ({
    homePage,
    page,
  }) => {
    await page.addInitScript(() => localStorage.setItem('wts.services', JSON.stringify([8, 337])));
    await page.route('**/api/search?**', async (route) => {
      const params = new URL(route.request().url()).searchParams;
      if (params.has('providerIds')) {
        await route.fulfill({
          json: { page: 1, totalPages: 1, totalResults: 0, results: [] },
        });
        return;
      }
      await route.fulfill({
        json: {
          page: 1,
          totalPages: 1,
          totalResults: 1,
          results: [{ id: 27205, type: 'movie', title: 'Inception', year: 2010, rating: 8.4 }],
        },
      });
    });

    await homePage.goto('q=Inception&type=movie&mine=1');
    await expect(homePage.emptyState).toHaveText('No titles found');
    await expect(homePage.resultsSection).toContainText(
      'Only my services is active for United States.'
    );
    const showAllButton = homePage.resultsSection.getByRole('button', {
      name: 'Show all services',
    });
    const resetButton = homePage.resultsSection.getByRole('button', { name: 'Reset filters' });
    await expect(showAllButton).toBeVisible();
    await expect(resetButton).toBeVisible();

    const recoveryRequest = homePage.nextSearchRequest();
    await showAllButton.click();
    const recoveryParams = new URL((await recoveryRequest).url()).searchParams;
    expect(recoveryParams.get('query')).toBe('Inception');
    expect(recoveryParams.get('type')).toBe('movie');
    expect(recoveryParams.has('providerIds')).toBe(false);
    await expect(page).toHaveURL(/q=Inception/);
    await expect(page).toHaveURL(/type=movie/);
    await expect(page).not.toHaveURL(/mine=1/);
    await expect(homePage.titleCards.first()).toContainText('Inception');
  });

  test('shows when a title is included in my services', async ({ homePage, titlePage }) => {
    await homePage.openServices();
    await homePage.toggleService('Netflix');
    await homePage.closeDialog();

    await titlePage.gotoTitle('movie', 550);
    await expect(titlePage.verdict).toContainText('Included in your services');
    await expect(titlePage.provider('Netflix')).toContainText('(one of your services)');
  });
});

test.describe('Country', () => {
  test('changes and remembers the country', async ({ homePage, page }) => {
    const request = homePage.nextSearchRequest();
    await homePage.chooseCountry('Germany');

    await expect(homePage.heroHeading).toHaveText('Where can I stream it in Germany?');
    await expect(homePage.resultsHeading).toHaveText('Popular in Germany');
    expect(new URL((await request).url()).searchParams.get('watchRegion')).toBe('DE');

    await page.reload();
    await expect(homePage.heroHeading).toHaveText('Where can I stream it in Germany?');
  });

  test('lists pinned countries first', async ({ homePage, page }) => {
    await homePage.countryButton.click();
    const pinned = page.locator('[cmdk-group]').filter({ hasText: 'Pinned' });
    await expect(pinned.getByRole('option')).toHaveText([
      'Germany',
      'United Kingdom',
      'United States',
      'Canada',
    ]);
  });

  test('honours and updates a country in the URL', async ({ homePage, page }) => {
    await homePage.goto('country=GB');
    await expect(homePage.resultsHeading).toHaveText('Popular in United Kingdom');

    await homePage.chooseCountry('Canada');
    await expect(page).toHaveURL(/country=CA/);
    await expect(homePage.resultsHeading).toHaveText('Popular in Canada');
  });
});

test.describe('Unavailable browser storage', () => {
  test('keeps service choices across client navigation and warns inside the picker', async ({
    homePage,
    page,
  }) => {
    await page.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException('Storage unavailable', 'QuotaExceededError');
      };
    });
    await homePage.openServices();
    await homePage.toggleService('Netflix');
    await expect(
      homePage.servicesDialog.getByRole('status').filter({ hasText: 'only for this session' })
    ).toContainText('only for this session');
    await expect(
      homePage.servicesDialog.getByRole('button', { name: 'Netflix', exact: true })
    ).toHaveAttribute('aria-pressed', 'true');
    await homePage.closeDialog();
    await expect(homePage.servicesButton).toHaveAccessibleName('My services (1 selected)');
    await page.getByRole('link', { name: 'Saved titles', exact: true }).click();
    await expect(page).toHaveURL(/\/saved/);
    await expect(homePage.servicesButton).toHaveAccessibleName('My services (1 selected)');
    await homePage.openServices();
    await expect(
      homePage.servicesDialog.getByRole('button', { name: 'Netflix', exact: true })
    ).toHaveAttribute('aria-pressed', 'true');
    await homePage.closeDialog();
    await page.reload();
    await expect(homePage.servicesButton).toHaveAccessibleName('My services (0 selected)');
    await expect(page.getByText(/only for this session/)).toHaveCount(0);
  });
});
