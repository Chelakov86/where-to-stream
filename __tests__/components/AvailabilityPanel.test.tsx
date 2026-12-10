import { render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import userEvent from '@testing-library/user-event';
import AvailabilityPanel from '@/app/components/AvailabilityPanel';
import { mockMovie, mockTv } from '../mocks';

jest.mock('next/navigation', () => ({
  useSearchParams: () => null,
}));

describe('AvailabilityPanel', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('wts.country', '"US"');
    localStorage.setItem('wts.pinnedCountries', '["US"]');
  });

  it('shows the verdict and offer groups for the country', () => {
    render(<AvailabilityPanel title={mockMovie} country="US" services={[]} />);

    expect(
      screen.getByRole('heading', { name: 'Where to watch in the United States' })
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Free to watch');
    expect(
      screen.getByText('Stream with a subscription · Included in the plan')
    ).toBeInTheDocument();
    expect(screen.getByText('Free & ad-supported · No subscription needed')).toBeInTheDocument();
    expect(screen.queryByText('Rent · One-off payment')).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'View all options on TMDB (opens in a new tab)' })
    ).toHaveAttribute('href', 'https://example.com/watch/us');
  });

  it('highlights providers that are on the user services', () => {
    render(<AvailabilityPanel title={mockMovie} country="US" services={[8]} />);

    expect(screen.getByRole('status')).toHaveTextContent('Included in your services');
    const netflix = screen.getByRole('link', {
      name: 'Netflix (one of your services) (search on Netflix, opens in a new tab)',
    });
    expect(netflix).toHaveAttribute('href', 'https://www.netflix.com/search?q=Fight%20Club');
    expect(netflix).toHaveClass('border-success/40', 'bg-success/10');
    expect(netflix.querySelector('svg.lucide-check')).toHaveAttribute('aria-hidden', 'true');
  });

  it('links mapped providers directly to services, falls back to TMDB for unmapped providers, and keeps footer attribution', async () => {
    const user = userEvent.setup();
    const watchLink = 'https://www.themoviedb.org/movie/550-fight-club/watch?locale=US';
    const disneyPlus = { id: 337, name: 'Disney Plus' };
    const indieStream = { id: 99999, name: 'Indie Stream' };
    const title = {
      ...mockMovie,
      availability: {
        ...mockMovie.availability,
        US: {
          ...mockMovie.availability.US,
          watchLink,
          flatrate: [...mockMovie.availability.US.flatrate, disneyPlus],
          rent: mockMovie.availability.DE.rent,
          buy: [indieStream],
        },
      },
    };
    render(<AvailabilityPanel title={title} country="US" services={[8]} />);

    for (const name of ['Stream with a subscription', 'Free & ad-supported', 'Rent', 'Buy']) {
      expect(screen.getByRole('heading', { name: new RegExp(name) })).toBeInTheDocument();
    }
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(6);

    const hulu = screen.getByRole('link', {
      name: 'Hulu (search on Hulu, opens in a new tab)',
    });
    const netflix = screen.getByRole('link', {
      name: 'Netflix (one of your services) (search on Netflix, opens in a new tab)',
    });
    const disney = screen.getByRole('link', {
      name: 'Disney Plus (open Disney Plus, opens in a new tab)',
    });
    const tubi = screen.getByRole('link', {
      name: 'Tubi (search on Tubi, opens in a new tab)',
    });
    const appleTv = screen.getByRole('link', {
      name: 'Apple TV (search on Apple TV, opens in a new tab)',
    });
    const indie = screen.getByRole('link', {
      name: 'Indie Stream (view watch options on TMDB, opens in a new tab)',
    });

    expect(hulu).toHaveAttribute('href', 'https://www.hulu.com/search?q=Fight%20Club');
    expect(netflix).toHaveAttribute('href', 'https://www.netflix.com/search?q=Fight%20Club');
    expect(disney).toHaveAttribute('href', 'https://www.disneyplus.com/search');
    expect(tubi).toHaveAttribute('href', 'https://tubitv.com/search/Fight%20Club');
    expect(appleTv).toHaveAttribute('href', 'https://tv.apple.com/us/search?term=Fight%20Club');
    expect(indie).toHaveAttribute('href', watchLink);

    const chips = [hulu, netflix, disney, tubi, appleTv, indie];
    for (const chip of chips) {
      expect(chip).toHaveClass('min-h-11');
      expect(chip).toHaveAttribute('target', '_blank');
      expect(chip).toHaveAttribute('rel', 'noopener noreferrer');
      expect(chip.querySelector('svg.lucide-arrow-up-right')).toHaveAttribute(
        'aria-hidden',
        'true'
      );
    }
    const attribution = screen.getByText(/^Availability data from TMDB/).parentElement!;
    const action = within(attribution).getByRole('link', {
      name: 'View all options on TMDB (opens in a new tab)',
    });
    expect(action).toHaveAttribute('href', watchLink);
    expect(action).toHaveAttribute('target', '_blank');
    expect(action).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getAllByRole('link')).toHaveLength(7);

    await user.tab();
    for (const chip of chips) {
      await user.tab();
      expect(chip).toHaveFocus();
    }
    await user.tab();
    expect(action).toHaveFocus();
  });

  it('keeps mapped providers directly linked and renders unmapped providers without a link when watchLink is absent', () => {
    const indieStream = { id: 99999, name: 'Indie Stream' };
    render(
      <AvailabilityPanel
        title={{
          ...mockMovie,
          availability: {
            ...mockMovie.availability,
            US: {
              ...mockMovie.availability.US,
              watchLink: undefined,
              flatrate: [mockMovie.availability.US.flatrate[1], indieStream],
              free: [],
            },
          },
        }}
        country="US"
        services={[8]}
      />
    );
    const netflix = screen.getByRole('link', {
      name: 'Netflix (one of your services) (search on Netflix, opens in a new tab)',
    });
    expect(netflix).toHaveAttribute('href', 'https://www.netflix.com/search?q=Fight%20Club');
    expect(screen.getByText('Indie Stream')).toBeInTheDocument();
    const indieItem = screen.getByText('Indie Stream').closest('li')!;
    expect(indieItem.querySelector('a, [tabindex], svg.lucide-arrow-up-right')).toBeNull();
    expect(
      screen.queryByRole('link', { name: /View all options on TMDB/ })
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('renders priority-based smart trigger copy counting only other countries', () => {
    const { rerender } = render(
      <AvailabilityPanel title={mockMovie} country="DE" services={[8]} />
    );
    expect(
      screen.getByRole('button', { name: 'On your services in 2 other countries' })
    ).toBeInTheDocument();

    rerender(<AvailabilityPanel title={mockMovie} country="US" services={[8]} />);
    expect(
      screen.getByRole('button', { name: 'On your services in 1 other country' })
    ).toBeInTheDocument();

    rerender(<AvailabilityPanel title={mockMovie} country="DE" services={[]} />);
    expect(screen.getByRole('status')).toHaveTextContent('Rent or buy only');
    expect(screen.getByRole('button', { name: 'Stream in 2 other countries' })).toBeInTheDocument();

    rerender(<AvailabilityPanel title={mockMovie} country="US" services={[]} />);
    expect(screen.getByRole('button', { name: 'Stream in 1 other country' })).toBeInTheDocument();

    const rentOnlyOther = {
      ...mockMovie,
      availability: { US: mockMovie.availability.US, DE: mockMovie.availability.DE },
    };
    rerender(<AvailabilityPanel title={rentOnlyOther} country="US" services={[8]} />);
    expect(screen.getByRole('button', { name: 'Compare 2 countries' })).toBeInTheDocument();

    rerender(<AvailabilityPanel title={mockTv} country="CA" services={[230]} />);
    expect(screen.getByRole('button', { name: 'Compare 1 country' })).toBeInTheDocument();
  });

  it('opens the in-page Country Comparison dialog with filters, pinning, full-page link, and focus return', async () => {
    const user = userEvent.setup();
    const returnTo = '/?q=fight&type=movie&page=3&country=DE';
    render(<AvailabilityPanel title={mockMovie} country="US" services={[8]} returnTo={returnTo} />);

    const trigger = screen.getByRole('button', { name: 'On your services in 1 other country' });
    await user.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Fight Club: availability by country' });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveAccessibleDescription(
      'Listed in 3 countries. Pin the ones you care about to keep them on top.'
    );

    const filterInput = within(dialog).getByPlaceholderText('Filter countries…');
    expect(filterInput).toHaveFocus();
    expect(filterInput).toHaveValue('');
    expect(within(dialog).getByRole('button', { name: 'Stream / Free only' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    expect(within(dialog).getByRole('button', { name: 'On my services' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    expect(within(dialog).queryByRole('status')).not.toBeInTheDocument();
    expect(within(dialog).getAllByRole('heading', { level: 3 })).toHaveLength(3);

    const fullPageLink = within(dialog).getByRole('link', { name: 'Open full page' });
    expect(fullPageLink).toHaveAttribute(
      'href',
      `/title/movie/550/countries?country=US&returnTo=${encodeURIComponent(returnTo)}`
    );

    await user.click(within(dialog).getByRole('button', { name: 'Stream / Free only' }));
    expect(within(dialog).getByRole('status')).toHaveTextContent('Showing 2 of 3 countries');
    expect(within(dialog).queryByRole('heading', { name: 'Germany' })).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Pin United Kingdom' }));
    expect(
      await within(dialog).findByRole('button', { name: 'Unpin United Kingdom' })
    ).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('opens the same dialog from the unavailable CTA and returns focus to it on Escape', async () => {
    const user = userEvent.setup();
    const returnTo = '/?q=fight&type=movie&page=3&country=DE';
    render(<AvailabilityPanel title={mockMovie} country="FR" services={[]} returnTo={returnTo} />);

    expect(screen.getByRole('status')).toHaveTextContent('Not available here');
    const unavailableCta = screen.getByRole('button', {
      name: 'See the 3 countries that carry it',
    });
    await user.click(unavailableCta);

    const dialog = screen.getByRole('dialog', { name: 'Fight Club: availability by country' });
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Open full page' })).toHaveAttribute(
      'href',
      `/title/movie/550/countries?country=FR&returnTo=${encodeURIComponent(returnTo)}`
    );

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(unavailableCta).toHaveFocus();
  });

  it('explains when there is no data anywhere', () => {
    render(
      <AvailabilityPanel title={{ ...mockMovie, availability: {} }} country="US" services={[]} />
    );

    expect(screen.getByRole('status')).toHaveTextContent('No streaming data');
    expect(
      screen.queryByRole('button', { name: /compare|stream in|on your services/i })
    ).not.toBeInTheDocument();
  });
});
