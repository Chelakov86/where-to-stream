import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

jest.mock('next/font/local', () => ({
  __esModule: true,
  default: () => ({ variable: 'mock-font' }),
}));

jest.mock('@/app/components/AppHeader', () => ({
  __esModule: true,
  default: () => <header id="app-header">Header</header>,
}));

jest.mock('@/app/components/Footer', () => ({
  __esModule: true,
  default: () => <footer>Footer</footer>,
}));

jest.mock('@/app/components/PreferenceWarning', () => ({
  __esModule: true,
  default: () => null,
}));

import RootLayout from '@/app/layout';

describe('RootLayout', () => {
  it('renders a skip-to-main-content link before the header targeting a focusable main landmark', () => {
    const tree = RootLayout({ children: <div>Page content</div> });
    const body = tree.props.children as React.ReactElement<{ children: React.ReactNode }>;
    render(<>{body.props.children}</>);

    const skipLink = screen.getByRole('link', { name: 'Skip to main content' });
    const header = screen.getByRole('banner');
    const main = screen.getByRole('main');

    expect(skipLink).toHaveAttribute('href', '#main-content');
    expect(skipLink).toHaveClass('sr-only', 'focus:not-sr-only', 'focus:z-50');
    expect(
      skipLink.compareDocumentPosition(header) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    expect(main).toHaveAttribute('id', 'main-content');
    expect(main).toHaveAttribute('tabindex', '-1');
    expect(main).toHaveClass('scroll-mt-16');
    expect(main).toHaveTextContent('Page content');
  });
});
