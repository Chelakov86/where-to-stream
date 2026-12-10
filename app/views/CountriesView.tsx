'use client';

import React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import CountryComparison from '@/app/components/CountryComparison';
import RequestError from '@/app/components/RequestError';
import PageContainer from '@/app/components/PageContainer';
import { Skeleton } from '@/app/components/Skeleton';
import { useApiResource } from '@/app/hooks/useApiResource';
import { useActiveCountry, useMyServices, usePinnedCountries } from '@/app/hooks/usePreferences';
import { MediaType, TitleDetails } from '@/app/types';
import { pluralize } from '@/app/utils/format';
import { safeSearchReturn, titleHref } from '@/app/utils/searchPageState';

interface CountriesViewProps {
  type: MediaType;
  id: number;
}

/**
 * Country comparison page: every country that carries a title, with the user's
 * country and pinned countries first, filterable by name, streaming/free, and "my services".
 */
const CountriesView: React.FC<CountriesViewProps> = ({ type, id }) => {
  const params = useSearchParams();
  const { country } = useActiveCountry();
  const { services } = useMyServices();
  const { pinned, togglePinned } = usePinnedCountries();
  const {
    data: title,
    error,
    failure,
    reload,
  } = useApiResource<TitleDetails>(`/api/title/${type}/${id}`);

  const totalCountries = title ? Object.keys(title.availability).length : 0;

  return (
    <div>
      <PageContainer className="max-w-4xl pb-20 pt-6">
        <Link
          href={titleHref(type, id, country, params?.get('returnTo') ?? undefined)}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> Back to title
        </Link>

        {error ? (
          <div className="mt-6">
            <RequestError
              failure={failure}
              message={error}
              reload={reload}
              fallbackTitle="Couldn't load availability."
              searchHref={safeSearchReturn(params?.get('returnTo'))}
            />
          </div>
        ) : !title ? (
          <div className="mt-6 space-y-3" role="status" aria-label="Loading availability">
            {Array.from({ length: 8 }).map((_, index) => (
              <Skeleton key={index} className="h-20 w-full rounded-lg" />
            ))}
          </div>
        ) : (
          <>
            <h1 className="mt-4 font-display text-2xl font-semibold">
              {title.title}: availability by country
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Listed in {pluralize(totalCountries, 'country', 'countries')}. Pin the ones you care
              about to keep them on top.
            </p>

            <CountryComparison
              className="mt-5"
              titleName={title.title}
              availability={title.availability}
              country={country}
              services={services}
              pinned={pinned}
              onTogglePinned={togglePinned}
              headingLevel="h2"
              filterInputId="country-filter"
              guidanceId="countries-services-guidance"
            />
          </>
        )}
      </PageContainer>
    </div>
  );
};

export default CountriesView;
