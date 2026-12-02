import { GET } from '@/app/api/providers/route';
import * as tmdbApi from '@/app/tmdbApi';
import { TmdbError } from '@/app/tmdbClient';

// Mock the tmdbApi module
jest.mock('@/app/tmdbApi');

describe('GET /api/providers', () => {
  const mockMovieProviders = {
    results: [
      { provider_id: 8, provider_name: 'Netflix', logo_path: '/netflix.jpg', display_priority: 1 },
      {
        provider_id: 9,
        provider_name: 'Amazon Prime Video',
        logo_path: '/prime.jpg',
        display_priority: 2,
      },
      {
        provider_id: 337,
        provider_name: 'Disney Plus',
        logo_path: '/disney.jpg',
        display_priority: 3,
      },
    ],
  };

  const mockTvProviders = {
    results: [
      { provider_id: 8, provider_name: 'Netflix', logo_path: '/netflix.jpg', display_priority: 1 },
      {
        provider_id: 350,
        provider_name: 'Apple TV Plus',
        logo_path: '/apple.jpg',
        display_priority: 4,
      },
    ],
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns combined and deduplicated list of providers', async () => {
    (tmdbApi.getMovieWatchProvidersList as jest.Mock).mockResolvedValue(mockMovieProviders);
    (tmdbApi.getTvWatchProvidersList as jest.Mock).mockResolvedValue(mockTvProviders);

    const response = await GET(new Request('http://localhost/api/providers'));
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.providers).toHaveLength(4); // 8, 9, 337, 350 (8 is deduplicated)
    expect(data.providers).toEqual([
      {
        id: 8,
        name: 'Netflix',
        logoUrl: expect.stringContaining('/netflix.jpg'),
        priority: 1,
      },
      {
        id: 9,
        name: 'Amazon Prime Video',
        logoUrl: expect.stringContaining('/prime.jpg'),
        priority: 2,
      },
      {
        id: 337,
        name: 'Disney Plus',
        logoUrl: expect.stringContaining('/disney.jpg'),
        priority: 3,
      },
      {
        id: 350,
        name: 'Apple TV Plus',
        logoUrl: expect.stringContaining('/apple.jpg'),
        priority: 4,
      },
    ]);
  });

  it('returns providers sorted by priority', async () => {
    const unsortedMovieProviders = {
      results: [
        {
          provider_id: 337,
          provider_name: 'Disney Plus',
          logo_path: '/disney.jpg',
          display_priority: 10,
        },
        {
          provider_id: 8,
          provider_name: 'Netflix',
          logo_path: '/netflix.jpg',
          display_priority: 1,
        },
        {
          provider_id: 9,
          provider_name: 'Amazon Prime Video',
          logo_path: '/prime.jpg',
          display_priority: 5,
        },
      ],
    };

    (tmdbApi.getMovieWatchProvidersList as jest.Mock).mockResolvedValue(unsortedMovieProviders);
    (tmdbApi.getTvWatchProvidersList as jest.Mock).mockResolvedValue({ results: [] });

    const response = await GET(new Request('http://localhost/api/providers'));
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.providers[0].id).toBe(8); // Netflix with priority 1
    expect(data.providers[1].id).toBe(9); // Prime with priority 5
    expect(data.providers[2].id).toBe(337); // Disney with priority 10
  });

  it.each([
    [
      'US',
      [
        { id: 8, priority: 0 },
        { id: 350, priority: 4 },
        { id: 337, priority: 5 },
      ],
    ],
    [
      'DE',
      [
        { id: 337, priority: 1 },
        { id: 8, priority: 2 },
        { id: 350, priority: 4 },
      ],
    ],
    [
      'constructor',
      [
        { id: 350, priority: 4 },
        { id: 337, priority: 5 },
        { id: 8, priority: 20 },
      ],
    ],
  ])(
    'uses %s priorities, falling back for missing ranks and keeping the lowest per ID',
    async (region, expected) => {
      jest.mocked(tmdbApi.getMovieWatchProvidersList).mockResolvedValue({
        results: [
          {
            ...mockMovieProviders.results[0],
            display_priority: 30,
            display_priorities: { US: 10, DE: 2 },
          },
          {
            ...mockMovieProviders.results[2],
            display_priority: 5,
            display_priorities: { DE: 1 },
          },
        ],
      });
      jest.mocked(tmdbApi.getTvWatchProvidersList).mockResolvedValue({
        results: [
          {
            ...mockTvProviders.results[0],
            display_priority: 20,
            display_priorities: { US: 0, DE: 10 },
          },
          mockTvProviders.results[1],
        ],
      });

      const response = await GET(
        new Request(`http://localhost/api/providers?watchRegion=${region}`)
      );
      const { providers } = await response.json();

      expect(response.status).toBe(200);
      expect(tmdbApi.getMovieWatchProvidersList).toHaveBeenCalledWith(region);
      expect(tmdbApi.getTvWatchProvidersList).toHaveBeenCalledWith(region);
      expect(
        providers.map(({ id, priority }: { id: number; priority: number }) => ({ id, priority }))
      ).toEqual(expected);
    }
  );

  it('breaks priority ties by name and then by ID', async () => {
    const [netflix, prime] = mockMovieProviders.results;
    jest.mocked(tmdbApi.getMovieWatchProvidersList).mockResolvedValue({
      results: [
        { ...netflix, provider_id: 100 },
        netflix,
        { ...prime, display_priorities: { US: 1 } },
      ],
    });
    jest.mocked(tmdbApi.getTvWatchProvidersList).mockResolvedValue({ results: [] });

    const response = await GET(new Request('http://localhost/api/providers?watchRegion=US'));
    const { providers } = await response.json();

    expect(response.status).toBe(200);
    expect(providers.map(({ id }: { id: number }) => id)).toEqual([9, 8, 100]);
  });

  it('handles TMDB API errors gracefully', async () => {
    const tmdbError = new TmdbError(500, 'TMDB service unavailable');
    (tmdbApi.getMovieWatchProvidersList as jest.Mock).mockRejectedValue(tmdbError);
    (tmdbApi.getTvWatchProvidersList as jest.Mock).mockResolvedValue(mockTvProviders);

    const response = await GET(new Request('http://localhost/api/providers'));
    const data = await response.json();

    expect(response.status).toBe(502); // Bad Gateway for TMDB errors
    expect(data.error).toBe('Error fetching data from TMDB.');
  });

  it('handles internal errors gracefully', async () => {
    const internalError = new Error('Unexpected error');
    (tmdbApi.getMovieWatchProvidersList as jest.Mock).mockRejectedValue(internalError);
    (tmdbApi.getTvWatchProvidersList as jest.Mock).mockResolvedValue(mockTvProviders);

    const response = await GET(new Request('http://localhost/api/providers'));
    const data = await response.json();

    expect(response.status).toBe(500);
    expect(data.error).toBe('Internal Server Error');
  });

  it('fetches movie and TV providers in parallel', async () => {
    (tmdbApi.getMovieWatchProvidersList as jest.Mock).mockResolvedValue(mockMovieProviders);
    (tmdbApi.getTvWatchProvidersList as jest.Mock).mockResolvedValue(mockTvProviders);

    await GET(new Request('http://localhost/api/providers'));

    // Both functions should be called
    expect(tmdbApi.getMovieWatchProvidersList).toHaveBeenCalledTimes(1);
    expect(tmdbApi.getTvWatchProvidersList).toHaveBeenCalledTimes(1);
  });
});
