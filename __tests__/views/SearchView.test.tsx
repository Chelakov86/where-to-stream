import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import SearchView from '@/app/views/SearchView';
import { clearApiResourceCache } from '@/app/hooks/useApiResource';
import { mockGenres } from '../mocks';

const replace = jest.fn();
const push = jest.fn();
let mockSearch = '';
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push }),
  useSearchParams: () => new URLSearchParams(mockSearch),
}));

const results = [
  { id: 1, type: 'movie', title: 'Dune: Part Two', year: 2024, rating: 8.2 },
  { id: 2, type: 'tv', title: 'Reacher', year: 2022, rating: 8.1 },
];

type Reply = { ok: boolean; status?: number; body?: unknown };

const mockFetch = (searchReply: Reply) => {
  const fetchMock = jest.fn(async (url: string) => {
    if (url.startsWith('/api/genres')) {
      return { ok: true, json: async () => ({ movie: mockGenres, tv: [] }) };
    }
    return {
      ok: searchReply.ok,
      status: searchReply.status ?? 200,
      json: async () => searchReply.body,
    };
  });
  global.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
};

const searchUrl = (fetchMock: jest.Mock) => {
  const call = fetchMock.mock.calls.find(([url]) => String(url).startsWith('/api/search'));
  return new URLSearchParams(String(call?.[0]).split('?')[1]);
};

describe('SearchView', () => {
  beforeEach(() => {
    clearApiResourceCache();
    localStorage.clear();
    localStorage.setItem('wts.country', '"DE"');
    mockSearch = '';
    replace.mockClear();
    push.mockClear();
  });

  it('preserves a shared service-filter URL when no services are stored', async () => {
    mockSearch = 'q=fight&page=3&mine=1&country=DE';
    mockFetch({ ok: true, body: { page: 3, totalPages: 4, totalResults: 80, results } });
    render(<SearchView />);
    await screen.findByRole('link', { name: /Dune: Part Two/ });
    expect(screen.getByRole('switch', { name: 'Only my services' })).not.toBeChecked();
    expect(replace).not.toHaveBeenCalled();
  });

  it('browses what is popular in the user country', async () => {
    const fetchMock = mockFetch({
      ok: true,
      body: { page: 1, totalPages: 1, totalResults: 2, results },
    });
    render(<SearchView />);

    expect(
      await screen.findByRole('heading', { name: 'Where can I stream it in Germany?' })
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Popular in Germany' })).toBeInTheDocument();
    const grid = await screen.findByRole('list');
    expect(within(grid).getAllByRole('link')).toHaveLength(2);
    expect(screen.getByRole('link', { name: /Reacher/ })).toHaveAttribute(
      'href',
      '/title/tv/2?country=DE&returnTo=%2F%3Fcountry%3DDE'
    );

    const params = searchUrl(fetchMock);
    expect(params.get('query')).toBe('');
    expect(params.get('watchRegion')).toBe('DE');
    expect(params.get('sort')).toBe('popularity');
  });

  it('eager-loads posters for the first 5 cards only', async () => {
    const manyResults = Array.from({ length: 7 }, (_, i) => ({
      id: i + 1,
      type: 'movie' as const,
      title: `Movie ${i + 1}`,
      year: 2020 + i,
      rating: 7.5,
      posterUrl: `https://image.tmdb.org/t/p/w342/poster-${i + 1}.jpg`,
    }));
    mockFetch({
      ok: true,
      body: { page: 1, totalPages: 1, totalResults: manyResults.length, results: manyResults },
    });

    render(<SearchView />);

    const grid = await screen.findByRole('list');
    const posters = within(grid).getAllByRole('presentation');
    expect(posters).toHaveLength(7);

    posters.slice(0, 5).forEach((img) => {
      expect(img).toHaveAttribute('loading', 'eager');
    });
    posters.slice(5).forEach((img) => {
      expect(img).not.toHaveAttribute('loading');
    });
  });

  it('searches with the query and filters from the URL', async () => {
    mockSearch = 'q=dune&type=movie&genre=28&page=2';
    const fetchMock = mockFetch({
      ok: true,
      body: { page: 2, totalPages: 3, totalResults: 50, results },
    });
    render(<SearchView />);

    expect(await screen.findByRole('heading', { name: 'Results for “dune”' })).toBeInTheDocument();
    await screen.findByText('Page 2 of 3');

    const params = searchUrl(fetchMock);
    expect(params.get('query')).toBe('dune');
    expect(params.get('type')).toBe('movie');
    expect(params.get('genreIds')).toBe('28');
    expect(params.get('page')).toBe('2');
    expect(params.get('sort')).toBe('relevance');

    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(push).toHaveBeenCalledWith('/?q=dune&type=movie&genre=28&page=3');
  });

  it('updates the query synchronously while preserving filters and country', async () => {
    mockSearch = 'q=dune&type=movie&genre=28&page=3&country=GB';
    mockFetch({ ok: true, body: { page: 3, totalPages: 4, totalResults: 80, results } });
    const replaceState = jest.spyOn(window.history, 'replaceState');
    try {
      render(<SearchView />);
      await screen.findByRole('link', { name: /Reacher/ });
      await userEvent.clear(screen.getByRole('combobox', { name: 'Search movies and TV shows' }));
      await userEvent.type(
        screen.getByRole('combobox', { name: 'Search movies and TV shows' }),
        'matrix'
      );
      await waitFor(() =>
        expect(replaceState).toHaveBeenLastCalledWith(
          null,
          '',
          '/?q=matrix&type=movie&genre=28&country=GB'
        )
      );
      expect(replace).not.toHaveBeenCalled();
      expect(push).not.toHaveBeenCalled();
    } finally {
      replaceState.mockRestore();
      window.history.replaceState(null, '', '/');
    }
  });

  it('writes filter changes to the URL and resets the page', async () => {
    mockSearch = 'page=4';
    mockFetch({ ok: true, body: { page: 4, totalPages: 9, totalResults: 180, results } });
    render(<SearchView />);
    await screen.findByRole('link', { name: /Reacher/ });

    await userEvent.click(screen.getByRole('button', { name: 'Movies' }));
    expect(replace).toHaveBeenCalledWith('/?type=movie', { scroll: false });
  });

  it('keeps a country override in the URL', async () => {
    mockSearch = 'country=GB';
    mockFetch({ ok: true, body: { page: 1, totalPages: 1, totalResults: 2, results } });
    render(<SearchView />);

    expect(
      await screen.findByRole('heading', { name: 'Popular in the United Kingdom' })
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Series' }));
    expect(replace).toHaveBeenCalledWith('/?type=tv&country=GB', { scroll: false });
  });

  it('offers a filter reset when nothing matches', async () => {
    mockSearch = 'type=tv&rating=8';
    mockFetch({ ok: true, body: { page: 1, totalPages: 1, totalResults: 0, results: [] } });
    render(<SearchView />);

    expect(await screen.findByText('Nothing matched those filters')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(replace).toHaveBeenCalledWith('/', { scroll: false });
  });

  it.each([1, 2])('retains navigation on empty filtered page %s', async (page) => {
    mockSearch = `q=batman&type=movie&rating=8&page=${page}`;
    mockFetch({
      ok: true,
      body: {
        page,
        totalPages: 3,
        totalResults: 50,
        results: [],
        paginationScope: 'upstream',
      },
    });
    render(<SearchView />);

    expect(await screen.findByText('No matches on this page')).toBeInTheDocument();
    expect(screen.queryByText('No titles found')).not.toBeInTheDocument();
    expect(screen.getByText(/Page counts include titles excluded/)).toBeInTheDocument();
    const previous = screen.getByRole('button', { name: 'Previous' });
    const next = screen.getByRole('button', { name: 'Next' });
    expect(next).toBeEnabled();
    if (page === 1) {
      expect(previous).toBeDisabled();
    } else {
      expect(previous).toBeEnabled();
      await userEvent.click(previous);
      expect(push).toHaveBeenCalledWith('/?q=batman&type=movie&rating=8');
    }
    await userEvent.click(next);
    expect(push).toHaveBeenCalledWith(`/?q=batman&type=movie&rating=8&page=${page + 1}`);
  });

  it('explains incomplete search counts even when the inspected subset has no matches', async () => {
    mockSearch = 'q=batman&genre=28';
    mockFetch({
      ok: true,
      body: {
        page: 1,
        totalPages: 1,
        totalResults: 0,
        results: [],
        resultsTruncated: true,
      },
    });
    render(<SearchView />);
    expect(await screen.findByText('No matches in the inspected results')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('This search is incomplete');
    expect(screen.queryByText('No titles found')).not.toBeInTheDocument();
  });

  it('uses the clamped response page for navigation after a shared URL exceeds filtered totals', async () => {
    mockSearch = 'q=batman&from=2000&page=99';
    mockFetch({ ok: true, body: { page: 2, totalPages: 3, totalResults: 41, results } });
    render(<SearchView />);
    expect(await screen.findByText('Page 2 of 3')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(push).toHaveBeenCalledWith('/?q=batman&from=2000&page=3');
  });

  it('shows an error with a retry', async () => {
    const fetchMock = mockFetch({ ok: false, status: 503, body: { error: 'down' } });
    render(<SearchView />);

    const alert = await screen.findByRole('alert');
    expect(
      screen.getByRole('heading', { name: 'The service is temporarily unavailable' })
    ).toBeInTheDocument();
    expect(alert).toHaveTextContent('Please try again later.');

    const searchCalls = () =>
      fetchMock.mock.calls.filter(([url]) => String(url).startsWith('/api/search')).length;
    const genreCalls = () => fetchMock.mock.calls.filter(([url]) => url === '/api/genres').length;
    const genresBefore = genreCalls();
    const before = searchCalls();
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(searchCalls()).toBe(before + 1));
    expect(genreCalls()).toBe(genresBefore);
  });
});

it('recovers genres independently while preserving URL filters and catalogue results', async () => {
  clearApiResourceCache();
  localStorage.clear();
  mockSearch = 'q=dune&type=movie&genre=28&rating=7&page=2&country=DE';
  replace.mockClear();
  push.mockClear();
  let completeGenres!: (value: unknown) => void;
  const genreReplies = [
    Promise.resolve({ ok: false }),
    new Promise((resolve) => {
      completeGenres = resolve;
    }),
  ];
  const fetchMock = jest.fn(async (url: string) => {
    if (url === '/api/genres') return genreReplies.shift();
    return { ok: true, json: async () => ({ page: 2, totalPages: 3, totalResults: 50, results }) };
  });
  global.fetch = fetchMock as unknown as typeof fetch;
  render(<SearchView />);
  await screen.findByRole('link', { name: /Reacher/ });
  await userEvent.click(screen.getByRole('button', { name: /Filters/ }));
  expect(await screen.findByRole('alert')).toHaveTextContent("We couldn't load genres");
  const catalogueCalls = () =>
    fetchMock.mock.calls.filter(([url]) => url.startsWith('/api/search')).length;
  const before = catalogueCalls();
  await userEvent.click(screen.getByRole('button', { name: 'Retry genres' }));
  expect(screen.getByRole('status')).toHaveTextContent('Loading genres');
  await act(async () =>
    completeGenres({ ok: true, json: async () => ({ movie: mockGenres, tv: [] }) })
  );
  expect(await screen.findByRole('button', { name: 'Action' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  expect(screen.getByRole('button', { name: '7+' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText('Page 2 of 3')).toBeInTheDocument();
  expect(catalogueCalls()).toBe(before);
  expect(fetchMock.mock.calls.filter(([url]) => url === '/api/genres')).toHaveLength(2);
  expect(replace).not.toHaveBeenCalled();
  expect(push).not.toHaveBeenCalled();
});

describe('SearchView media-type genre scoping', () => {
  const scopedGenres = {
    movie: [
      { id: 28, name: 'Action' },
      { id: 18, name: 'Drama' },
      { id: 10770, name: 'TV Movie' },
    ],
    tv: [
      { id: 18, name: 'Drama' },
      { id: 10764, name: 'Reality' },
      { id: 10765, name: 'Sci-Fi & Fantasy' },
    ],
  };

  const mockScopedFetch = (
    genresReply: () => Promise<{ ok: boolean; json?: () => Promise<unknown> }> = async () => ({
      ok: true,
      json: async () => scopedGenres,
    })
  ) => {
    const fetchMock = jest.fn(async (url: string) => {
      if (url === '/api/genres') return genresReply();
      return {
        ok: true,
        status: 200,
        json: async () => ({ page: 1, totalPages: 1, totalResults: 2, results }),
      };
    });
    global.fetch = fetchMock as unknown as typeof fetch;
    return fetchMock;
  };

  beforeEach(() => {
    clearApiResourceCache();
    localStorage.clear();
    localStorage.setItem('wts.country', '"US"');
    mockSearch = '';
    replace.mockClear();
    push.mockClear();
  });

  it('drops incompatible genre IDs in a single URL update when switching media types', async () => {
    mockSearch = 'type=movie&genre=18,10770&page=3&country=GB';
    mockScopedFetch();
    render(<SearchView />);

    await screen.findByRole('link', { name: /Dune: Part Two/ });
    await userEvent.click(screen.getByRole('button', { name: /Filters/ }));
    expect(await screen.findByRole('button', { name: 'TV Movie' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.queryByRole('button', { name: 'Reality' })).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');

    await userEvent.click(screen.getByRole('button', { name: 'Series' }));
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith('/?type=tv&genre=18&country=GB', { scroll: false });
  });

  it('drops TV-only genre IDs in a single URL update when switching from Series to Movies', async () => {
    mockSearch = 'type=tv&genre=10764,18&rating=7';
    mockScopedFetch();
    render(<SearchView />);

    await screen.findByRole('link', { name: /Dune: Part Two/ });
    await userEvent.click(screen.getByRole('button', { name: /Filters/ }));
    expect(await screen.findByRole('button', { name: 'Reality' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.queryByRole('button', { name: 'TV Movie' })).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');

    await userEvent.click(screen.getByRole('button', { name: 'Movies' }));
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith('/?type=movie&genre=18&rating=7', { scroll: false });
  });

  it('reconciles incompatible restored URL genre IDs once genre data loads', async () => {
    mockSearch = 'type=movie&genre=18,10764&page=2&country=GB';
    const fetchMock = mockScopedFetch();
    render(<SearchView />);

    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('/?type=movie&genre=18&country=GB', { scroll: false })
    );
    expect(replace).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: /Filters/ })).toHaveTextContent('1');

    const searchCalls = fetchMock.mock.calls
      .map(([url]) => String(url))
      .filter((url) => url.startsWith('/api/search'));
    const latestParams = new URLSearchParams(searchCalls[searchCalls.length - 1].split('?')[1]);
    expect(latestParams.get('type')).toBe('movie');
    expect(latestParams.get('genreIds')).toBe('18');
    expect(latestParams.get('page')).toBe('1');
  });

  it('preserves existing genre selections during genre-loading errors and reconciles after retry', async () => {
    mockSearch = 'type=movie&genre=18,10764&country=US';
    let attempt = 0;
    const fetchMock = mockScopedFetch(async () => {
      attempt += 1;
      if (attempt === 1) return { ok: false };
      return { ok: true, json: async () => scopedGenres };
    });
    render(<SearchView />);

    await screen.findByRole('link', { name: /Dune: Part Two/ });
    await userEvent.click(screen.getByRole('button', { name: /Filters/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent("We couldn't load genres");
    expect(screen.getByRole('button', { name: /Filters/ })).toHaveTextContent('2');
    expect(replace).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Retry genres' }));
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('/?type=movie&genre=18&country=US', { scroll: false })
    );
    expect(screen.getByRole('button', { name: /Filters/ })).toHaveTextContent('1');
    expect(screen.getByRole('button', { name: 'Drama' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: 'Reality' })).not.toBeInTheDocument();

    const searchCalls = fetchMock.mock.calls
      .map(([url]) => String(url))
      .filter((url) => url.startsWith('/api/search'));
    const latestParams = new URLSearchParams(searchCalls[searchCalls.length - 1].split('?')[1]);
    expect(latestParams.get('genreIds')).toBe('18');
  });
});

describe('SearchView Only my services empty state', () => {
  beforeEach(() => {
    clearApiResourceCache();
    localStorage.clear();
    localStorage.setItem('wts.country', '"DE"');
    mockSearch = '';
    replace.mockClear();
    push.mockClear();
  });

  it('mentions Only my services and country and offers only Show all services in search mode when no other filters are active', async () => {
    localStorage.setItem('wts.services', '[8,337]');
    mockSearch = 'q=Inception&sort=rating&mine=1&country=US';
    mockFetch({ ok: true, body: { page: 1, totalPages: 1, totalResults: 0, results: [] } });
    render(<SearchView />);

    expect(await screen.findByText('No titles found')).toBeInTheDocument();
    expect(
      screen.getByText(/Only my services is active for the United States\./)
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reset filters' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Show all services' }));
    expect(replace).toHaveBeenCalledWith('/?q=Inception&sort=rating&country=US', {
      scroll: false,
    });
  });

  it('mentions Only my services and country and offers only Show all services in browse mode when no other filters are active', async () => {
    localStorage.setItem('wts.services', '[8]');
    mockSearch = 'mine=1';
    mockFetch({ ok: true, body: { page: 1, totalPages: 1, totalResults: 0, results: [] } });
    render(<SearchView />);

    expect(await screen.findByText('Nothing matched those filters')).toBeInTheDocument();
    expect(screen.getByText(/Only my services is active for Germany\./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reset filters' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Show all services' }));
    expect(replace).toHaveBeenCalledWith('/', { scroll: false });
  });

  it('offers both Show all services and Reset filters when combined with a media type filter', async () => {
    localStorage.setItem('wts.services', '[8,337]');
    mockSearch = 'q=Inception&type=movie&mine=1&country=US';
    mockFetch({ ok: true, body: { page: 1, totalPages: 1, totalResults: 0, results: [] } });
    render(<SearchView />);

    expect(await screen.findByText('No titles found')).toBeInTheDocument();
    expect(
      screen.getByText(/Only my services is active for the United States\./)
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Show all services' }));
    expect(replace).toHaveBeenLastCalledWith('/?q=Inception&type=movie&country=US', {
      scroll: false,
    });

    await userEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(replace).toHaveBeenLastCalledWith('/?q=Inception&country=US', { scroll: false });
  });

  it('offers both Show all services and Reset filters when combined with popover filters', async () => {
    localStorage.setItem('wts.services', '[8]');
    mockSearch = 'genre=28&from=2010&rating=7&sort=rating&mine=1&country=GB';
    mockFetch({ ok: true, body: { page: 1, totalPages: 1, totalResults: 0, results: [] } });
    render(<SearchView />);

    expect(await screen.findByText('Nothing matched those filters')).toBeInTheDocument();
    expect(
      screen.getByText(/Only my services is active for the United Kingdom\./)
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Show all services' }));
    expect(replace).toHaveBeenLastCalledWith(
      '/?genre=28&from=2010&rating=7&sort=rating&country=GB',
      {
        scroll: false,
      }
    );

    await userEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(replace).toHaveBeenLastCalledWith('/?sort=rating&country=GB', { scroll: false });
  });

  it('keeps generic empty-state copy and Reset filters for a shared mine=1 URL with zero stored services', async () => {
    mockSearch = 'q=Inception&mine=1&country=US';
    mockFetch({ ok: true, body: { page: 1, totalPages: 1, totalResults: 0, results: [] } });
    render(<SearchView />);

    expect(await screen.findByText('No titles found')).toBeInTheDocument();
    expect(
      screen.getByText('Try a different spelling, or loosen the year, rating and genre filters.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show all services' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset filters' })).toBeInTheDocument();
  });

  it('preserves truncated empty-state copy and Reset filters when Only my services is active', async () => {
    localStorage.setItem('wts.services', '[8]');
    mockSearch = 'q=batman&mine=1';
    mockFetch({
      ok: true,
      body: {
        page: 1,
        totalPages: 1,
        totalResults: 0,
        results: [],
        resultsTruncated: true,
      },
    });
    render(<SearchView />);

    expect(await screen.findByText('No matches in the inspected results')).toBeInTheDocument();
    expect(
      screen.getByText(
        'This search is incomplete. Use a more specific title query to inspect more relevant matches.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show all services' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset filters' })).toBeInTheDocument();
  });

  it('preserves upstream-paged empty-state copy and Reset filters when Only my services is active', async () => {
    localStorage.setItem('wts.services', '[8]');
    mockSearch = 'q=batman&mine=1&page=2';
    mockFetch({
      ok: true,
      body: {
        page: 2,
        totalPages: 3,
        totalResults: 50,
        results: [],
        paginationScope: 'upstream',
      },
    });
    render(<SearchView />);

    expect(await screen.findByText('No matches on this page')).toBeInTheDocument();
    expect(
      screen.getByText('Try another page, or loosen the year, rating and genre filters.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show all services' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset filters' })).toBeInTheDocument();
  });
});

describe('SearchView person filter', () => {
  beforeEach(() => {
    clearApiResourceCache();
    localStorage.clear();
    localStorage.setItem('wts.country', '"DE"');
    mockSearch = '';
    replace.mockClear();
    push.mockClear();
  });

  it('shows the Featuring chip, tailored heading, preserves person in returnTo, and dismisses cleanly', async () => {
    localStorage.setItem('wts.services', '[8]');
    mockSearch = 'person=1892&personName=Matt+Damon&mine=1&country=DE';
    const fetchMock = mockFetch({
      ok: true,
      body: { page: 1, totalPages: 1, totalResults: 2, results },
    });
    render(<SearchView />);

    expect(
      await screen.findByRole('heading', {
        name: 'Featuring Matt Damon on your services in Germany',
      })
    ).toBeInTheDocument();
    const chip = screen.getByRole('button', { name: /Featuring Matt Damon/ });
    expect(chip).toBeInTheDocument();

    const params = searchUrl(fetchMock);
    expect(params.get('personId')).toBe('1892');
    expect(params.get('providerIds')).toBe('8');
    expect(params.get('watchRegion')).toBe('DE');
    expect(params.get('sort')).toBe('popularity');

    const card = await screen.findByRole('link', { name: /Dune: Part Two/ });
    const cardUrl = new URL(card.getAttribute('href')!, 'https://app.test');
    expect(cardUrl.searchParams.get('returnTo')).toBe(
      '/?person=1892&personName=Matt+Damon&mine=1&country=DE'
    );

    await userEvent.click(chip);
    expect(replace).toHaveBeenCalledWith('/?mine=1&country=DE', { scroll: false });
  });

  it('uses a fallback label when personName is omitted from the URL', async () => {
    mockSearch = 'person=1892&country=DE';
    mockFetch({
      ok: true,
      body: { page: 1, totalPages: 1, totalResults: 2, results },
    });
    render(<SearchView />);

    expect(
      await screen.findByRole('heading', { name: 'Featuring selected actor' })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Featuring selected actor/ })).toBeInTheDocument();
  });

  it('filters within the actor filmography when typing a query and clears person on Reset filters', async () => {
    mockSearch = 'person=1892&personName=Matt+Damon&q=bourne&country=DE';
    const fetchMock = mockFetch({
      ok: true,
      body: { page: 1, totalPages: 1, totalResults: 0, results: [] },
    });
    render(<SearchView />);

    expect(
      await screen.findByRole('heading', { name: 'Results for “bourne” featuring Matt Damon' })
    ).toBeInTheDocument();
    const params = searchUrl(fetchMock);
    expect(params.get('personId')).toBe('1892');
    expect(params.get('query')).toBe('bourne');

    await userEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(replace).toHaveBeenCalledWith('/?q=bourne&country=DE', { scroll: false });
  });

  it('keeps the actor filter in the URL while typing a new query in SearchBox', async () => {
    mockSearch = 'person=1892&personName=Matt+Damon&country=DE';
    mockFetch({ ok: true, body: { page: 1, totalPages: 1, totalResults: 2, results } });
    const replaceState = jest.spyOn(window.history, 'replaceState');
    try {
      render(<SearchView />);
      await screen.findByRole('link', { name: /Dune: Part Two/ });
      await userEvent.type(
        screen.getByRole('combobox', { name: 'Search movies and TV shows' }),
        'bourne'
      );
      await waitFor(() =>
        expect(replaceState).toHaveBeenLastCalledWith(
          null,
          '',
          '/?q=bourne&person=1892&personName=Matt+Damon&country=DE'
        )
      );
    } finally {
      replaceState.mockRestore();
      window.history.replaceState(null, '', '/');
    }
  });
});
