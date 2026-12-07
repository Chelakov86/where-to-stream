import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import AppHeader from '@/app/components/AppHeader';

const replace = jest.fn();
let mockPathname = '/';
let mockSearch = '';
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  usePathname: () => mockPathname,
  useSearchParams: () => (mockSearch ? new URLSearchParams(mockSearch) : null),
}));

describe('AppHeader', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('wts.country', '"DE"');
    replace.mockClear();
    mockPathname = '/';
    mockSearch = '';
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ providers: [] }),
    }) as unknown as typeof fetch;
  });

  it('links the logo back to the search page when no explicit country param is present', () => {
    render(<AppHeader />);
    expect(screen.getByRole('link', { name: 'Where To Stream' })).toHaveAttribute('href', '/');
  });

  it('preserves a valid explicit ?country= URL parameter on the logo link', () => {
    mockPathname = '/saved';
    mockSearch = 'country=gb&extra=1';
    render(<AppHeader />);
    expect(screen.getByRole('link', { name: 'Where To Stream' })).toHaveAttribute(
      'href',
      '/?country=GB'
    );
  });

  it('ignores an invalid ?country= URL parameter on the logo link', () => {
    mockPathname = '/saved';
    mockSearch = 'country=XX';
    render(<AppHeader />);
    expect(screen.getByRole('link', { name: 'Where To Stream' })).toHaveAttribute('href', '/');
  });

  it('links to the saved titles page with the active country and no badge when empty', () => {
    render(<AppHeader />);
    const savedLink = screen.getByRole('link', { name: 'Saved titles' });
    expect(savedLink).toHaveAttribute('href', '/saved?country=DE');
    expect(savedLink).toHaveTextContent('');
  });

  it('displays a saved count badge and updated accessible name when titles are saved', () => {
    localStorage.setItem(
      'wts.saved',
      JSON.stringify([
        { id: 550, type: 'movie', title: 'Fight Club', year: 1999, addedAt: 1 },
        { id: 1399, type: 'tv', title: 'Game of Thrones', year: 2011, addedAt: 2 },
      ])
    );
    mockPathname = '/saved';
    render(<AppHeader />);
    const savedLink = screen.getByRole('link', { name: 'Saved titles (2 saved)' });
    expect(savedLink).toHaveAttribute('href', '/saved?country=DE');
    expect(savedLink).toHaveAttribute('aria-current', 'page');
    expect(savedLink).toHaveTextContent('2');
  });

  it('marks the saved link as the current page when already on /saved', () => {
    mockPathname = '/saved';
    render(<AppHeader />);
    expect(screen.getByRole('link', { name: 'Saved titles' })).toHaveAttribute(
      'aria-current',
      'page'
    );
  });

  it('renders the country picker showing the active country', () => {
    render(<AppHeader />);
    expect(
      screen.getByRole('combobox', { name: 'Country: Germany. Change country' })
    ).toBeInTheDocument();
  });

  it('replaces the URL country param when changing country while one is present', async () => {
    mockSearch = 'country=DE';
    render(<AppHeader />);

    await userEvent.click(screen.getByRole('combobox'));
    await userEvent.click(screen.getAllByText('United States')[0]);

    expect(replace).toHaveBeenCalledWith('/?country=US', { scroll: false });
  });

  it('uses the same country update from the empty services dialog and retains URL context', async () => {
    mockPathname = '/title/movie/550/countries';
    const params = new URLSearchParams({
      country: 'GB',
      returnTo: '/?q=fight&page=2',
      extra: 'keep',
    });
    mockSearch = params.toString();
    localStorage.setItem('wts.services', '[8]');
    render(<AppHeader />);

    await userEvent.click(screen.getByRole('button', { name: /My services/ }));
    expect(
      await screen.findByText(/No streaming services are listed in the United Kingdom/)
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('combobox', { name: /Change country/ }));
    await userEvent.click(screen.getByRole('option', { name: 'Germany' }));

    params.set('country', 'DE');
    expect(replace).toHaveBeenCalledWith(`${mockPathname}?${params}`, { scroll: false });
    expect(localStorage.getItem('wts.country')).toBe('"DE"');
    expect(localStorage.getItem('wts.services')).toBe('[8]');
  });
});
