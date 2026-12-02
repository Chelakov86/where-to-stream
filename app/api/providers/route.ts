/**
 * API Route: GET /api/providers
 *
 * Fetches the combined list of watch providers for both movies and TV shows.
 * Deduplicates by provider ID and sorts by the requested region's display priority.
 */

import { getMovieWatchProvidersList, getTvWatchProvidersList } from '@/app/tmdbApi';
import { TmdbWatchProviderInfo } from '@/app/tmdbTypes';
import { WatchProvider } from '@/app/types';
import { buildTmdbImageUrl } from '@/app/utils/tmdb';
import { withRouteGuard } from '@/app/api/routeGuard';
import { getClientIdentifier } from '@/app/utils/rateLimiter';
import { RATE_LIMIT_CONFIG } from '@/app/config';

const toWatchProvider = (provider: TmdbWatchProviderInfo, watchRegion?: string): WatchProvider => {
  const regionalPriority = watchRegion ? provider.display_priorities?.[watchRegion] : undefined;
  return {
    id: provider.provider_id,
    name: provider.provider_name,
    logoUrl: buildTmdbImageUrl(provider.logo_path, 'w92'),
    priority: typeof regionalPriority === 'number' ? regionalPriority : provider.display_priority,
  };
};

/**
 * GET /api/providers
 *
 * Returns a combined, deduplicated list of watch providers.
 *
 * @returns JSON response with providers array
 */
export async function GET(request: Request) {
  return withRouteGuard(
    {
      identifier: getClientIdentifier(request),
      rateLimit: RATE_LIMIT_CONFIG.providers,
      context: 'providers route',
    },
    async () => {
      const { searchParams } = new URL(request.url);
      const watchRegion = searchParams.get('watchRegion') || undefined;

      // Fetch both movie and TV providers in parallel
      const [movieProviders, tvProviders] = await Promise.all([
        getMovieWatchProvidersList(watchRegion),
        getTvWatchProvidersList(watchRegion),
      ]);

      // Keep the best effective priority for each provider ID.
      const providerMap = new Map<number, WatchProvider>();
      for (const provider of [...movieProviders.results, ...tvProviders.results]) {
        const candidate = toWatchProvider(provider, watchRegion);
        const current = providerMap.get(candidate.id);
        if (!current || candidate.priority < current.priority) {
          providerMap.set(candidate.id, candidate);
        }
      }

      const providers = Array.from(providerMap.values()).sort(
        (a, b) => a.priority - b.priority || a.name.localeCompare(b.name, 'en') || a.id - b.id
      );

      return new Response(JSON.stringify({ providers }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  );
}
