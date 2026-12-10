'use client';

import React, { useRef } from 'react';
import Link from 'next/link';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/app/components/ui/dialog';
import CountryComparison from '@/app/components/CountryComparison';
import { usePinnedCountries } from '@/app/hooks/usePreferences';
import { TitleDetails } from '@/app/types';
import { pluralize } from '@/app/utils/format';

export interface CountryComparisonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: TitleDetails;
  country: string;
  services: number[];
  fullPageHref: string;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
}

/**
 * In-page dialog for comparing streaming availability across countries without
 * leaving the title page. Reuses CountryComparison and links to the standalone page.
 */
const CountryComparisonDialog: React.FC<CountryComparisonDialogProps> = ({
  open,
  onOpenChange,
  title,
  country,
  services,
  fullPageHref,
  returnFocusRef,
}) => {
  const { pinned, togglePinned } = usePinnedCountries();
  const filterInputRef = useRef<HTMLInputElement>(null);
  const totalCountries = Object.keys(title.availability).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          filterInputRef.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          if (returnFocusRef?.current) {
            event.preventDefault();
            returnFocusRef.current.focus();
          }
        }}
      >
        <DialogHeader className="pr-10">
          <DialogTitle className="font-display">{title.title}: availability by country</DialogTitle>
          <DialogDescription>
            Listed in {pluralize(totalCountries, 'country', 'countries')}. Pin the ones you care
            about to keep them on top.
          </DialogDescription>
        </DialogHeader>

        <CountryComparison
          titleName={title.title}
          availability={title.availability}
          country={country}
          services={services}
          pinned={pinned}
          onTogglePinned={togglePinned}
          headingLevel="h3"
          filterInputRef={filterInputRef}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
          <span>Share or bookmark this comparison</span>
          <Link
            href={fullPageHref}
            className="font-medium text-primary underline-offset-4 hover:underline"
            onClick={() => onOpenChange(false)}
          >
            Open full page
          </Link>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default CountryComparisonDialog;
