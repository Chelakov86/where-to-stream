import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import CountriesView from '@/app/views/CountriesView';
import { clearApiResourceCache } from '@/app/hooks/useApiResource';
import { mockMovie, mockTv } from '../mocks';

jest.mock('next/navigation', () => ({
  useSearchParams: () => null,
}));

const mockFetch = (reply: { ok: boolean; status?: number; body?: unknown }) => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: reply.ok,
    status: reply.status ?? 200,
    json: async () => reply.body,
  }) as unknown as typeof fetch;
};

describe('CountriesView', () => {
  beforeEach(() => {
    clearApiResourceCache();
    localStorage.clear();
    localStorage.setItem('wts.country', '"US"');
    localStorage.setItem('wts.pinnedCountries', '["US"]');
  });

  it('shows a loading state before availability loads', () => {
    mockFetch({ ok: true, body: mockMovie });
    render(<CountriesView type="movie" id={550} />);
    expect(screen.getByRole('status', { name: 'Loading availability' })).toBeInTheDocument();
  });

  it('lists every country carrying the title, with the user country marked', async () => {
    mockFetch({ ok: true, body: mockMovie });
    render(<CountriesView type="movie" id={550} />);

    expect(
      await screen.findByRole('heading', { name: 'Fight Club: availability by country' })
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'United States' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'United Kingdom' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Germany' })).toBeInTheDocument();
    expect(screen.getByText('Your country')).toBeInTheDocument();
  });

  it('filters countries by name and announces the filtered count', async () => {
    mockFetch({ ok: true, body: mockMovie });
    render(<CountriesView type="movie" id={550} />);

    await screen.findByRole('heading', { name: 'United States' });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    const input = screen.getByPlaceholderText('Filter countries…');
    await userEvent.type(input, '   ');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    await userEvent.clear(input);
    await userEvent.type(input, 'German');

    expect(screen.getByRole('status')).toHaveTextContent('Showing 1 of 3 countries');
    expect(screen.getByRole('heading', { name: 'Germany' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'United States' })).not.toBeInTheDocument();

    await userEvent.clear(input);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('announces the filtered count when On my services is active and clears it when toggled off', async () => {
    localStorage.setItem('wts.services', '[8]');
    mockFetch({ ok: true, body: mockMovie });
    render(<CountriesView type="movie" id={550} />);

    await screen.findByRole('heading', { name: 'United States' });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    const onMyServices = screen.getByRole('button', { name: 'On my services' });
    await userEvent.click(onMyServices);
    expect(screen.getByRole('status')).toHaveTextContent('Showing 2 of 3 countries');

    await userEvent.type(screen.getByPlaceholderText('Filter countries…'), 'United Kingdom');
    expect(screen.getByRole('status')).toHaveTextContent('Showing 1 of 3 countries');

    await userEvent.clear(screen.getByPlaceholderText('Filter countries…'));
    expect(screen.getByRole('status')).toHaveTextContent('Showing 2 of 3 countries');

    await userEvent.click(onMyServices);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('filters to Stream / Free only and combines it with country search', async () => {
    mockFetch({ ok: true, body: mockMovie });
    render(<CountriesView type="movie" id={550} />);

    await screen.findByRole('heading', { name: 'Germany' });

    const streamFree = screen.getByRole('button', { name: 'Stream / Free only' });
    await userEvent.click(streamFree);
    expect(streamFree).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Showing 2 of 3 countries');
    expect(screen.queryByRole('heading', { name: 'Germany' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'United States' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'United Kingdom' })).toBeInTheDocument();

    await userEvent.type(screen.getByPlaceholderText('Filter countries…'), 'German');
    expect(screen.getByRole('status')).toHaveTextContent('Showing 0 of 3 countries');
    expect(screen.getByText('No countries match those filters.')).toBeInTheDocument();

    await userEvent.clear(screen.getByPlaceholderText('Filter countries…'));
    await userEvent.click(streamFree);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Germany' })).toBeInTheDocument();
  });

  it('pluralizes the filtered count for a single country', async () => {
    mockFetch({ ok: true, body: mockTv });
    render(<CountriesView type="tv" id={1399} />);

    await screen.findByRole('heading', { name: 'Canada' });
    const input = screen.getByPlaceholderText('Filter countries…');

    await userEvent.type(input, 'Can');
    expect(screen.getByRole('status')).toHaveTextContent('Showing 1 of 1 country');

    await userEvent.clear(input);
    await userEvent.type(input, 'Nowhere');
    expect(screen.getByRole('status')).toHaveTextContent('Showing 0 of 1 country');
  });

  it('shows an empty state and zero count when no country matches the filter', async () => {
    mockFetch({ ok: true, body: mockMovie });
    render(<CountriesView type="movie" id={550} />);

    await screen.findByRole('heading', { name: 'United States' });
    await userEvent.type(screen.getByPlaceholderText('Filter countries…'), 'Nowhereland');

    expect(screen.getByRole('status')).toHaveTextContent('Showing 0 of 3 countries');
    expect(screen.getByText('No countries match those filters.')).toBeInTheDocument();
  });

  it('separates the service filter guidance below the country filter bar', async () => {
    mockFetch({ ok: true, body: mockMovie });
    render(<CountriesView type="movie" id={550} />);

    await screen.findByRole('heading', { name: 'United States' });
    const guidanceText = screen.getByText('Select your streaming services to use this filter.');
    expect(guidanceText).toHaveAttribute('id', 'countries-services-guidance');
    expect(screen.getByRole('button', { name: 'On my services' })).toHaveAttribute(
      'aria-describedby',
      'countries-services-guidance'
    );
    expect(guidanceText.parentElement).toHaveClass('mt-3');
  });

  it('toggles pinning a country', async () => {
    mockFetch({ ok: true, body: mockMovie });
    render(<CountriesView type="movie" id={550} />);

    await screen.findByRole('heading', { name: 'Germany' });
    const pinButton = screen.getByRole('button', { name: 'Pin Germany' });
    await userEvent.click(pinButton);

    expect(await screen.findByRole('button', { name: 'Unpin Germany' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('wts.pinnedCountries') ?? '[]')).toContain('DE');
  });

  it('links each country to direct providers and to its own TMDB watch options in a new tab', async () => {
    mockFetch({ ok: true, body: mockMovie });
    render(<CountriesView type="movie" id={550} />);

    const usHeading = await screen.findByRole('heading', { name: 'United States' });
    const usCard = within(usHeading.closest('li')!);
    expect(
      usCard.getByRole('link', { name: 'Netflix (search on Netflix, opens in a new tab)' })
    ).toHaveAttribute('href', 'https://www.netflix.com/search?q=Fight%20Club');
    expect(
      usCard.getByRole('link', { name: 'Tubi (search on Tubi, opens in a new tab)' })
    ).toHaveAttribute('href', 'https://tubitv.com/search/Fight%20Club');

    const deCard = within(screen.getByRole('heading', { name: 'Germany' }).closest('li')!);
    const deAppleLinks = deCard.getAllByRole('link', {
      name: 'Apple TV (search on Apple TV, opens in a new tab)',
    });
    expect(deAppleLinks).toHaveLength(2);
    for (const appleLink of deAppleLinks) {
      expect(appleLink).toHaveAttribute('href', 'https://tv.apple.com/de/search?term=Fight%20Club');
      expect(appleLink).toHaveAttribute('target', '_blank');
      expect(appleLink).toHaveAttribute('rel', 'noopener noreferrer');
    }

    for (const [code, countryInProse] of [
      ['US', 'the United States'],
      ['DE', 'Germany'],
    ]) {
      const entry = mockMovie.availability[code];
      const link = screen.getByRole('link', {
        name: `View watch options on TMDB for ${countryInProse} (opens in a new tab)`,
      });
      expect(link).toHaveAttribute('href', entry.watchLink);
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect(link).toHaveTextContent('View watch options on TMDB');
      expect(within(link).getByText('(opens in a new tab)')).toHaveClass('sr-only');
    }

    await userEvent.click(screen.getByRole('button', { name: 'Pin Germany' }));
    expect(
      screen.getByRole('link', { name: /View watch options on TMDB for Germany/ })
    ).toHaveAttribute('href', mockMovie.availability.DE.watchLink);
    expect(localStorage.getItem('wts.country')).toBe('"US"');
  });

  it('keeps mapped provider links and pinning available while leaving unmapped providers unlinked when a country has no watch link', async () => {
    const unmappedProvider = { id: 99999, name: 'Indie Stream' };
    mockFetch({
      ok: true,
      body: {
        ...mockMovie,
        availability: {
          ...mockMovie.availability,
          GB: {
            ...mockMovie.availability.GB,
            watchLink: undefined,
            flatrate: [...mockMovie.availability.GB.flatrate, unmappedProvider],
          },
          DE: { ...mockMovie.availability.DE, watchLink: undefined },
        },
      },
    });
    render(<CountriesView type="movie" id={550} />);

    const deHeading = await screen.findByRole('heading', { name: 'Germany' });
    const deCard = within(deHeading.closest('li')!);
    expect(deCard.getByText('Watch options link unavailable for Germany.')).toBeInTheDocument();
    expect(
      deCard.queryByRole('link', { name: /View watch options on TMDB/ })
    ).not.toBeInTheDocument();
    expect(
      deCard.getAllByRole('link', { name: 'Apple TV (search on Apple TV, opens in a new tab)' })
    ).toHaveLength(2);

    const gbCard = within(screen.getByRole('heading', { name: 'United Kingdom' }).closest('li')!);
    expect(
      gbCard.getByText('Watch options link unavailable for the United Kingdom.')
    ).toBeInTheDocument();
    expect(
      gbCard.getByRole('link', { name: 'Netflix (search on Netflix, opens in a new tab)' })
    ).toHaveAttribute('href', 'https://www.netflix.com/search?q=Fight%20Club');
    expect(gbCard.getByText('Indie Stream').closest('a')).toBeNull();

    await userEvent.click(deCard.getByRole('button', { name: 'Pin Germany' }));
    expect(deCard.getByRole('button', { name: 'Unpin Germany' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('shows an error state with a retry action when the fetch fails', async () => {
    mockFetch({ ok: false, status: 500 });
    render(<CountriesView type="movie" id={550} />);

    expect(await screen.findByText('Please try again later.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
