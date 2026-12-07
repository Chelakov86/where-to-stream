import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import TitleCard from '@/app/components/TitleCard';

describe('TitleCard', () => {
  it('links to the title page for the country', () => {
    render(
      <TitleCard
        title={{
          id: 1399,
          type: 'tv',
          title: 'Game of Thrones',
          year: 2011,
          rating: 8.46,
          posterUrl: 'https://image.tmdb.org/t/p/w342/got.jpg',
        }}
        country="DE"
      />
    );

    const link = screen.getByRole('link', { name: /Game of Thrones/ });
    expect(link).toHaveAttribute('href', '/title/tv/1399?country=DE');
    expect(link).toHaveTextContent('Series');
    expect(link).toHaveTextContent('2011');
    expect(link).toHaveTextContent('Rating8.5');
  });

  it('handles a missing poster, year and rating', () => {
    render(<TitleCard title={{ id: 1, type: 'movie', title: 'Unknown' }} country="US" />);

    const link = screen.getByRole('link', { name: /Unknown/ });
    expect(link).toHaveTextContent('Film');
    expect(link).toHaveTextContent('No poster');
    expect(link).toHaveTextContent('—');
    expect(link).not.toHaveTextContent('Rating');
  });

  it('omits loading="eager" on the poster image by default and applies it when eager is true', () => {
    const title = {
      id: 550,
      type: 'movie' as const,
      title: 'Fight Club',
      year: 1999,
      posterUrl: 'https://image.tmdb.org/t/p/w342/fight-club.jpg',
    };

    const { rerender } = render(<TitleCard title={title} country="US" />);
    const defaultImg = screen.getByRole('presentation');
    expect(defaultImg).not.toHaveAttribute('loading');

    rerender(<TitleCard title={title} country="US" eager />);
    expect(screen.getByRole('presentation')).toHaveAttribute('loading', 'eager');
  });
});
