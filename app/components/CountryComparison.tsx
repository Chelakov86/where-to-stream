'use client';

import React, { useEffect, useId, useMemo, useState } from 'react';
import { ArrowUpRight, Check, Pin } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import ServiceFilterGuidance from '@/app/components/ServiceFilterGuidance';
import CountryFlag from '@/app/components/CountryFlag';
import EmptyState from '@/app/components/EmptyState';
import { AvailabilityByCountry, OfferKind } from '@/app/types';
import { hasStreamingOffer, providersOnMyServices, rankCountries } from '@/app/utils/availability';
import { getCountryNameWithArticle } from '@/app/utils/countries';
import { pluralize } from '@/app/utils/format';
import { providerLinkDescription, resolveProviderLink } from '@/app/utils/providerLinks';
import { cn } from '@/app/utils/cn';

const OFFER_ROWS: [string, OfferKind][] = [
  ['Subscription', 'flatrate'],
  ['Free', 'free'],
  ['Rent', 'rent'],
  ['Buy', 'buy'],
];

export interface CountryComparisonProps {
  titleName: string;
  availability: AvailabilityByCountry;
  country: string;
  services: number[];
  pinned: string[];
  onTogglePinned: (code: string) => void;
  headingLevel?: 'h2' | 'h3';
  filterInputRef?: React.RefObject<HTMLInputElement | null>;
  filterInputId?: string;
  guidanceId?: string;
  className?: string;
}

/**
 * Shared country comparison UI: search input, "Stream / Free only" and "On my services"
 * filters, live filtered count, and ranked country cards with pinning, direct provider
 * links, and TMDB watch links.
 */
const CountryComparison: React.FC<CountryComparisonProps> = ({
  titleName,
  availability,
  country,
  services,
  pinned,
  onTogglePinned,
  headingLevel = 'h2',
  filterInputRef,
  filterInputId,
  guidanceId,
  className,
}) => {
  const generatedFilterId = useId();
  const generatedGuidanceId = useId();
  const resolvedFilterId = filterInputId ?? generatedFilterId;
  const resolvedGuidanceId = guidanceId ?? generatedGuidanceId;

  const [filter, setFilter] = useState('');
  const [streamOnly, setStreamOnly] = useState(false);
  const [onlyMine, setOnlyMine] = useState(false);

  useEffect(() => {
    if (services.length === 0) setOnlyMine(false);
  }, [services.length]);

  const codes = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    return rankCountries(availability, pinned, country).filter((code) => {
      const entry = availability[code];
      const matchesText =
        !needle ||
        entry.countryName.toLowerCase().includes(needle) ||
        code.toLowerCase().includes(needle);
      const matchesStream = !streamOnly || hasStreamingOffer(entry);
      const matchesMine =
        services.length === 0 || !onlyMine || providersOnMyServices(entry, services).length > 0;
      return matchesText && matchesStream && matchesMine;
    });
  }, [availability, filter, streamOnly, onlyMine, pinned, country, services]);

  const totalCountries = Object.keys(availability).length;
  const hasActiveFilters =
    filter.trim().length > 0 || streamOnly || (onlyMine && services.length > 0);
  const CountryHeading = headingLevel;

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={resolvedFilterId} className="sr-only">
          Filter countries
        </label>
        <Input
          ref={filterInputRef}
          id={resolvedFilterId}
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="Filter countries…"
          className="min-w-48 flex-1"
        />
        <Button
          type="button"
          variant={streamOnly ? 'default' : 'outline'}
          aria-pressed={streamOnly}
          onClick={() => setStreamOnly((value) => !value)}
        >
          Stream / Free only
        </Button>
        <Button
          type="button"
          variant={onlyMine && services.length > 0 ? 'default' : 'outline'}
          aria-pressed={onlyMine && services.length > 0}
          disabled={services.length === 0}
          aria-describedby={services.length === 0 ? resolvedGuidanceId : undefined}
          onClick={() => setOnlyMine((value) => !value)}
        >
          On my services
        </Button>
      </div>

      <ServiceFilterGuidance
        hasServices={services.length > 0}
        id={resolvedGuidanceId}
        className="mt-3"
      />

      {hasActiveFilters && (
        <p role="status" className="mt-3 text-sm text-muted-foreground">
          Showing {codes.length} of {pluralize(totalCountries, 'country', 'countries')}
        </p>
      )}

      {codes.length === 0 ? (
        <EmptyState className="mt-10" title="No countries match those filters." />
      ) : (
        <ul className="mt-5 space-y-3">
          {codes.map((code) => {
            const entry = availability[code];
            const countryNameWithArticle = getCountryNameWithArticle(code);
            const onMyServices = providersOnMyServices(entry, services).length > 0;
            const isHome = code === country.toUpperCase();
            const isPinned = pinned.includes(code);
            return (
              <li
                key={code}
                className={cn(
                  'rounded-lg border bg-card p-4 shadow-sm',
                  isHome ? 'border-primary/50' : 'border-border'
                )}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <CountryFlag code={code} />
                  <CountryHeading className="font-medium">{entry.countryName}</CountryHeading>
                  {isHome && (
                    <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs text-primary">
                      Your country
                    </span>
                  )}
                  {onMyServices && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-xs text-success">
                      <Check className="size-3" aria-hidden="true" /> On your services
                    </span>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-pressed={isPinned}
                    aria-label={`${isPinned ? 'Unpin' : 'Pin'} ${entry.countryName}`}
                    onClick={() => onTogglePinned(code)}
                    className={cn(
                      'ml-auto gap-1 shadow-none',
                      isPinned
                        ? 'border-primary/50 text-primary'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <Pin className="size-3" aria-hidden="true" />
                    {isPinned ? 'Pinned' : 'Pin'}
                  </Button>
                </div>

                <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                  {OFFER_ROWS.map(([label, kind]) =>
                    entry[kind].length > 0 ? (
                      <div key={kind} className="flex items-start gap-2">
                        <dt className="w-24 shrink-0 pt-1 text-xs uppercase tracking-wide text-muted-foreground">
                          {label}
                        </dt>
                        <dd className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-foreground/90">
                          {entry[kind].map((provider) => {
                            const target = resolveProviderLink(
                              provider,
                              titleName,
                              code,
                              entry.watchLink
                            );
                            const chipClass = cn(
                              'inline-flex min-h-7 max-w-full items-center gap-1 rounded-md border border-border bg-secondary/40 px-2 py-1 text-xs text-foreground/90',
                              target &&
                                'transition-colors hover:border-primary/60 hover:bg-accent focus-visible:border-primary/60 focus-visible:bg-accent'
                            );
                            return target ? (
                              <a
                                key={provider.id}
                                href={target.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={chipClass}
                              >
                                <span className="min-w-0 break-words">{provider.name}</span>
                                <ArrowUpRight
                                  className="size-3 shrink-0 text-muted-foreground"
                                  aria-hidden="true"
                                />
                                <span className="sr-only">
                                  {providerLinkDescription(provider.name, target.kind)}
                                </span>
                              </a>
                            ) : (
                              <span key={provider.id} className={chipClass}>
                                <span className="min-w-0 break-words">{provider.name}</span>
                              </span>
                            );
                          })}
                        </dd>
                      </div>
                    ) : null
                  )}
                </dl>

                {entry.watchLink ? (
                  <Button
                    asChild
                    variant="outline"
                    className="mt-4 h-auto min-h-11 max-w-full flex-wrap whitespace-normal"
                  >
                    <a href={entry.watchLink} target="_blank" rel="noopener noreferrer">
                      <span>
                        View watch options on TMDB
                        <span className="sr-only"> for {countryNameWithArticle}</span>
                      </span>
                      <ArrowUpRight className="size-4" aria-hidden="true" />
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  </Button>
                ) : (
                  <p className="mt-4 text-sm text-muted-foreground">
                    Watch options link unavailable for {countryNameWithArticle}.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default CountryComparison;
