import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import SavedView from '@/app/views/SavedView';

describe('SavedView', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('wts.country', '"US"');
  });

  it('shows an empty state with a link back to search when nothing is saved', async () => {
    render(<SavedView />);

    expect(await screen.findByText('Nothing saved yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start searching' })).toHaveAttribute('href', '/');
  });

  it('lists saved titles', async () => {
    localStorage.setItem(
      'wts.saved',
      JSON.stringify([
        { id: 550, type: 'movie', title: 'Fight Club', year: 1999, addedAt: Date.now() },
        { id: 1399, type: 'tv', title: 'Game of Thrones', year: 2011, addedAt: Date.now() },
      ])
    );

    render(<SavedView />);

    expect(await screen.findByText('Fight Club')).toBeInTheDocument();
    expect(screen.getByText('Game of Thrones')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Fight Club/ })).toHaveAttribute(
      'href',
      '/title/movie/550?country=US&returnTo=%2Fsaved%3Fcountry%3DUS'
    );
    expect(screen.queryByText('Nothing saved yet')).not.toBeInTheDocument();
  });

  it('removes a title when its remove button is clicked', async () => {
    localStorage.setItem(
      'wts.saved',
      JSON.stringify([
        { id: 550, type: 'movie', title: 'Fight Club', year: 1999, addedAt: Date.now() },
      ])
    );

    render(<SavedView />);

    await screen.findByText('Fight Club');
    await userEvent.click(screen.getByRole('button', { name: 'Remove Fight Club from saved' }));

    expect(await screen.findByText('Nothing saved yet')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('wts.saved') ?? '[]')).toEqual([]);
  });

  it('eager-loads posters for the first 5 saved cards only', async () => {
    const savedTitles = Array.from({ length: 6 }, (_, i) => ({
      id: 100 + i,
      type: 'movie' as const,
      title: `Saved Movie ${i + 1}`,
      year: 2020,
      posterUrl: `https://image.tmdb.org/t/p/w342/saved-${i + 1}.jpg`,
      addedAt: Date.now() - i * 1000,
    }));
    localStorage.setItem('wts.saved', JSON.stringify(savedTitles));

    render(<SavedView />);

    await screen.findByText('Saved Movie 1');
    const posters = screen.getAllByRole('presentation');
    expect(posters).toHaveLength(6);

    posters.slice(0, 5).forEach((img) => {
      expect(img).toHaveAttribute('loading', 'eager');
    });
    expect(posters[5]).not.toHaveAttribute('loading');
  });
});
