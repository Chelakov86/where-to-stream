import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import NotFound, { metadata } from '@/app/not-found';

describe('NotFound page', () => {
  it('renders a single h1 heading, 404 label, explanation, and Back to search link', () => {
    const { container } = render(<NotFound />);

    const headings = screen.getAllByRole('heading', { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent('Page not found');

    expect(screen.getByText('404')).toBeInTheDocument();
    expect(
      screen.getByText("The page you're looking for doesn't exist or may have moved.")
    ).toBeInTheDocument();

    const backLink = screen.getByRole('link', { name: 'Back to search' });
    expect(backLink).toHaveAttribute('href', '/');

    // Decorative icons are hidden from assistive technology.
    const svgs = container.querySelectorAll('svg');
    expect(svgs.length).toBeGreaterThan(0);
    svgs.forEach((svg) => expect(svg).toHaveAttribute('aria-hidden', 'true'));
  });

  it('does not render a nested main landmark because RootLayout owns #main-content', () => {
    render(<NotFound />);
    expect(screen.queryByRole('main')).not.toBeInTheDocument();
  });

  it('exports page-specific metadata', () => {
    expect(metadata.title).toBe('Page not found — WhereToStream');
  });
});
