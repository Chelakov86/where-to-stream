import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import CountryComparison from '@/app/components/CountryComparison';
import { mockMovie } from '../mocks';

jest.mock('next/navigation', () => ({
  useSearchParams: () => null,
}));

describe('CountryComparison', () => {
  it('filters by Stream / Free only and composes cleanly with search and On my services', async () => {
    const user = userEvent.setup();
    render(
      <CountryComparison
        availability={mockMovie.availability}
        country="US"
        services={[8]}
        pinned={['US']}
        onTogglePinned={jest.fn()}
        headingLevel="h3"
      />
    );

    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'United States',
      'Germany',
      'United Kingdom',
    ]);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    const streamFree = screen.getByRole('button', { name: 'Stream / Free only' });
    expect(streamFree).toHaveAttribute('aria-pressed', 'false');

    await user.click(streamFree);
    expect(streamFree).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Showing 2 of 3 countries');
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'United States',
      'United Kingdom',
    ]);
    expect(screen.queryByRole('heading', { name: 'Germany' })).not.toBeInTheDocument();

    const input = screen.getByPlaceholderText('Filter countries…');
    await user.type(input, 'Germany');
    expect(screen.getByRole('status')).toHaveTextContent('Showing 0 of 3 countries');
    expect(screen.getByText('No countries match those filters.')).toBeInTheDocument();

    await user.clear(input);
    await user.type(input, 'United Kingdom');
    expect(screen.getByRole('status')).toHaveTextContent('Showing 1 of 3 countries');
    expect(screen.getByRole('heading', { name: 'United Kingdom' })).toBeInTheDocument();

    const onMyServices = screen.getByRole('button', { name: 'On my services' });
    await user.click(onMyServices);
    expect(onMyServices).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Showing 1 of 3 countries');

    await user.clear(input);
    expect(screen.getByRole('status')).toHaveTextContent('Showing 2 of 3 countries');

    await user.click(streamFree);
    expect(streamFree).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('status')).toHaveTextContent('Showing 2 of 3 countries');

    await user.click(onMyServices);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('invokes onTogglePinned when clicking pin controls', async () => {
    const user = userEvent.setup();
    const onTogglePinned = jest.fn();
    render(
      <CountryComparison
        availability={mockMovie.availability}
        country="US"
        services={[]}
        pinned={['GB']}
        onTogglePinned={onTogglePinned}
      />
    );

    const ukCard = screen.getByRole('heading', { name: 'United Kingdom' }).closest('li')!;
    expect(within(ukCard).getByRole('button', { name: 'Unpin United Kingdom' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    await user.click(screen.getByRole('button', { name: 'Pin Germany' }));
    expect(onTogglePinned).toHaveBeenCalledWith('DE');
  });
});
