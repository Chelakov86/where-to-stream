import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import TitleView from '@/app/views/TitleView';
import { clearApiResourceCache } from '@/app/hooks/useApiResource';
import { mockMovie, mockTv } from '../mocks';

let mockParams: URLSearchParams | null = null;
jest.mock('next/navigation', () => ({
  useSearchParams: () => mockParams,
}));

const mockFetch = (reply: { ok: boolean; status?: number; body?: unknown }) => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: reply.ok,
    status: reply.status ?? 200,
    json: async () => reply.body,
  }) as unknown as typeof fetch;
};

describe('TitleView', () => {
  beforeEach(() => {
    mockParams = null;
    clearApiResourceCache();
    localStorage.clear();
    localStorage.setItem('wts.country', '"US"');
  });

  it('shows a loading skeleton before the title loads', () => {
    mockFetch({ ok: true, body: mockMovie });
    render(<TitleView type="movie" id={550} />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading title');
  });

  it('renders title metadata once loaded', async () => {
    mockFetch({ ok: true, body: mockMovie });
    render(<TitleView type="movie" id={550} />);

    expect(await screen.findByRole('heading', { name: 'Fight Club' })).toBeInTheDocument();
    expect(screen.getByText('Mischief. Mayhem. Soap.')).toBeInTheDocument();
    expect(screen.getByText('Film')).toBeInTheDocument();
    expect(screen.getByText('1999')).toBeInTheDocument();
    const trailerLink = screen.getByRole('link', { name: 'Watch trailer (opens in a new tab)' });
    expect(trailerLink).toHaveAttribute('href', 'https://www.youtube.com/watch?v=abc');
    expect(trailerLink).toHaveAttribute('target', '_blank');
    expect(trailerLink).toHaveAttribute('rel', 'noopener noreferrer');
    expect(within(trailerLink).getByText('(opens in a new tab)')).toHaveClass('sr-only');
  });

  it('renders TV-specific metadata like season count', async () => {
    mockFetch({ ok: true, body: mockTv });
    render(<TitleView type="tv" id={1399} />);

    expect(await screen.findByRole('heading', { name: 'Game of Thrones' })).toBeInTheDocument();
    expect(screen.getByText('Series')).toBeInTheDocument();
    expect(screen.getByText('8 seasons · 73 episodes')).toBeInTheDocument();
  });

  it.each([
    ['Included in your services', 'US', [8], mockMovie.availability],
    ['Free to watch', 'US', [], mockMovie.availability],
    ['On subscription', 'GB', [], mockMovie.availability],
    ['Rent or buy only', 'DE', [], mockMovie.availability],
    ['Not available here', 'CA', [], mockMovie.availability],
    ['No streaming data', 'US', [], {}],
  ])(
    'links the mobile verdict "%s" to the matching panel',
    async (label, country, services, availability) => {
      mockParams = new URLSearchParams({ country });
      localStorage.setItem('wts.services', JSON.stringify(services));
      mockFetch({ ok: true, body: { ...mockMovie, availability } });
      render(<TitleView type="movie" id={550} />);

      const jumpLink = await screen.findByRole('link', { name: `${label} Where to watch` });
      expect(jumpLink).toHaveAttribute('href', '#availability-heading');
      const panel = screen.getByRole('region', { name: /^Where to watch in/ });
      expect(within(panel).getByRole('heading', { level: 2 })).toHaveAttribute(
        'id',
        'availability-heading'
      );
      const status = screen.getByRole('status');
      expect(panel).toContainElement(status);
      expect(status).toHaveTextContent(label);
    }
  );

  it('saves and unsaves the title', async () => {
    mockFetch({ ok: true, body: mockMovie });
    render(<TitleView type="movie" id={550} />);

    const saveButton = await screen.findByRole('button', { name: 'Save title' });
    await userEvent.click(saveButton);

    expect(await screen.findByRole('button', { name: 'Saved' })).toBeInTheDocument();
    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem('wts.saved') ?? '[]');
      expect(saved).toHaveLength(1);
      expect(saved[0]).toMatchObject({ id: 550, type: 'movie', title: 'Fight Club' });
    });

    await userEvent.click(screen.getByRole('button', { name: 'Saved' }));
    expect(await screen.findByRole('button', { name: 'Save title' })).toBeInTheDocument();
  });

  it('shows an error state with a retry action when the fetch fails', async () => {
    mockFetch({ ok: false, status: 500 });
    render(<TitleView type="movie" id={550} />);

    expect(
      await screen.findByRole('heading', { name: 'The service is temporarily unavailable' })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('frames cast portraits at 3:4 top-aligned, shows an aria-hidden fallback when absent, and clamps character names', async () => {
    const longRole = 'Tyler Durden, Underground Soap Salesman and Anarchy Organizer';
    mockFetch({
      ok: true,
      body: {
        ...mockMovie,
        cast: [
          {
            id: 819,
            name: 'Edward Norton',
            character: 'Narrator',
            profileUrl: 'https://image.tmdb.org/t/p/w185/norton.jpg',
          },
          {
            id: 287,
            name: 'Brad Pitt',
            character: longRole,
          },
        ],
      },
    });
    render(<TitleView type="movie" id={550} />);

    const castSection = await screen.findByRole('region', { name: 'Cast' });
    const items = within(castSection).getAllByRole('listitem');
    expect(items).toHaveLength(2);

    const [withPhoto, withoutPhoto] = items;

    const withPhotoLink = within(withPhoto).getByRole('link', { name: /Edward Norton/ });
    expect(withPhotoLink).toHaveAttribute(
      'href',
      '/?person=819&personName=Edward+Norton&country=US'
    );
    expect(withPhotoLink).toHaveClass('focus-visible:ring-2');

    const photoImage = withPhoto.querySelector('img');
    expect(photoImage).toHaveAttribute('src', 'https://image.tmdb.org/t/p/w185/norton.jpg');
    expect(photoImage).toHaveAttribute('alt', '');
    expect(photoImage).toHaveClass('object-cover', 'object-top');
    expect(photoImage?.parentElement).toHaveClass('aspect-[3/4]');
    expect(withPhoto.querySelector('svg')).not.toBeInTheDocument();
    expect(within(withPhoto).getByText('Narrator')).toHaveClass('line-clamp-2');

    expect(withoutPhoto.querySelector('img')).not.toBeInTheDocument();
    const withoutPhotoLink = within(withoutPhoto).getByRole('link', { name: /Brad Pitt/ });
    expect(withoutPhotoLink).toHaveAttribute(
      'href',
      '/?person=287&personName=Brad+Pitt&country=US'
    );
    const fallbackFrame = withoutPhotoLink.firstElementChild;
    expect(fallbackFrame).toHaveClass('aspect-[3/4]');
    const fallbackPlaceholder = fallbackFrame?.firstElementChild;
    expect(fallbackPlaceholder).toHaveAttribute('aria-hidden', 'true');
    const fallbackIcon = fallbackPlaceholder?.querySelector('svg');
    expect(fallbackIcon).toBeInTheDocument();
    expect(fallbackIcon).toHaveAttribute('aria-hidden', 'true');
    expect(withoutPhoto).toHaveTextContent(`Brad Pitt${longRole}`);
    expect(within(withoutPhoto).getByText(longRole)).toHaveClass('line-clamp-2');
  });

  it('carries over prior search filters on cast card links while clearing q/page and keeping active country', async () => {
    mockParams = new URLSearchParams({
      country: 'DE',
      returnTo:
        '/?q=fight&type=movie&genre=18&from=1995&to=2010&rating=7&lang=en&sort=rating&page=2&mine=1&country=US',
    });
    mockFetch({ ok: true, body: mockMovie });
    render(<TitleView type="movie" id={550} />);

    const castSection = await screen.findByRole('region', { name: 'Cast' });
    const link = within(castSection).getByRole('link', { name: /Edward Norton/ });
    const url = new URL(link.getAttribute('href')!, 'https://app.test');
    expect(url.pathname).toBe('/');
    expect(url.searchParams.get('person')).toBe('819');
    expect(url.searchParams.get('personName')).toBe('Edward Norton');
    expect(url.searchParams.get('q')).toBeNull();
    expect(url.searchParams.get('page')).toBeNull();
    expect(url.searchParams.get('type')).toBe('movie');
    expect(url.searchParams.get('genre')).toBe('18');
    expect(url.searchParams.get('from')).toBe('1995');
    expect(url.searchParams.get('to')).toBe('2010');
    expect(url.searchParams.get('rating')).toBe('7');
    expect(url.searchParams.get('lang')).toBe('en');
    expect(url.searchParams.get('sort')).toBe('rating');
    expect(url.searchParams.get('mine')).toBe('1');
    expect(url.searchParams.get('country')).toBe('DE');
  });

  it('defaults mine=1 on cast card links when arriving without a prior search and services are configured', async () => {
    localStorage.setItem('wts.services', '[8]');
    mockParams = new URLSearchParams({ returnTo: '/saved?country=DE', country: 'DE' });
    mockFetch({ ok: true, body: mockMovie });
    render(<TitleView type="movie" id={550} />);

    const castSection = await screen.findByRole('region', { name: 'Cast' });
    const link = within(castSection).getByRole('link', { name: /Edward Norton/ });
    expect(link).toHaveAttribute('href', '/?person=819&personName=Edward+Norton&mine=1&country=DE');
  });
});

describe('return navigation', () => {
  beforeEach(() => {
    clearApiResourceCache();
    localStorage.clear();
  });
  it.each([true, false])('keeps context when title request success is %s', async (ok) => {
    mockParams = new URLSearchParams({ returnTo: '/?q=dune&page=3&country=DE' });
    mockFetch({ ok, status: ok ? 200 : 500, body: mockMovie });
    render(<TitleView type="movie" id={550} />);
    expect(
      await screen.findByRole('heading', {
        name: ok ? 'Fight Club' : 'The service is temporarily unavailable',
      })
    ).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Back to search' })).toHaveAttribute(
      'href',
      '/?q=dune&page=3&country=DE'
    );
  });

  it.each([true, false])(
    'labels the return link Back to saved when returning to /saved (success=%s)',
    async (ok) => {
      mockParams = new URLSearchParams({ returnTo: '/saved?country=DE' });
      mockFetch({ ok, status: ok ? 200 : 500, body: mockMovie });
      render(<TitleView type="movie" id={550} />);
      expect(
        await screen.findByRole('heading', {
          name: ok ? 'Fight Club' : 'The service is temporarily unavailable',
        })
      ).toBeInTheDocument();
      expect(await screen.findByRole('link', { name: 'Back to saved' })).toHaveAttribute(
        'href',
        '/saved?country=DE'
      );
      if (ok) {
        await userEvent.click(screen.getByRole('button', { name: 'Stream in 1 other country' }));
        expect(screen.getByRole('link', { name: 'Open full page' })).toHaveAttribute(
          'href',
          expect.stringContaining('returnTo=%2Fsaved%3Fcountry%3DDE')
        );
      }
    }
  );
});
