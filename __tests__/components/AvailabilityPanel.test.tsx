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
      screen.getByRole('link', { name: 'View watch options on TMDB (opens in a new tab)' })
    ).toHaveAttribute('href', 'https://example.com/watch/us');
  });

  it('highlights providers that are on the user services', () => {
    render(<AvailabilityPanel title={mockMovie} country="US" services={[8]} />);

    expect(screen.getByRole('status')).toHaveTextContent('Included in your services');
    const netflix = screen.getByText('Netflix').closest('li')!;
    expect(within(netflix).getByText('(one of your services)')).toBeInTheDocument();
  });

  it('lists all offer groups as information with one shared, keyboard-accessible TMDB action', async () => {
    const user = userEvent.setup();
    const watchLink = 'https://www.themoviedb.org/movie/550-fight-club/watch?locale=US';
    const title = {
      ...mockMovie,
      availability: {
        ...mockMovie.availability,
        US: {
          ...mockMovie.availability.US,
          ...mockMovie.availability.DE,
          countryCode: 'US',
          watchLink,
          flatrate: mockMovie.availability.US.flatrate,
          free: mockMovie.availability.US.free,
        },
      },
    };
    render(<AvailabilityPanel title={title} country="US" services={[8]} />);

    for (const name of ['Stream with a subscription', 'Free & ad-supported', 'Rent', 'Buy']) {
      expect(screen.getByRole('heading', { name: new RegExp(name) })).toBeInTheDocument();
    }
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    for (const item of screen.getAllByRole('listitem')) {
      expect(within(item).queryByRole('link')).not.toBeInTheDocument();
      expect(item.querySelector('[tabindex]')).toBeNull();
    }
    const action = screen.getByRole('link', {
      name: 'View watch options on TMDB (opens in a new tab)',
    });
    expect(action).toHaveAttribute('href', watchLink);
    expect(action).toHaveAttribute('target', '_blank');
    expect(action).toHaveAttribute('rel', 'noopener noreferrer');
    expect(action).toHaveTextContent('View watch options on TMDB (opens in a new tab)');
    expect(within(action).getByText('(opens in a new tab)')).toHaveClass('sr-only');
    expect(screen.getAllByRole('link')).toHaveLength(1);
    await user.tab();
    await user.tab();
    expect(action).toHaveFocus();
    const activated = jest.fn((event: MouseEvent) => event.preventDefault());
    action.addEventListener('click', activated);
    await user.keyboard('{Enter}');
    expect(activated).toHaveBeenCalledTimes(1);
  });

  it('keeps provider information without inventing an action when the country has no URL', () => {
    render(
      <AvailabilityPanel
        title={{
          ...mockMovie,
          availability: {
            ...mockMovie.availability,
            US: { ...mockMovie.availability.US, watchLink: undefined },
          },
        }}
        country="US"
        services={[8]}
      />
    );
    expect(screen.getByText('Netflix')).toBeInTheDocument();
    expect(screen.getByText('(one of your services)')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /TMDB|Watch on/i })).not.toBeInTheDocument();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  it('renders priority-based smart trigger copy counting only other countries', () => {
    const { rerender } = render(
      <AvailabilityPanel title={mockMovie} country="DE" services={[8]} />
    );
    expect(
      screen.getByRole('button', { name: 'On your services in 2 others' })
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
