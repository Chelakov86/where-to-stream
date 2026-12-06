import { Suspense } from 'react';
import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import AppHeader from './components/AppHeader';
import Footer from './components/Footer';
import PreferenceWarning from './components/PreferenceWarning';
import PageContainer from './components/PageContainer';
import ErrorBoundary from './components/ErrorBoundary';

const sora = localFont({
  src: './fonts/sora-latin-wght-normal.woff2',
  variable: '--font-display',
  display: 'swap',
  weight: '100 800',
  style: 'normal',
});
const manrope = localFont({
  src: './fonts/manrope-latin-wght-normal.woff2',
  variable: '--font-body',
  display: 'swap',
  weight: '200 800',
  style: 'normal',
});

export const metadata: Metadata = {
  title: 'WhereToStream — Find where to stream any movie or series',
  description:
    'Search movies and TV shows and see which streaming services carry them in your country, plus rent and buy options worldwide.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sora.variable} ${manrope.variable}`}>
      <body className="bg-background font-body text-foreground antialiased">
        <ErrorBoundary>
          <div className="flex min-h-screen flex-col">
            <a
              href="#main-content"
              className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background"
            >
              Skip to main content
            </a>
            <Suspense fallback={<div className="h-16 border-b border-border" />}>
              <AppHeader />
            </Suspense>
            <PageContainer>
              <PreferenceWarning />
            </PageContainer>
            <main
              id="main-content"
              tabIndex={-1}
              className="flex-grow scroll-mt-16 focus:outline-none"
            >
              {children}
            </main>
            <Footer />
          </div>
        </ErrorBoundary>
      </body>
    </html>
  );
}
