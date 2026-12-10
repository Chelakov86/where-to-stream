import { clearCache, stopCacheCleanup } from '@/app/cache';
import { clearRateLimits } from '@/app/utils/rateLimiter';
import {
  FILTERED_SEARCH_MAX_PAGES,
  FILTERED_SEARCH_CONCURRENCY,
  FILTERED_SEARCH_CACHE_TTL_SECONDS,
} from '@/app/config';
import { GET } from '@/app/api/search/route';
import * as tmdbApi from '@/app/tmdbApi';
import { TmdbError } from '@/app/tmdbClient';
import {
  TmdbCombinedCreditCast,
  TmdbSearchResponse,
  TmdbSearchResult,
  TmdbWatchProvidersResponse,
} from '@/app/tmdbTypes';

// Mock Next.js server components
jest.mock('next/server', () => {
  return {
    NextResponse: {
      json: jest.fn((data, options) => {
        return {
          json: () => Promise.resolve(data),
          status: options?.status || 200,
        };
      }),
    },
    NextRequest: jest.fn().mockImplementation((input: RequestInfo, init?: RequestInit) => {
      const request = new Request(input, init);
      const url = new URL(request.url);
      return {
        ...request,
        nextUrl: url,
      };
    }),
  };
});

// Import NextRequest after mocking
import { NextRequest } from 'next/server';

jest.mock('@/app/tmdbApi');
const mockedTmdbApi = tmdbApi as jest.Mocked<typeof tmdbApi>;

const createRequest = (searchParams: Record<string, string>) => {
  const url = new URL('http://localhost/api/search');
  Object.entries(searchParams).forEach(([key, value]) => {
    url.searchParams.set(key, value);
  });
  return new NextRequest(url.toString());
};

describe('GET /api/search', () => {
  beforeEach(() => {
    clearCache();
    clearRateLimits();
  });
  afterAll(() => stopCacheCleanup());
  describe('Parameter Validation', () => {
    it('should return 400 if query is missing in autocomplete mode', async () => {
      const req = createRequest({ mode: 'autocomplete' });
      const res = await GET(req);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'Query parameter is required' });
    });
  });

  describe('Browse mode (no query)', () => {
    const discoverPage = (results: TmdbSearchResult[], totalPages = 3): TmdbSearchResponse => ({
      page: 1,
      results,
      total_pages: totalPages,
      total_results: results.length,
    });
    const movie: TmdbSearchResult = {
      id: 10,
      title: 'Popular Movie',
      release_date: '2025-01-01',
      poster_path: '/movie.jpg',
      vote_average: 7.5,
      genre_ids: [28],
      popularity: 100,
    };
    const show: TmdbSearchResult = {
      id: 20,
      name: 'Popular Show',
      first_air_date: '2024-01-01',
      poster_path: '/show.jpg',
      vote_average: 8.5,
      genre_ids: [18],
      popularity: 250,
    };

    beforeEach(() => {
      jest.clearAllMocks();
      mockedTmdbApi.discoverMovies.mockResolvedValue(discoverPage([movie]));
      mockedTmdbApi.discoverTv.mockResolvedValue(discoverPage([show], 7));
    });

    it('discovers popular movies and series in the watch region, interleaved by upstream rank', async () => {
      const res = await GET(createRequest({ watchRegion: 'DE' }));
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(mockedTmdbApi.searchMovies).not.toHaveBeenCalled();
      expect(mockedTmdbApi.discoverMovies).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 1,
          watchRegion: 'DE',
          withWatchProviders: undefined,
          withWatchMonetizationTypes: 'flatrate|free|ads|rent|buy',
          sortBy: 'popularity.desc',
          voteCountGte: 50,
        })
      );
      expect(mockedTmdbApi.discoverTv).toHaveBeenCalledWith(
        expect.objectContaining({
          watchRegion: 'DE',
          withWatchProviders: undefined,
          withWatchMonetizationTypes: 'flatrate|free|ads|rent|buy',
          sortBy: 'popularity.desc',
        })
      );
      expect(data.results.map((r: { title: string }) => r.title)).toEqual([
        'Popular Movie',
        'Popular Show',
      ]);
      expect(data.results[0]).toEqual({
        id: 10,
        type: 'movie',
        title: 'Popular Movie',
        year: 2025,
        posterUrl: 'https://image.tmdb.org/t/p/w342/movie.jpg',
        rating: 7.5,
        genres: [28],
        popularity: 100,
      });
      expect(data.totalPages).toBe(7);
    });

    it.each([
      ['default (omitted)', {}],
      ['explicit popularity', { sort: 'popularity' }],
      ['relevance fallback', { sort: 'relevance' }],
    ] as [string, Record<string, string>][])(
      'interleaves movies and series by upstream rank for type="all" popularity browse (%s)',
      async (_label, sortParam) => {
        const movies: TmdbSearchResult[] = [
          { ...movie, id: 101, title: 'Movie #1', popularity: 90 },
          { ...movie, id: 102, title: 'Movie #2', popularity: 60 },
          { ...movie, id: 103, title: 'Movie #3', popularity: 30 },
        ];
        const shows: TmdbSearchResult[] = [
          { ...show, id: 201, name: 'Series #1', popularity: 800 },
          { ...show, id: 202, name: 'Series #2', popularity: 500 },
        ];
        mockedTmdbApi.discoverMovies.mockResolvedValue(discoverPage(movies));
        mockedTmdbApi.discoverTv.mockResolvedValue(discoverPage(shows));

        const res = await GET(createRequest({ type: 'all', watchRegion: 'US', ...sortParam }));
        const data = await res.json();

        expect(res.status).toBe(200);
        expect(
          data.results.map((r: { type: string; title: string }) => `${r.type}:${r.title}`)
        ).toEqual([
          'movie:Movie #1',
          'tv:Series #1',
          'movie:Movie #2',
          'tv:Series #2',
          'movie:Movie #3',
        ]);
      }
    );

    it.each([
      ['rating', ['tv:Beta', 'tv:Delta', 'movie:Gamma', 'movie:Alpha']],
      ['newest', ['tv:Delta', 'movie:Gamma', 'movie:Alpha', 'tv:Beta']],
      ['oldest', ['tv:Beta', 'movie:Alpha', 'movie:Gamma', 'tv:Delta']],
      ['title', ['movie:Alpha', 'tv:Beta', 'tv:Delta', 'movie:Gamma']],
    ] as [string, string[]][])(
      'sorts combined type="all" browse results globally for explicit %s sort',
      async (sort, expectedOrder) => {
        const movies: TmdbSearchResult[] = [
          {
            ...movie,
            id: 101,
            title: 'Gamma',
            release_date: '2023-05-01',
            vote_average: 7.2,
            popularity: 10,
          },
          {
            ...movie,
            id: 102,
            title: 'Alpha',
            release_date: '2020-01-01',
            vote_average: 6.5,
            popularity: 20,
          },
        ];
        const shows: TmdbSearchResult[] = [
          {
            ...show,
            id: 201,
            name: 'Beta',
            first_air_date: '2018-03-01',
            vote_average: 9.1,
            popularity: 900,
          },
          {
            ...show,
            id: 202,
            name: 'Delta',
            first_air_date: '2025-07-01',
            vote_average: 8.4,
            popularity: 800,
          },
        ];
        mockedTmdbApi.discoverMovies.mockResolvedValue(discoverPage(movies));
        mockedTmdbApi.discoverTv.mockResolvedValue(discoverPage(shows));

        const res = await GET(createRequest({ type: 'all', watchRegion: 'US', sort }));
        const data = await res.json();

        expect(res.status).toBe(200);
        expect(
          data.results.map((r: { type: string; title: string }) => `${r.type}:${r.title}`)
        ).toEqual(expectedOrder);
      }
    );

    it('defaults to the US with regional monetization types when no watch region is given', async () => {
      await GET(createRequest({}));
      expect(mockedTmdbApi.discoverMovies).toHaveBeenCalledWith(
        expect.objectContaining({
          watchRegion: 'US',
          withWatchProviders: undefined,
          withWatchMonetizationTypes: 'flatrate|free|ads|rent|buy',
        })
      );
      expect(mockedTmdbApi.discoverTv).toHaveBeenCalledWith(
        expect.objectContaining({
          watchRegion: 'US',
          withWatchProviders: undefined,
          withWatchMonetizationTypes: 'flatrate|free|ads|rent|buy',
        })
      );
    });

    it('passes providers, genres, language, rating and year range to discover without overriding monetization types', async () => {
      await GET(
        createRequest({
          type: 'tv',
          watchRegion: 'GB',
          providerIds: '8,337',
          genreIds: '18,10765',
          language: 'en',
          minRating: '7',
          yearFrom: '2010',
          yearTo: '2020',
          sort: 'rating',
          page: '2',
        })
      );

      expect(mockedTmdbApi.discoverMovies).not.toHaveBeenCalled();
      expect(mockedTmdbApi.discoverTv).toHaveBeenCalledWith({
        page: 2,
        watchRegion: 'GB',
        withWatchProviders: '8|337',
        withWatchMonetizationTypes: undefined,
        withGenres: '18|10765',
        language: 'en',
        sortBy: 'vote_average.desc',
        voteAverageGte: 7,
        voteCountGte: 50,
        firstAirDateGte: '2010-01-01',
        firstAirDateLte: '2020-12-31',
      });
    });

    it('preserves provider-scoped browse for both movies and TV without monetization type filter', async () => {
      await GET(
        createRequest({
          type: 'all',
          watchRegion: 'DE',
          providerIds: '8,9',
        })
      );

      expect(mockedTmdbApi.discoverMovies).toHaveBeenCalledWith(
        expect.objectContaining({
          watchRegion: 'DE',
          withWatchProviders: '8|9',
          withWatchMonetizationTypes: undefined,
        })
      );
      expect(mockedTmdbApi.discoverTv).toHaveBeenCalledWith(
        expect.objectContaining({
          watchRegion: 'DE',
          withWatchProviders: '8|9',
          withWatchMonetizationTypes: undefined,
        })
      );
    });

    it('limits newest-first browsing to titles released by today', async () => {
      await GET(createRequest({ type: 'movie', sort: 'newest' }));
      expect(mockedTmdbApi.discoverMovies).toHaveBeenCalledWith(
        expect.objectContaining({
          sortBy: 'primary_release_date.desc',
          releaseDateLte: new Date().toISOString().slice(0, 10),
        })
      );
    });
  });

  describe.each(['movie', 'tv', 'all'])('Global search sorting: %s', (type) => {
    it.each(['rating', 'popularity', 'newest', 'oldest', 'title'])(
      'orders %s across page boundaries without requiring a filter',
      async (sort) => {
        const upstreamPage = (page: number): TmdbSearchResponse => ({
          page,
          total_pages: 2,
          total_results: 24,
          results: Array.from({ length: 12 }, (_, index) => {
            const rank = (page - 1) * 12 + index + 1;
            return {
              id: rank,
              poster_path: null,
              genre_ids: [],
              title: String(25 - rank).padStart(2, '0'),
              name: String(25 - rank).padStart(2, '0'),
              release_date: `${2000 + rank}-01-01`,
              first_air_date: `${2000 + rank}-01-01`,
              vote_average: rank / 3,
              popularity: rank,
            };
          }),
        });
        mockedTmdbApi.searchMovies.mockImplementation(async (p) => upstreamPage(p.page ?? 1));
        mockedTmdbApi.searchTv.mockImplementation(async (p) => upstreamPage(p.page ?? 1));
        const results: { id: number; type: string }[] = [];
        const pages = type === 'all' ? 3 : 2;
        for (let page = 1; page <= pages; page++) {
          const data = await (
            await GET(createRequest({ query: 'sorted', type, sort, page: String(page) }))
          ).json();
          expect(data.totalResults).toBe(type === 'all' ? 48 : 24);
          expect(data.totalPages).toBe(pages);
          results.push(...data.results);
        }
        const ids = results.map((r) => r.id);
        expect(ids[0]).toBe(sort === 'oldest' ? 1 : 24);
        expect(ids[ids.length - 1]).toBe(sort === 'oldest' ? 24 : 1);
        for (let i = 1; i < ids.length; i++) {
          if (sort === 'oldest') expect(ids[i]).toBeGreaterThanOrEqual(ids[i - 1]);
          else expect(ids[i]).toBeLessThanOrEqual(ids[i - 1]);
        }
        expect(new Set(results.map((r) => `${r.type}:${r.id}`)).size).toBe(results.length);
      }
    );
  });

  it('interleaves mixed Best match by upstream rank rather than popularity', async () => {
    const page = (type: 'movie' | 'tv', number: number): TmdbSearchResponse => ({
      page: number,
      total_pages: 2,
      total_results: 4,
      results: [0, 1].map((index) => ({
        id: number * 10 + index,
        poster_path: null,
        genre_ids: [],
        title: `${type} ${number} ${index}`,
        name: `${type} ${number} ${index}`,
        popularity: number * 100 + index,
        vote_average: 5,
      })),
    });
    mockedTmdbApi.searchMovies.mockImplementation(async (p) => page('movie', p.page ?? 1));
    mockedTmdbApi.searchTv.mockImplementation(async (p) => page('tv', p.page ?? 1));
    const data = await (
      await GET(createRequest({ query: 'rank', type: 'all', minRating: '1' }))
    ).json();
    expect(data.results.map((r: { title: string }) => r.title)).toEqual([
      'movie 1 0',
      'tv 1 0',
      'movie 1 1',
      'tv 1 1',
      'movie 2 0',
      'tv 2 0',
      'movie 2 1',
      'tv 2 1',
    ]);
  });

  describe.each(['movie', 'tv', 'all'] as const)('%s original-language filtering', (type) => {
    beforeEach(() => {
      jest.clearAllMocks();
      const response = (page = 1): TmdbSearchResponse => ({
        page,
        total_pages: 3,
        total_results: 60,
        results: Array.from({ length: 20 }, (_, index) => ({
          id: (page - 1) * 20 + index + 1,
          title: `Movie ${page}-${index}`,
          name: `Series ${page}-${index}`,
          poster_path: null,
          vote_average: 8,
          genre_ids: [18],
          popularity: index,
          // First-page English titles and unknown-language titles must not match German.
          original_language: page === 1 ? 'en' : index === 19 ? undefined : 'de',
        })),
      });
      mockedTmdbApi.searchMovies.mockImplementation(async ({ page }) => response(page));
      mockedTmdbApi.searchTv.mockImplementation(async ({ page }) => response(page));
    });

    it('filters all collected pages before counting and paginating without localizing text', async () => {
      const params = { query: 'Batman', type, language: 'de' };
      const count = type === 'all' ? 76 : 38;
      const first = await (await GET(createRequest(params))).json();
      expect(first.totalResults).toBe(count);
      expect(first.totalPages).toBe(Math.ceil(count / 20));
      expect(first.results).toHaveLength(20);
      expect(
        first.results.every((r: { originalLanguage: string }) => r.originalLanguage === 'de')
      ).toBe(true);
      expect(first).not.toHaveProperty('paginationScope');

      const identities = first.results.map(
        (r: { type: string; id: number }) => `${r.type}:${r.id}`
      );
      for (let page = 2; page <= first.totalPages; page++) {
        const next = await (await GET(createRequest({ ...params, page: String(page) }))).json();
        expect(next.totalResults).toBe(count);
        identities.push(
          ...next.results.map((r: { type: string; id: number }) => `${r.type}:${r.id}`)
        );
      }
      expect(new Set(identities).size).toBe(count);
      for (const mock of [mockedTmdbApi.searchMovies, mockedTmdbApi.searchTv]) {
        for (const [upstream] of mock.mock.calls) expect(upstream).not.toHaveProperty('language');
      }
      expect(
        mockedTmdbApi.searchMovies.mock.calls.length + mockedTmdbApi.searchTv.mock.calls.length
      ).toBe(type === 'all' ? 6 : 3);

      // A different language must not reuse the German snapshot.
      const english = await (await GET(createRequest({ ...params, language: 'en' }))).json();
      expect(english.totalResults).toBe(type === 'all' ? 40 : 20);
      expect(
        english.results.every((r: { originalLanguage: string }) => r.originalLanguage === 'en')
      ).toBe(true);
    });

    it('preserves all languages when no original-language filter is selected', async () => {
      const data = await (await GET(createRequest({ query: 'Batman', type, page: '2' }))).json();
      expect(data.results.some((r: { originalLanguage?: string }) => !r.originalLanguage)).toBe(
        true
      );
      expect(data.totalResults).toBe(type === 'all' ? 120 : 60);
    });

    it('filters autocomplete locally and marks its counts as upstream', async () => {
      const data = await (
        await GET(
          createRequest({
            query: 'Batman',
            type,
            language: 'de',
            mode: 'autocomplete',
          })
        )
      ).json();
      expect(data.results).toEqual([]);
      expect(data.paginationScope).toBe('upstream');
    });
  });

  describe('Search sorting and filtering', () => {
    beforeEach(() => {
      jest.clearAllMocks();
      mockedTmdbApi.searchMovies.mockResolvedValue({
        page: 1,
        total_pages: 1,
        total_results: 3,
        results: [
          {
            id: 1,
            title: 'B',
            release_date: '2001-01-01',
            poster_path: null,
            vote_average: 6,
            genre_ids: [28],
            popularity: 3,
          },
          {
            id: 2,
            title: 'A',
            release_date: '1999-01-01',
            poster_path: null,
            vote_average: 9,
            genre_ids: [18],
            popularity: 2,
          },
          {
            id: 3,
            title: 'C',
            release_date: '2010-01-01',
            poster_path: null,
            vote_average: 7,
            genre_ids: [28, 18],
            popularity: 1,
          },
        ],
      });
    });

    it('sorts search results by the requested order', async () => {
      const res = await GET(createRequest({ query: 'x', type: 'movie', sort: 'rating' }));
      const data = await res.json();
      expect(data.results.map((r: { id: number }) => r.id)).toEqual([2, 3, 1]);
    });

    it('keeps relevance order by default', async () => {
      const res = await GET(createRequest({ query: 'x', type: 'movie' }));
      const data = await res.json();
      expect(data.results.map((r: { id: number }) => r.id)).toEqual([1, 2, 3]);
    });

    it('filters search results by any selected genre', async () => {
      const res = await GET(createRequest({ query: 'x', type: 'movie', genreIds: '18' }));
      const data = await res.json();
      expect(data.results.map((r: { id: number }) => r.id)).toEqual([2, 3]);
    });

    it('filters search results to a year range when both bounds are given', async () => {
      const res = await GET(
        createRequest({ query: 'x', type: 'movie', yearFrom: '2000', yearTo: '2009' })
      );
      const data = await res.json();
      expect(data.results.map((r: { id: number }) => r.id)).toEqual([1]);
    });

    it('filters search results by yearFrom alone', async () => {
      const res = await GET(createRequest({ query: 'x', type: 'movie', yearFrom: '2005' }));
      const data = await res.json();
      expect(data.results.map((r: { id: number }) => r.id)).toEqual([3]);
    });

    it('filters search results by yearTo alone', async () => {
      const res = await GET(createRequest({ query: 'x', type: 'movie', yearTo: '2000' }));
      const data = await res.json();
      expect(data.results.map((r: { id: number }) => r.id)).toEqual([2]);
    });
  });

  describe.each(['movie', 'tv', 'all'] as const)('%s filtered pagination contract', (type) => {
    const filters: [string, Record<string, string>][] = [
      ['rating', { minRating: '8' }],
      ['genre', { genreIds: '28' }],
      ['services', { providerIds: '8', watchRegion: 'DE' }],
      ['combined', { minRating: '8', genreIds: '28', providerIds: '8', watchRegion: 'DE' }],
    ];
    const item = (id: number, matches: boolean): TmdbSearchResult => ({
      id,
      title: `Title ${id}`,
      name: `Title ${id}`,
      release_date: '2005-01-01',
      first_air_date: '2005-01-01',
      poster_path: null,
      vote_average: matches ? 9 : 5,
      genre_ids: matches ? [28] : [18],
      popularity: 1,
    });

    beforeEach(() => {
      jest.clearAllMocks();
      const upstream = (page: number): TmdbSearchResponse => ({
        page,
        total_pages: 4,
        total_results: 80,
        // Page 1 has no matches, page 3 is empty, and page 4 has one last match.
        results:
          page === 3
            ? []
            : Array.from({ length: page === 4 ? 1 : 20 }, (_, i) =>
                item((page - 1) * 20 + i + 1, page !== 1)
              ),
      });
      mockedTmdbApi.searchMovies.mockImplementation(async (p) => upstream(p.page ?? 1));
      mockedTmdbApi.searchTv.mockImplementation(async (p) => upstream(p.page ?? 1));
      mockedTmdbApi.getWatchProviders.mockImplementation(
        async (_type, id): Promise<TmdbWatchProvidersResponse> => ({
          id,
          results:
            id > 20
              ? {
                  DE: {
                    flatrate: [
                      {
                        provider_id: 8,
                        provider_name: 'Netflix',
                        logo_path: '',
                        display_priority: 1,
                      },
                    ],
                  },
                }
              : {},
        })
      );
    });

    it.each(filters)(
      'paginates %s matches across upstream gaps and reuses the snapshot',
      async (_name, filter) => {
        const request = (page: number) =>
          createRequest({ query: 'Batman', type, ...filter, page: String(page) });
        const first = await (await GET(request(1))).json();
        const second = await (await GET(request(2))).json();
        const expectedTotal = type === 'all' ? 42 : 21;
        const totalPages = Math.ceil(expectedTotal / 20);
        expect(first).toMatchObject({ page: 1, totalResults: expectedTotal, totalPages });
        expect(first).not.toHaveProperty('paginationScope');
        expect(first).not.toHaveProperty('resultsTruncated');
        expect(first.results).toHaveLength(20);
        expect(first.results.every((r: { id: number }) => r.id > 20)).toBe(true);
        expect(second.page).toBe(2);
        expect(second.results).toHaveLength(type === 'all' ? 20 : 1);
        const last = await (await GET(request(99))).json();
        expect(last.page).toBe(totalPages);
        expect(last.results).toHaveLength(type === 'all' ? 2 : 1);
        expect(last.results.some((r: { id: number }) => r.id === 61)).toBe(true);
        const keys = [...first.results, ...second.results].map(
          (r: { type: string; id: number }) => `${r.type}:${r.id}`
        );
        expect(new Set(keys).size).toBe(keys.length);
        expect(mockedTmdbApi.searchMovies).toHaveBeenCalledTimes(type === 'tv' ? 0 : 4);
        expect(mockedTmdbApi.searchTv).toHaveBeenCalledTimes(type === 'movie' ? 0 : 4);
      }
    );

    it.each(filters)(
      'marks bounded %s searches incomplete even with no matches',
      async (_name, filter) => {
        const upstream: TmdbSearchResponse = {
          page: 1,
          total_pages: 600,
          total_results: 12000,
          results: [item(1, false)],
        };
        mockedTmdbApi.searchMovies.mockResolvedValue(upstream);
        mockedTmdbApi.searchTv.mockResolvedValue(upstream);
        const data = await (await GET(createRequest({ query: 'Batman', type, ...filter }))).json();
        expect(data).toMatchObject({
          page: 1,
          totalPages: 1,
          totalResults: 0,
          results: [],
          resultsTruncated: true,
        });
        expect(data).not.toHaveProperty('paginationScope');
        expect(mockedTmdbApi.searchMovies).toHaveBeenCalledTimes(
          type === 'tv' ? 0 : FILTERED_SEARCH_MAX_PAGES
        );
        expect(mockedTmdbApi.searchTv).toHaveBeenCalledTimes(
          type === 'movie' ? 0 : FILTERED_SEARCH_MAX_PAGES
        );
      }
    );
  });

  it('isolates filtered snapshots by provider, country and filter values', async () => {
    mockedTmdbApi.searchMovies.mockResolvedValue({
      page: 1,
      total_pages: 1,
      total_results: 1,
      results: [
        {
          id: 1,
          title: 'Match',
          vote_average: 9,
          genre_ids: [28],
          poster_path: null,
          popularity: 1,
        },
      ],
    });
    mockedTmdbApi.getWatchProviders.mockResolvedValue({
      id: 1,
      results: {
        DE: {
          flatrate: [
            { provider_id: 8, provider_name: 'Netflix', logo_path: '', display_priority: 1 },
          ],
        },
      },
    });
    const request = (filter: Record<string, string>) =>
      createRequest({
        query: 'cache-isolation',
        type: 'movie',
        providerIds: '8',
        watchRegion: 'DE',
        ...filter,
      });
    expect(await (await GET(request({}))).json()).toMatchObject({ totalResults: 1 });
    expect(await (await GET(request({ watchRegion: 'US' }))).json()).toMatchObject({
      totalResults: 0,
    });
    expect(await (await GET(request({ providerIds: '9' }))).json()).toMatchObject({
      totalResults: 0,
    });
    expect(await (await GET(request({ minRating: '10' }))).json()).toMatchObject({
      totalResults: 0,
    });
    expect(await (await GET(request({ genreIds: '18' }))).json()).toMatchObject({
      totalResults: 0,
    });
    expect(await (await GET(request({}))).json()).toMatchObject({ totalResults: 1 });
  });

  it('rejects provider lookup failures without caching an incomplete filtered snapshot', async () => {
    mockedTmdbApi.searchMovies.mockResolvedValue({
      page: 1,
      total_pages: 1,
      total_results: 1,
      results: [
        { id: 1, title: 'Match', poster_path: null, popularity: 1, vote_average: 9, genre_ids: [] },
      ],
    });
    mockedTmdbApi.getWatchProviders.mockRejectedValueOnce(new TmdbError(503, 'Unavailable'));
    const request = () =>
      createRequest({
        query: 'provider-retry',
        type: 'movie',
        providerIds: '8',
        watchRegion: 'DE',
      });
    expect((await GET(request())).status).toBe(503);
    mockedTmdbApi.getWatchProviders.mockResolvedValue({
      id: 1,
      results: {
        DE: {
          flatrate: [
            { provider_id: 8, provider_name: 'Netflix', logo_path: '', display_priority: 1 },
          ],
        },
      },
    });
    expect(await (await GET(request())).json()).toMatchObject({ totalResults: 1 });
  });

  it('keeps unfiltered title searches and autocomplete on their requested upstream page', async () => {
    jest.clearAllMocks();
    mockedTmdbApi.searchMovies.mockResolvedValue({
      page: 3,
      total_pages: 10,
      total_results: 200,
      results: [],
    });
    await GET(createRequest({ query: 'Batman', type: 'movie', page: '3', watchRegion: 'DE' }));
    await GET(
      createRequest({
        query: 'Batman',
        type: 'movie',
        page: '3',
        mode: 'autocomplete',
        minRating: '8',
      })
    );
    expect(mockedTmdbApi.searchMovies).toHaveBeenCalledTimes(2);
    expect(mockedTmdbApi.searchMovies.mock.calls.every(([p]) => p.page === 3)).toBe(true);
  });

  describe.each(['movie', 'tv'] as const)('%s year-range contract', (type) => {
    const catalogue = [1999, 2000, 2005, 2020, 2021, undefined].map((year, index) => ({
      id: index + 1,
      title: 'Batman',
      name: 'Batman',
      release_date: year ? `${year}-01-01` : '',
      first_air_date: year ? `${year}-01-01` : '',
      poster_path: null,
      vote_average: 7,
      genre_ids: [],
      popularity: 1,
    }));

    beforeEach(() => {
      jest.clearAllMocks();
      // Model the actual upstream behavior: an exact-year parameter discards
      // all other years before the route gets a chance to apply its range.
      mockedTmdbApi.searchMovies.mockImplementation(async (params) => ({
        page: params.page ?? 1,
        total_pages: 1,
        total_results: catalogue.length,
        results: catalogue.filter(
          (r) => !params.year || r.release_date.startsWith(`${params.year}-`)
        ),
      }));
      mockedTmdbApi.searchTv.mockImplementation(async (params) => ({
        page: params.page ?? 1,
        total_pages: 1,
        total_results: catalogue.length,
        results: catalogue.filter(
          (r) =>
            !params.firstAirDateYear || r.first_air_date.startsWith(`${params.firstAirDateYear}-`)
        ),
      }));
    });

    it.each([
      [{ yearFrom: '2000' }, [2000, 2005, 2020, 2021]],
      [{ yearTo: '2020' }, [1999, 2000, 2005, 2020]],
      [{ yearFrom: '2000', yearTo: '2020' }, [2000, 2005, 2020]],
      [{ yearFrom: '2005', yearTo: '2005' }, [2005]],
    ] as [Record<string, string>, number[]][])(
      'preserves inclusive years for %j',
      async (bounds, expectedYears) => {
        const response = await GET(createRequest({ query: 'Batman', type, ...bounds }));
        const data = await response.json();
        expect(data.results.map((r: { year: number }) => r.year)).toEqual(expectedYears);
        const mock = type === 'movie' ? mockedTmdbApi.searchMovies : mockedTmdbApi.searchTv;
        const yearKey = type === 'movie' ? 'year' : 'firstAirDateYear';
        const upstreamParams = mock.mock.calls[0][0];
        if (bounds.yearFrom && bounds.yearFrom === bounds.yearTo) {
          expect(upstreamParams).toHaveProperty(yearKey, Number(bounds.yearFrom));
        } else {
          expect(upstreamParams).not.toHaveProperty(yearKey);
        }
      }
    );

    it('finds matches beyond an empty upstream page and counts only those matches', async () => {
      const upstreamPage = (page: number): TmdbSearchResponse => ({
        page,
        total_pages: 3,
        total_results: 3,
        results: [catalogue[page === 2 ? 2 : 0]],
      });
      mockedTmdbApi.searchMovies.mockImplementation(async (p) => upstreamPage(p.page ?? 1));
      mockedTmdbApi.searchTv.mockImplementation(async (p) => upstreamPage(p.page ?? 1));
      const response = await GET(
        createRequest({ query: 'Batman', type, yearFrom: '2000', yearTo: '2020' })
      );
      const data = await response.json();
      expect(data).toMatchObject({ page: 1, totalPages: 1, totalResults: 1 });
      expect(data).not.toHaveProperty('paginationScope');
      expect(data.results.map((r: { year: number }) => r.year)).toEqual([2005]);
    });

    it('filters and sorts across upstream pages before paginating, reusing the snapshot', async () => {
      const upstreamPage = (page: number): TmdbSearchResponse => ({
        page,
        total_pages: 3,
        total_results: 60,
        results: Array.from({ length: 20 }, (_, index) => ({
          ...catalogue[2],
          id: (page - 1) * 20 + index + 1,
          vote_average: page,
        })),
      });
      mockedTmdbApi.searchMovies.mockImplementation(async (p) => upstreamPage(p.page ?? 1));
      mockedTmdbApi.searchTv.mockImplementation(async (p) => upstreamPage(p.page ?? 1));
      const request = (page: number) =>
        createRequest({
          query: 'Batman',
          type,
          yearFrom: '2000',
          yearTo: '2020',
          minRating: '2',
          sort: 'rating',
          page: String(page),
        });
      const first = await (await GET(request(1))).json();
      const second = await (await GET(request(2))).json();
      expect(first).toMatchObject({ page: 1, totalPages: 2, totalResults: 40 });
      expect(second).toMatchObject({ page: 2, totalPages: 2, totalResults: 40 });
      expect(first.results.map((r: { id: number }) => r.id)).toEqual(
        Array.from({ length: 20 }, (_, i) => i + 41)
      );
      expect(second.results.map((r: { id: number }) => r.id)).toEqual(
        Array.from({ length: 20 }, (_, i) => i + 21)
      );
      const mock = type === 'movie' ? mockedTmdbApi.searchMovies : mockedTmdbApi.searchTv;
      expect(mock).toHaveBeenCalledTimes(3);
      const beyond = await (await GET(request(99))).json();
      expect(beyond.page).toBe(2);
      const otherRange = createRequest({ query: 'Batman', type, yearTo: '1990' });
      expect(await (await GET(otherRange)).json()).toMatchObject({
        totalResults: 0,
        totalPages: 1,
      });
      expect(mock).toHaveBeenCalledTimes(6);
    });

    it('bounds page fetches and concurrency and marks partial counts explicitly', async () => {
      let active = 0;
      let peak = 0;
      const upstreamPage = async (page: number): Promise<TmdbSearchResponse> => {
        active++;
        peak = Math.max(peak, active);
        await Promise.resolve();
        active--;
        return {
          page,
          total_pages: 600,
          total_results: 12000,
          results: [{ ...catalogue[2], id: page }],
        };
      };
      mockedTmdbApi.searchMovies.mockImplementation((p) => upstreamPage(p.page ?? 1));
      mockedTmdbApi.searchTv.mockImplementation((p) => upstreamPage(p.page ?? 1));
      const data = await (
        await GET(createRequest({ query: 'Batman', type, yearFrom: '2000' }))
      ).json();
      expect(data).toMatchObject({
        resultsTruncated: true,
        totalResults: FILTERED_SEARCH_MAX_PAGES,
      });
      const mock = type === 'movie' ? mockedTmdbApi.searchMovies : mockedTmdbApi.searchTv;
      expect(mock).toHaveBeenCalledTimes(FILTERED_SEARCH_MAX_PAGES);
      expect(peak).toBeLessThanOrEqual(FILTERED_SEARCH_CONCURRENCY);
      expect(mock.mock.calls.every(([p]) => p.page! <= 500)).toBe(true);
    });

    it('rejects a failed upstream page and allows a complete retry', async () => {
      const response = (page: number): TmdbSearchResponse => ({
        page,
        total_pages: 2,
        total_results: 2,
        results: [{ ...catalogue[2], id: page }],
      });
      let fail = true;
      const upstream = async (page: number) => {
        if (page === 2 && fail) throw new TmdbError(503, 'Unavailable');
        return response(page);
      };
      mockedTmdbApi.searchMovies.mockImplementation((p) => upstream(p.page ?? 1));
      mockedTmdbApi.searchTv.mockImplementation((p) => upstream(p.page ?? 1));
      const request = () => createRequest({ query: 'Batman', type, yearTo: '2020' });
      expect((await GET(request())).status).toBe(503);
      fail = false;
      expect(await (await GET(request())).json()).toMatchObject({ totalResults: 2 });
    });
  });

  it('shares concurrent snapshots and refreshes them after the cache TTL', async () => {
    const clock = jest.spyOn(Date, 'now');
    const startedAt = Date.now();
    clock.mockReturnValue(startedAt);
    mockedTmdbApi.searchMovies.mockImplementation(async (p) => ({
      page: p.page ?? 1,
      total_pages: 2,
      total_results: 2,
      results: [
        {
          id: p.page ?? 1,
          title: 'Batman',
          release_date: '2005-01-01',
          poster_path: null,
          vote_average: 7,
          genre_ids: [],
          popularity: 1,
        },
      ],
    }));
    const request = () => createRequest({ query: 'Batman', type: 'movie', yearFrom: '2000' });
    try {
      const responses = await Promise.all([GET(request()), GET(request())]);
      expect(responses.every((r) => r.status === 200)).toBe(true);
      expect(mockedTmdbApi.searchMovies).toHaveBeenCalledTimes(2);
      clock.mockReturnValue(startedAt + FILTERED_SEARCH_CACHE_TTL_SECONDS * 1000 + 1);
      expect((await GET(request())).status).toBe(200);
      expect(mockedTmdbApi.searchMovies).toHaveBeenCalledTimes(4);
    } finally {
      clock.mockRestore();
    }
  });

  it('deduplicates repeated titles while retaining distinct movie and TV IDs', async () => {
    const item = {
      id: 1,
      title: 'Batman',
      name: 'Batman',
      release_date: '2005-01-01',
      first_air_date: '2005-01-01',
      poster_path: null,
      vote_average: 7,
      genre_ids: [],
      popularity: 1,
    };
    const response = { page: 1, total_pages: 2, total_results: 2, results: [item] };
    mockedTmdbApi.searchMovies.mockResolvedValue(response);
    mockedTmdbApi.searchTv.mockResolvedValue(response);
    const data = await (
      await GET(createRequest({ query: 'Batman', type: 'all', yearFrom: '2000' }))
    ).json();
    expect(data.totalResults).toBe(2);
    expect(data.results.map((r: { type: string }) => r.type)).toEqual(['movie', 'tv']);
  });

  describe('TMDB Integration', () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    it('should call searchMovies and return normalized results for type=movie', async () => {
      const req = createRequest({ query: 'Dune', type: 'movie' });
      const mockResponse: TmdbSearchResponse = {
        page: 1,
        total_pages: 1,
        total_results: 1,
        results: [
          {
            id: 123,
            title: 'Dune',
            release_date: '2021-09-15',
            poster_path: '/d5NXSklXo0qyIY2VhrJUdJ9qpGu.jpg',
            vote_average: 7.9,
            genre_ids: [878, 12],
            overview: 'A mythic and emotionally charged hero’s journey...',
            popularity: 150.0,
          },
        ],
      };

      mockedTmdbApi.searchMovies.mockResolvedValueOnce(mockResponse);

      const res = await GET(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(mockedTmdbApi.searchMovies).toHaveBeenCalledWith(
        expect.objectContaining({ query: 'Dune', page: 1 })
      );
      expect(mockedTmdbApi.searchTv).not.toHaveBeenCalled();
      expect(data).toEqual({
        page: 1,
        totalPages: 1,
        totalResults: 1,
        results: [
          {
            id: 123,
            type: 'movie',
            title: 'Dune',
            year: 2021,
            posterUrl: 'https://image.tmdb.org/t/p/w342/d5NXSklXo0qyIY2VhrJUdJ9qpGu.jpg',
            rating: 7.9,
            genres: [878, 12],
            overview: 'A mythic and emotionally charged hero’s journey...',
            popularity: 150.0,
          },
        ],
      });
    });

    it('should call searchTv and return normalized results for type=tv', async () => {
      const req = createRequest({ query: 'Chernobyl', type: 'tv' });
      const mockResponse: TmdbSearchResponse = {
        page: 1,
        total_pages: 1,
        total_results: 1,
        results: [
          {
            id: 456,
            name: 'Chernobyl',
            first_air_date: '2019-05-06',
            poster_path: '/hlLXt2tOPT6RRnjiUmoxyG1LTFi.jpg',
            vote_average: 8.6,
            genre_ids: [18],
            overview: 'A dramatization of the 1986 nuclear accident...',
            popularity: 100.0,
          },
        ],
      };

      mockedTmdbApi.searchTv.mockResolvedValueOnce(mockResponse);

      const res = await GET(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(mockedTmdbApi.searchTv).toHaveBeenCalledWith(
        expect.objectContaining({ query: 'Chernobyl', page: 1 })
      );
      expect(mockedTmdbApi.searchMovies).not.toHaveBeenCalled();
      expect(data).toEqual({
        page: 1,
        totalPages: 1,
        totalResults: 1,
        results: [
          {
            id: 456,
            type: 'tv',
            title: 'Chernobyl',
            year: 2019,
            posterUrl: 'https://image.tmdb.org/t/p/w342/hlLXt2tOPT6RRnjiUmoxyG1LTFi.jpg',
            rating: 8.6,
            genres: [18],
            overview: 'A dramatization of the 1986 nuclear accident...',
            popularity: 100.0,
          },
        ],
      });
    });

    it('should call both services, merge, and sort results for type=all', async () => {
      const req = createRequest({ query: 'Star', type: 'all' });
      const movie: TmdbSearchResult = {
        id: 1,
        title: 'Star Wars',
        popularity: 200,
        release_date: '1977-05-25',
        poster_path: '',
        vote_average: 8,
        genre_ids: [],
        overview: '',
      };
      const tv: TmdbSearchResult = {
        id: 2,
        name: 'Star Trek',
        popularity: 300,
        first_air_date: '1966-09-08',
        poster_path: '',
        vote_average: 8,
        genre_ids: [],
        overview: '',
      };

      mockedTmdbApi.searchMovies.mockResolvedValueOnce({
        page: 1,
        results: [movie],
        total_pages: 1,
        total_results: 1,
      });
      mockedTmdbApi.searchTv.mockResolvedValueOnce({
        page: 1,
        results: [tv],
        total_pages: 1,
        total_results: 1,
      });

      const res = await GET(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.results.length).toBe(2);
      expect(data.totalResults).toBe(2);
      expect(data.results[0].title).toBe('Star Wars'); // Equal rank: movie first
      expect(data.results[1].title).toBe('Star Trek');
    });

    it('should return minimal fields for autocomplete mode', async () => {
      const req = createRequest({ query: 'Dune', type: 'movie', mode: 'autocomplete' });
      const mockResponse: TmdbSearchResponse = {
        page: 1,
        total_pages: 1,
        total_results: 1,
        results: [
          {
            id: 123,
            title: 'Dune',
            release_date: '2021-09-15',
            poster_path: '/d5NXSklXo0qyIY2VhrJUdJ9qpGu.jpg',
            popularity: 150.0,
            vote_average: 7.9,
            genre_ids: [878, 12],
            overview: 'A mythic and emotionally charged hero’s journey...',
          },
        ],
      };

      mockedTmdbApi.searchMovies.mockResolvedValueOnce(mockResponse);

      const res = await GET(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.results[0]).toEqual({
        id: 123,
        type: 'movie',
        title: 'Dune',
        year: 2021,
        posterUrl: 'https://image.tmdb.org/t/p/w342/d5NXSklXo0qyIY2VhrJUdJ9qpGu.jpg',
        popularity: 150.0,
      });
      expect(data.results[0]).not.toHaveProperty('rating');
      expect(data.results[0]).not.toHaveProperty('genres');
      expect(data.results[0]).not.toHaveProperty('overview');
    });

    it('should return 502 on TMDB error', async () => {
      const req = createRequest({ query: 'error', type: 'movie' });
      mockedTmdbApi.searchMovies.mockRejectedValueOnce(new TmdbError(500, 'Server Error'));

      const res = await GET(req);
      const data = await res.json();

      expect(res.status).toBe(502);
      expect(data).toEqual({ error: 'Error fetching data from TMDB.' });
    });

    it('should return 503 on TMDB service unavailability', async () => {
      const req = createRequest({ query: 'retry', type: 'movie' });
      mockedTmdbApi.searchMovies.mockRejectedValueOnce(new TmdbError(503, 'Service Unavailable'));

      const res = await GET(req);
      const data = await res.json();

      expect(res.status).toBe(503);
      expect(data).toEqual({ error: 'Error fetching data from TMDB.' });
    });
  });

  describe('Person filmography mode (personId)', () => {
    const sampleCredits: TmdbCombinedCreditCast[] = [
      {
        id: 2501,
        media_type: 'movie',
        title: 'The Bourne Identity',
        original_title: 'The Bourne Identity',
        release_date: '2002-06-14',
        poster_path: '/bourne.jpg',
        vote_average: 7.5,
        genre_ids: [28, 18, 53],
        popularity: 60,
        original_language: 'en',
        character: 'Jason Bourne',
      },
      {
        // Duplicate credit for same movie (second role) — should deduplicate
        id: 2501,
        media_type: 'movie',
        title: 'The Bourne Identity',
        original_title: 'The Bourne Identity',
        release_date: '2002-06-14',
        poster_path: '/bourne.jpg',
        vote_average: 7.5,
        genre_ids: [28, 18, 53],
        popularity: 60,
        original_language: 'en',
        character: 'David Webb',
      },
      {
        id: 489,
        media_type: 'movie',
        title: 'Good Will Hunting',
        original_title: 'Good Will Hunting',
        release_date: '1997-12-05',
        poster_path: '/gwh.jpg',
        vote_average: 8.2,
        genre_ids: [18],
        popularity: 80,
        original_language: 'en',
        character: 'Will Hunting',
      },
      {
        // Non-English original title matching query substring
        id: 777,
        media_type: 'movie',
        title: 'Stillwater',
        original_title: 'Le Mystere Stillwater',
        release_date: '2021-07-30',
        poster_path: '/stillwater.jpg',
        vote_average: 6.6,
        genre_ids: [18, 80],
        popularity: 35,
        original_language: 'fr',
        character: 'Bill Baker',
      },
      {
        id: 2501,
        // Same numeric ID as movie above, different media_type — must NOT collide
        media_type: 'tv',
        name: 'Scripted Mini-Series',
        original_name: 'Scripted Mini-Series',
        first_air_date: '2019-03-01',
        poster_path: '/series.jpg',
        vote_average: 8.0,
        genre_ids: [18],
        popularity: 45,
        original_language: 'en',
        character: 'Selfish Detective',
      },
      {
        // Talk show genre (10767) — must be excluded
        id: 9001,
        media_type: 'tv',
        name: 'Late Night Talk',
        first_air_date: '2015-01-01',
        poster_path: null,
        vote_average: 6.0,
        genre_ids: [10767, 35],
        popularity: 99,
        original_language: 'en',
        character: 'Guest',
      },
      {
        // News genre (10763) — must be excluded
        id: 9002,
        media_type: 'tv',
        name: 'Evening News',
        first_air_date: '2018-01-01',
        poster_path: null,
        vote_average: 5.5,
        genre_ids: [10763],
        popularity: 95,
        original_language: 'en',
        character: 'Interviewee',
      },
      {
        // "Self" appearance — must be excluded
        id: 9003,
        media_type: 'movie',
        title: 'Behind the Scenes Doc',
        release_date: '2020-05-01',
        poster_path: null,
        vote_average: 7.0,
        genre_ids: [99],
        popularity: 90,
        original_language: 'en',
        character: 'Self (archive footage)',
      },
      {
        // "Himself" appearance — must be excluded
        id: 9004,
        media_type: 'tv',
        name: 'Special Tribute',
        first_air_date: '2021-01-01',
        poster_path: null,
        vote_average: 7.1,
        genre_ids: [99],
        popularity: 85,
        original_language: 'en',
        character: 'Himself - Guest',
      },
    ];

    beforeEach(() => {
      jest.clearAllMocks();
      mockedTmdbApi.getPersonCombinedCredits.mockResolvedValue({
        id: 1892,
        cast: sampleCredits,
      });
    });

    it('fetches combined credits, deduplicates by media_type:id, excludes Talk/News/Self, and defaults to popularity sort', async () => {
      const res = await GET(createRequest({ personId: '1892', watchRegion: 'DE' }));
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(mockedTmdbApi.getPersonCombinedCredits).toHaveBeenCalledWith(1892);
      expect(mockedTmdbApi.discoverMovies).not.toHaveBeenCalled();
      expect(mockedTmdbApi.searchMovies).not.toHaveBeenCalled();
      expect(data.totalResults).toBe(4);
      expect(
        data.results.map(
          (r: { type: string; id: number; title: string }) => `${r.type}:${r.id}:${r.title}`
        )
      ).toEqual([
        'movie:489:Good Will Hunting',
        'movie:2501:The Bourne Identity',
        'tv:2501:Scripted Mini-Series',
        'movie:777:Stillwater',
      ]);
    });

    it('filters by query substring on title or originalTitle, type, genreIds, year range, minRating, language, and sort', async () => {
      const byOriginalTitle = await (
        await GET(createRequest({ personId: '1892', query: 'mystere' }))
      ).json();
      expect(byOriginalTitle.results.map((r: { id: number }) => r.id)).toEqual([777]);

      const filtered = await (
        await GET(
          createRequest({
            personId: '1892',
            type: 'movie',
            genreIds: '18',
            yearFrom: '1997',
            yearTo: '2005',
            minRating: '7.5',
            language: 'en',
            sort: 'oldest',
          })
        )
      ).json();
      expect(filtered.results.map((r: { id: number }) => r.id)).toEqual([489, 2501]);

      const tvOnly = await (await GET(createRequest({ personId: '1892', type: 'tv' }))).json();
      expect(tvOnly.results.map((r: { type: string; id: number }) => `${r.type}:${r.id}`)).toEqual([
        'tv:2501',
      ]);
    });

    it('filters by providerIds and watchRegion with bounded concurrency and caches the snapshot across pages', async () => {
      const credits: TmdbCombinedCreditCast[] = Array.from({ length: 25 }, (_, i) => ({
        id: 1000 + i,
        media_type: 'movie',
        title: `Film ${String(i + 1).padStart(2, '0')}`,
        release_date: '2020-01-01',
        poster_path: null,
        vote_average: 7.5,
        genre_ids: [18],
        popularity: 100 - i,
        original_language: 'en',
        character: `Role ${i}`,
      }));
      mockedTmdbApi.getPersonCombinedCredits.mockResolvedValue({ id: 99, cast: credits });

      let inFlight = 0;
      let maxInFlight = 0;
      mockedTmdbApi.getWatchProviders.mockImplementation(async (_type, id) => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((r) => setTimeout(r, 1));
        inFlight -= 1;
        // 22 out of 25 titles available on provider 8 in DE
        const hasProvider = id < 1022;
        const response: TmdbWatchProvidersResponse = {
          id,
          results: hasProvider
            ? {
                DE: {
                  flatrate: [
                    {
                      provider_id: 8,
                      provider_name: 'Netflix',
                      logo_path: '/n.jpg',
                      display_priority: 1,
                    },
                  ],
                },
              }
            : {},
        };
        return response;
      });

      const page1 = await (
        await GET(createRequest({ personId: '99', providerIds: '8', watchRegion: 'DE', page: '1' }))
      ).json();
      expect(page1.page).toBe(1);
      expect(page1.totalPages).toBe(2);
      expect(page1.totalResults).toBe(22);
      expect(page1.results).toHaveLength(20);
      expect(maxInFlight).toBeLessThanOrEqual(FILTERED_SEARCH_CONCURRENCY);

      const providerCallsAfterPage1 = mockedTmdbApi.getWatchProviders.mock.calls.length;

      const page2 = await (
        await GET(createRequest({ personId: '99', providerIds: '8', watchRegion: 'DE', page: '2' }))
      ).json();
      expect(page2.page).toBe(2);
      expect(page2.totalPages).toBe(2);
      expect(page2.totalResults).toBe(22);
      expect(page2.results).toHaveLength(2);
      // Snapshot cache serves page 2 without re-querying TMDB
      expect(mockedTmdbApi.getWatchProviders.mock.calls.length).toBe(providerCallsAfterPage1);
      expect(mockedTmdbApi.getPersonCombinedCredits).toHaveBeenCalledTimes(1);
    });

    it('returns 404 when TMDB reports the person does not exist', async () => {
      mockedTmdbApi.getPersonCombinedCredits.mockRejectedValueOnce(new TmdbError(404, 'Not Found'));

      const res = await GET(createRequest({ personId: '99999999' }));
      expect(res.status).toBe(404);
    });
  });
});
