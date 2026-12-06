import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Compass } from 'lucide-react';
import PageContainer from '@/app/components/PageContainer';
import { Button } from '@/app/components/ui/button';

export const metadata: Metadata = {
  title: 'Page not found — WhereToStream',
  description: 'The requested page could not be found on WhereToStream.',
};

/**
 * Custom 404 page rendered inside RootLayout's `<main id="main-content">` landmark.
 */
export default function NotFound() {
  return (
    <PageContainer className="py-20 sm:py-24">
      <div className="mx-auto max-w-md rounded-lg border border-border bg-card px-6 py-10 text-center shadow-sm">
        <span className="mx-auto flex size-10 items-center justify-center rounded-full bg-muted text-primary">
          <Compass className="size-5" aria-hidden="true" />
        </span>
        <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-primary">404</p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-foreground">Page not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you&apos;re looking for doesn&apos;t exist or may have moved.
        </p>
        <div className="mt-6 flex justify-center">
          <Button asChild>
            <Link href="/">
              <ArrowLeft aria-hidden="true" /> Back to search
            </Link>
          </Button>
        </div>
      </div>
    </PageContainer>
  );
}
