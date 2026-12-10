'use client';

import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Compass, SearchX, Sparkles, User, X } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import RequestError from '@/app/components/RequestError';
import EmptyState from '@/app/components/EmptyState';
import FiltersBar from '@/app/components/FiltersBar';
import PageContainer from '@/app/components/PageContainer';
import SearchBox from '@/app/components/SearchBox';
import { TitleGridSkeleton } from '@/app/components/Skeleton';
import TitleCard from '@/app/components/TitleCard';
import { useApiResource } from '@/app/hooks/useApiResource';
import { useGenres } from '@/app/hooks/useGenres';
import { useActiveCountry, useMyServices } from '@/app/hooks/usePreferences';
import { SearchResponse, serializeSearchRequest } from '@/app/searchContract';
import { saveSearchPosition, restoreSearchPosition } from '@/app/utils/searchPosition';
import { getCountryNameWithArticle } from '@/app/utils/countries';
import { filterCompatibleGenreIds, genresForType } from '@/app/utils/genres';
import {
  SearchPageState,
  activeFilterCount,
  parseSearchPageState,
  serializeSearchPageState,
  toSearchRequestParams,
} from '@/app/utils/searchPageState';

/**
 * Search page: hero search box, then popular titles (no query) or search results
 * as a poster grid with filters. All state lives in the URL.
 */
const SearchView: React.FC = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const state = useMemo(() => parseSearchPageState(searchParams), [searchParams]);
  const { country, ready: countryReady } = useActiveCountry();
  const { services, ready: servicesReady } = useMyServices();
  const {
    genresByType,
    isLoading: genresLoading,
    error: genresError,
    reload: reloadGenres,
  } = useGenres();

  const genresReady = genresByType !== null && !genresLoading && !genresError;
  const compatibleGenreIds = useMemo(
    () =>
      genresReady
        ? filterCompatibleGenreIds(state.genreIds, genresForType(genresByType, state.type))
        : state.genreIds,
    [genresReady, genresByType, state.genreIds, state.type]
  );
  const effectiveState = useMemo(
    () =>
      compatibleGenreIds === state.genreIds
        ? state
        : { ...state, genreIds: compatibleGenreIds, page: 1 },
    [state, compatibleGenreIds]
  );

  const navigate = useCallback(
    (next: SearchPageState, history: 'replace' | 'push' = 'replace') => {
      const query = serializeSearchPageState(next, searchParams?.get('country'));
      const href = query ? `/?${query}` : '/';
      if (history === 'push') {
        router.push(href);
      } else {
        router.replace(href, { scroll: false });
      }
    },
    [router, searchParams]
  );

  const update = useCallback(
    (patch: Partial<SearchPageState>) => {
      const next: SearchPageState = { ...effectiveState, ...patch, page: 1 };
      if (genresReady && patch.type !== undefined && patch.genreIds === undefined) {
        next.genreIds = filterCompatibleGenreIds(
          next.genreIds,
          genresForType(genresByType, next.type)
        );
      }
      navigate(next);
    },
    [effectiveState, genresReady, genresByType, navigate]
  );

  const reconciledHrefRef = useRef<string | null>(null);
  useEffect(() => {
    if (!genresReady || compatibleGenreIds === state.genreIds) {
      reconciledHrefRef.current = null;
      return;
    }
    const query = serializeSearchPageState(effectiveState, searchParams?.get('country'));
    const href = query ? `/?${query}` : '/';
    if (reconciledHrefRef.current === href) return;
    reconciledHrefRef.current = href;
    navigate(effectiveState);
  }, [genresReady, compatibleGenreIds, state.genreIds, effectiveState, searchParams, navigate]);

  const previousServiceCount = useRef(services.length);
  useEffect(() => {
    if (previousServiceCount.current > 0 && services.length === 0 && effectiveState.mine) {
      navigate({ ...effectiveState, mine: false });
    }
    previousServiceCount.current = services.length;
  }, [services.length, effectiveState, navigate]);

  const setQuery = useCallback(
    (query: string) => {
      const next = serializeSearchPageState(
        { ...effectiveState, query, page: 1 },
        searchParams?.get('country')
      );
      // Next.js syncs native history updates with useSearchParams. Updating
      // synchronously avoids racing a pending search navigation against a title selection.
      window.history.replaceState(null, '', next ? `/?${next}` : '/');
    },
    [effectiveState, searchParams]
  );

  const apiUrl =
    countryReady && servicesReady
      ? `/api/search?${serializeSearchRequest(
          toSearchRequestParams(effectiveState, country, services),
          {
            page: effectiveState.page,
          }
        )}`
      : null;
  const { data, error, failure, isLoading, reload } = useApiResource<SearchResponse>(apiUrl);

  const returnTo = `/?${serializeSearchPageState(effectiveState, country)}`;
  const rememberPosition = () => saveSearchPosition(returnTo);
  useEffect(() => {
    if (!data) return;
    const frame = requestAnimationFrame(() => restoreSearchPosition(returnTo));
    return () => cancelAnimationFrame(frame);
  }, [data, returnTo]);

  const currentPage = data?.page ?? effectiveState.page;
  const browsing = effectiveState.query === '';
  const hasPerson = effectiveState.personId !== undefined;
  const personLabel = effectiveState.personName || 'selected actor';
  const countryName = getCountryNameWithArticle(country);
  const onlyMine = effectiveState.mine && services.length > 0;
  const upstreamEmptyPage = data?.paginationScope === 'upstream' && data.totalPages > 1;
  const onlyMineEmpty = onlyMine && !data?.resultsTruncated && !upstreamEmptyPage;
  const hasOtherFilters =
    effectiveState.type !== 'all' || activeFilterCount(effectiveState) > 0 || hasPerson;
  const heading = hasPerson
    ? browsing
      ? onlyMine
        ? `Featuring ${personLabel} on your services in ${countryName}`
        : `Featuring ${personLabel}`
      : `Results for “${effectiveState.query}” featuring ${personLabel}`
    : browsing
      ? onlyMine
        ? `Popular on your services in ${countryName}`
        : `Popular in ${countryName}`
      : `Results for “${effectiveState.query}”`;

  const clearPerson = () => update({ personId: undefined, personName: undefined });

  const resetFiltersButton = (
    <Button
      type="button"
      variant="outline"
      onClick={() =>
        update({
          type: 'all',
          genreIds: [],
          yearFrom: undefined,
          yearTo: undefined,
          minRating: 0,
          language: '',
          mine: false,
          personId: undefined,
          personName: undefined,
        })
      }
    >
      <Compass aria-hidden="true" /> Reset filters
    </Button>
  );

  const emptyTitle = data?.resultsTruncated
    ? 'No matches in the inspected results'
    : upstreamEmptyPage
      ? 'No matches on this page'
      : browsing
        ? 'Nothing matched those filters'
        : 'No titles found';

  const emptyDescription = data?.resultsTruncated
    ? 'This search is incomplete. Use a more specific title query to inspect more relevant matches.'
    : upstreamEmptyPage
      ? 'Try another page, or loosen the year, rating and genre filters.'
      : onlyMine
        ? browsing
          ? hasOtherFilters
            ? `Only my services is active for ${countryName}. Show all services, or loosen your other filters.`
            : `Only my services is active for ${countryName}. Show all services to browse titles across every platform.`
          : hasOtherFilters
            ? `Only my services is active for ${countryName}. Show all services, try a different spelling, or loosen your other filters.`
            : `Only my services is active for ${countryName}. Show all services to see matches outside your subscriptions, or try a different spelling.`
        : hasPerson
          ? `No titles featuring ${personLabel} matched your current filters. Try loosening the filters or removing the actor filter.`
          : 'Try a different spelling, or loosen the year, rating and genre filters.';

  const emptyAction = onlyMineEmpty ? (
    <>
      <Button type="button" onClick={() => update({ mine: false })}>
        Show all services
      </Button>
      {hasOtherFilters && resetFiltersButton}
    </>
  ) : (
    resetFiltersButton
  );

  return (
    <div className="pb-20">
      <section className="border-b border-border bg-card/30 py-10 sm:py-14">
        <PageContainer className="max-w-3xl text-center">
          <h1 className="font-display text-3xl font-semibold sm:text-4xl">
            Where can I stream it in {countryName}?
          </h1>
          <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
            Search any film or series and see the exact services that carry it — subscription, free,
            rent or buy — country by country.
          </p>
          <div className="mt-7">
            <SearchBox
              value={effectiveState.query}
              onChange={setQuery}
              country={country}
              returnTo={returnTo}
              onOpen={rememberPosition}
              personId={effectiveState.personId}
              personName={effectiveState.personName}
            />
          </div>
        </PageContainer>
      </section>

      <PageContainer>
        <section className="mt-8" aria-labelledby="results-heading">
          <h2
            id="results-heading"
            className="mb-4 flex items-center gap-2 font-display text-lg font-semibold"
          >
            {hasPerson ? (
              <User className="size-4 shrink-0 text-primary" aria-hidden="true" />
            ) : browsing ? (
              <Sparkles className="size-4 shrink-0 text-primary" aria-hidden="true" />
            ) : null}
            {heading}
          </h2>

          <FiltersBar
            state={effectiveState}
            genres={genresByType}
            genresLoading={genresLoading}
            genresError={genresError}
            onReloadGenres={reloadGenres}
            hasServices={services.length > 0}
            onChange={update}
          />

          {hasPerson && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={clearPerson}
                className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border border-primary/40 bg-primary/15 px-3 py-1.5 text-sm font-medium text-primary transition-colors hover:border-primary/70 hover:bg-primary/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <span className="truncate">Featuring {personLabel}</span>
                <X className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="sr-only">Remove filter</span>
              </button>
            </div>
          )}

          <div className="mt-6" aria-live="polite" aria-busy={isLoading}>
            {error ? (
              <RequestError
                failure={failure}
                message={error}
                reload={reload}
                fallbackTitle="We couldn't reach the catalogue."
              />
            ) : !data ? (
              <TitleGridSkeleton />
            ) : data.results.length === 0 ? (
              <EmptyState
                icon={SearchX}
                title={emptyTitle}
                description={emptyDescription}
                action={emptyAction}
              />
            ) : (
              <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                {data.results.map((title, index) => (
                  <li key={`${title.type}-${title.id}`}>
                    <TitleCard
                      title={title}
                      country={country}
                      returnTo={returnTo}
                      eager={index < 5}
                      onOpen={rememberPosition}
                    />
                  </li>
                ))}
              </ul>
            )}
            {!error && data?.resultsTruncated && (
              <p role="status" className="mt-6 text-center text-sm text-muted-foreground">
                This search is incomplete. Results and page counts cover only the titles inspected.
                Use a more specific title query to narrow the search.
              </p>
            )}
            {!error && data?.paginationScope === 'upstream' && data.totalPages > 1 && (
              <p className="mt-6 text-center text-sm text-muted-foreground">
                Filters apply to each TMDB results page. Page counts include titles excluded by your
                filters; other pages may contain more matches.
              </p>
            )}
            {!error && data && data.totalPages > 1 && (
              <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-3">
                <Button
                  variant="outline"
                  disabled={currentPage <= 1}
                  onClick={() => navigate({ ...effectiveState, page: currentPage - 1 }, 'push')}
                >
                  Previous
                </Button>
                <span className="text-sm text-muted-foreground">
                  Page {currentPage} of {data.totalPages}
                </span>
                <Button
                  variant="outline"
                  disabled={currentPage >= data.totalPages}
                  onClick={() => navigate({ ...effectiveState, page: currentPage + 1 }, 'push')}
                >
                  Next
                </Button>
              </nav>
            )}
          </div>
        </section>
      </PageContainer>
    </div>
  );
};

export default SearchView;
