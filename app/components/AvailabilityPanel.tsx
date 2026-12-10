'use client';

import React, { useRef, useState } from 'react';
import Image from 'next/image';
import { ArrowUpRight, Check, Globe2 } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import CountryComparisonDialog from '@/app/components/CountryComparisonDialog';
import CountryFlag from '@/app/components/CountryFlag';
import { OfferKind, ProviderRef, TitleDetails } from '@/app/types';
import {
  ComparisonSummaryKind,
  VerdictStatus,
  summarizeOtherCountries,
  verdictFor,
} from '@/app/utils/availability';
import { getCountryNameWithArticle } from '@/app/utils/countries';
import { pluralize } from '@/app/utils/format';
import { providerLinkDescription, resolveProviderLink } from '@/app/utils/providerLinks';
import { cn } from '@/app/utils/cn';

interface AvailabilityPanelProps {
  title: TitleDetails;
  country: string;
  returnTo?: string;
  services: number[];
}

const GROUPS: { key: OfferKind; label: string; note: string }[] = [
  { key: 'flatrate', label: 'Stream with a subscription', note: 'Included in the plan' },
  { key: 'free', label: 'Free & ad-supported', note: 'No subscription needed' },
  { key: 'rent', label: 'Rent', note: 'One-off payment' },
  { key: 'buy', label: 'Buy', note: 'Own it' },
];

export const VERDICT_CLASS: Record<VerdictStatus, string> = {
  mine: 'bg-success/15 text-success border-success/30',
  free: 'bg-success/15 text-success border-success/30',
  stream: 'bg-primary/15 text-primary border-primary/30',
  paid: 'bg-muted text-muted-foreground border-border',
  unavailable: 'bg-destructive/15 text-destructive border-destructive/30',
  nodata: 'bg-muted text-muted-foreground border-border',
};

const COMPARE_BUTTON_CLASS: Record<ComparisonSummaryKind, string> = {
  mine: 'border-success/40 bg-success/10 text-success hover:border-success/60 hover:bg-success/15 hover:text-success',
  stream:
    'border-primary/40 bg-primary/10 text-primary hover:border-primary/60 hover:bg-primary/15 hover:text-primary',
  all: '',
};

const ProviderList: React.FC<{
  providers: ProviderRef[];
  services: number[];
  titleName: string;
  country: string;
  watchLink?: string;
}> = ({ providers, services, titleName, country, watchLink }) => (
  <ul className="flex flex-wrap gap-2">
    {providers.map((provider) => {
      const mine = services.includes(provider.id);
      const target = resolveProviderLink(provider, titleName, country, watchLink);
      const className = cn(
        'flex min-h-11 items-center gap-2 rounded-lg border px-2.5 py-1.5',
        mine ? 'border-success/40 bg-success/10' : 'border-border bg-card',
        target && 'transition-colors',
        target &&
          (mine
            ? 'hover:border-success/60 hover:bg-success/15 focus-visible:border-success/60 focus-visible:bg-success/15'
            : 'hover:border-primary/60 hover:bg-accent focus-visible:border-primary/60 focus-visible:bg-accent')
      );
      const content = (
        <>
          {provider.logoUrl ? (
            <Image
              src={provider.logoUrl}
              alt=""
              width={32}
              height={32}
              className="size-8 shrink-0 rounded-lg"
            />
          ) : (
            <span className="size-8 shrink-0 rounded-lg bg-muted" />
          )}
          <span className="min-w-0 break-words text-sm">{provider.name}</span>
          {mine && (
            <>
              <Check className="size-3.5 shrink-0 text-success" aria-hidden="true" />
              <span className="sr-only">(one of your services)</span>
            </>
          )}
        </>
      );
      return (
        <li key={provider.id} className="max-w-full">
          {target ? (
            <a href={target.url} target="_blank" rel="noopener noreferrer" className={className}>
              {content}
              <ArrowUpRight
                className="size-3.5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <span className="sr-only">{providerLinkDescription(provider.name, target.kind)}</span>
            </a>
          ) : (
            <span className={className}>{content}</span>
          )}
        </li>
      );
    })}
  </ul>
);

/**
 * "Where to watch" section of a title page: a verdict for the user's country and
 * services, the offers grouped by kind, and an in-page dialog to compare every country.
 */
const AvailabilityPanel: React.FC<AvailabilityPanelProps> = ({
  title,
  country,
  services,
  returnTo,
}) => {
  const [compareOpen, setCompareOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const verdict = verdictFor(title.availability, country, services);
  const entry = verdict.entry;
  const otherSummary = summarizeOtherCountries(title.availability, country, services);
  const countryCount = otherSummary.totalCountries;
  const returnQuery = returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : '';
  const compareHref = `/title/${title.type}/${title.id}/countries?country=${country}${returnQuery}`;

  const openComparison = (event: React.MouseEvent<HTMLButtonElement>) => {
    triggerRef.current = event.currentTarget;
    setCompareOpen(true);
  };

  return (
    <section
      aria-labelledby="availability-heading"
      className="rounded-lg border border-border bg-card p-4 shadow-sm sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="availability-heading"
          tabIndex={-1}
          className="flex scroll-mt-20 items-center gap-2 font-display text-lg font-semibold"
        >
          Where to watch in {getCountryNameWithArticle(country)}
          <CountryFlag code={country} />
        </h2>
        {countryCount > 0 && (
          <Button
            type="button"
            variant="outline"
            aria-haspopup="dialog"
            onClick={openComparison}
            className={cn(
              'h-auto min-h-10 max-w-full whitespace-normal text-left',
              COMPARE_BUTTON_CLASS[otherSummary.kind]
            )}
          >
            <Globe2
              className={cn('size-4', otherSummary.kind === 'all' && 'text-primary')}
              aria-hidden="true"
            />
            {otherSummary.label}
          </Button>
        )}
      </div>

      <p
        className={cn(
          'mt-3 inline-flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium',
          VERDICT_CLASS[verdict.status]
        )}
        role="status"
      >
        <span>{verdict.label}</span>
        <span className="font-normal opacity-90">{verdict.detail}</span>
      </p>

      {entry ? (
        <div className="mt-4 space-y-4">
          {GROUPS.map((group) =>
            entry[group.key].length > 0 ? (
              <div key={group.key}>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {group.label} · {group.note}
                </h3>
                <ProviderList
                  providers={entry[group.key]}
                  services={services}
                  titleName={title.title}
                  country={country}
                  watchLink={entry.watchLink}
                />
              </div>
            ) : null
          )}
          <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
            <span>
              Availability data from TMDB / JustWatch. Prices and line-ups can change without
              notice.
            </span>
            {entry.watchLink && (
              <a
                href={entry.watchLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-6 items-center gap-1 rounded-sm text-primary underline decoration-primary/50 underline-offset-2 hover:decoration-primary focus-visible:decoration-primary"
              >
                View all options on TMDB
                <ArrowUpRight className="size-3 shrink-0" aria-hidden="true" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            )}
          </p>
        </div>
      ) : (
        <div className="mt-4">
          {countryCount > 0 ? (
            <Button type="button" variant="outline" aria-haspopup="dialog" onClick={openComparison}>
              See the {pluralize(countryCount, 'country', 'countries')} that carry it
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">
              No streaming, rental or purchase options are listed for this title anywhere yet.
            </p>
          )}
        </div>
      )}

      {countryCount > 0 && (
        <CountryComparisonDialog
          open={compareOpen}
          onOpenChange={setCompareOpen}
          title={title}
          country={country}
          services={services}
          fullPageHref={compareHref}
          returnFocusRef={triggerRef}
        />
      )}
    </section>
  );
};

export default AvailabilityPanel;
