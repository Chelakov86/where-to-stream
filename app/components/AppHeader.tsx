'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Bookmark, Clapperboard } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import CountryPicker from '@/app/components/CountryPicker';
import PageContainer from '@/app/components/PageContainer';
import ServicesDialog from '@/app/components/ServicesDialog';
import { useActiveCountry, useSavedTitles } from '@/app/hooks/usePreferences';
import { cn } from '@/app/utils/cn';
import { isCountryCode } from '@/app/utils/preferences';

/**
 * Sticky app header: logo, saved titles, streaming services and country picker.
 */
const AppHeader: React.FC = () => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { country, setCountry } = useActiveCountry();
  const { saved } = useSavedTitles();
  const rawCountry = searchParams?.get('country')?.toUpperCase();
  const explicitCountry = isCountryCode(rawCountry) ? rawCountry : null;
  const logoHref = explicitCountry ? `/?country=${explicitCountry}` : '/';
  const savedLabel = saved.length > 0 ? `Saved titles (${saved.length} saved)` : 'Saved titles';

  const changeCountry = (code: string) => {
    setCountry(code);
    // A country in the URL overrides the stored one, so keep it in step
    if (searchParams?.has('country')) {
      const params = new URLSearchParams(searchParams.toString());
      params.set('country', code);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    }
  };

  const onSavedPage = pathname === '/saved';

  return (
    <header
      id="app-header"
      className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-xl"
    >
      <PageContainer className="flex h-16 items-center gap-2">
        <Link
          href={logoHref}
          className="mr-auto flex items-center gap-2.5 rounded-lg font-display text-lg font-semibold"
        >
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Clapperboard className="size-5" aria-hidden="true" />
          </span>
          <span className="sr-only min-[480px]:not-sr-only">
            Where<span className="text-primary">To</span>Stream
          </span>
        </Link>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="outline"
            size={saved.length > 0 ? 'default' : 'icon'}
            asChild
            className={cn(
              saved.length > 0 && 'gap-1.5 px-2.5 sm:px-3',
              onSavedPage && 'border-primary/40 text-primary'
            )}
          >
            <Link
              href={`/saved?country=${country}`}
              aria-label={savedLabel}
              aria-current={onSavedPage ? 'page' : undefined}
            >
              <Bookmark aria-hidden="true" />
              {saved.length > 0 && (
                <span className="flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground">
                  {saved.length}
                </span>
              )}
            </Link>
          </Button>
          <ServicesDialog country={country} onCountryChange={changeCountry} />
          <CountryPicker country={country} onChange={changeCountry} />
        </div>
      </PageContainer>
    </header>
  );
};

export default AppHeader;
