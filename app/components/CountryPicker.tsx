'use client';

import React, { useMemo, useState } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/app/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/app/components/ui/popover';
import CountryFlag from '@/app/components/CountryFlag';
import { usePinnedCountries } from '@/app/hooks/usePreferences';
import { TMDB_WATCH_REGIONS, TMDB_WATCH_REGION_SET, getCountryName } from '@/app/utils/countries';

interface CountryPickerProps {
  country: string;
  onChange: (code: string) => void;
}

const SUPPORTED_COUNTRIES = [...TMDB_WATCH_REGIONS].sort((a, b) =>
  getCountryName(a).localeCompare(getCountryName(b))
);

/**
 * Searchable country combobox with the user's pinned countries listed first.
 */
const CountryPicker: React.FC<CountryPickerProps> = ({ country, onChange }) => {
  const [open, setOpen] = useState(false);
  const { pinned } = usePinnedCountries();

  const rest = useMemo(() => {
    const pinnedSet = new Set(pinned);
    const list = SUPPORTED_COUNTRIES.filter((code) => !pinnedSet.has(code));
    if (country && !pinnedSet.has(country) && !TMDB_WATCH_REGION_SET.has(country)) {
      list.push(country);
      list.sort((a, b) => getCountryName(a).localeCompare(getCountryName(b)));
    }
    return list;
  }, [pinned, country]);

  const renderItem = (code: string) => (
    <CommandItem
      key={code}
      value={`${code} ${getCountryName(code)}`}
      onSelect={() => {
        onChange(code);
        setOpen(false);
      }}
    >
      <CountryFlag code={code} />
      <span className="flex-1 truncate">{getCountryName(code)}</span>
      {code === country && <Check className="text-primary" aria-hidden="true" />}
    </CommandItem>
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label={`Country: ${getCountryName(country)}. Change country`}
          className="gap-1.5 px-3 md:gap-2 md:px-4"
        >
          <CountryFlag code={country} />
          <span className="text-xs font-semibold md:hidden">{country}</span>
          <span className="hidden max-w-32 truncate md:inline">{getCountryName(country)}</span>
          <ChevronsUpDown className="hidden opacity-60 md:block" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label="Choose country" className="w-72 p-0">
        <Command label="Search countries">
          <CommandInput placeholder="Search countries…" aria-label="Search countries" />
          <CommandList>
            <CommandEmpty>No matching country.</CommandEmpty>
            {pinned.length > 0 && (
              <CommandGroup heading="Pinned">{pinned.map(renderItem)}</CommandGroup>
            )}
            <CommandGroup heading="All countries">{rest.map(renderItem)}</CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

export default CountryPicker;
