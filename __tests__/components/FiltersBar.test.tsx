import React, { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import FiltersBar from '@/app/components/FiltersBar';
import { GenresByType, buildGenresByType } from '@/app/utils/genres';
import { DEFAULT_SEARCH_PAGE_STATE, SearchPageState } from '@/app/utils/searchPageState';
import { mockGenres } from '../mocks';

const defaultGenresByType = buildGenresByType(mockGenres, mockGenres);

const scopedGenresByType = buildGenresByType(
  [
    { id: 28, name: 'Action' },
    { id: 18, name: 'Drama' },
    { id: 10770, name: 'TV Movie' },
  ],
  [
    { id: 18, name: 'Drama' },
    { id: 10764, name: 'Reality' },
    { id: 10765, name: 'Sci-Fi & Fantasy' },
  ]
);

const renderBar = (
  overrides: Partial<SearchPageState> = {},
  hasServices = false,
  genres: GenresByType | null = defaultGenresByType
) => {
  const onChange = jest.fn();
  render(
    <FiltersBar
      state={{ ...DEFAULT_SEARCH_PAGE_STATE, ...overrides }}
      onReloadGenres={jest.fn()}
      genres={genres}
      hasServices={hasServices}
      onChange={onChange}
    />
  );
  return onChange;
};

const renderLiveBar = (
  overrides: Partial<SearchPageState> = {},
  genres: GenresByType | null = defaultGenresByType
) => {
  const onChange = jest.fn();
  const Harness = () => {
    const [state, setState] = useState({ ...DEFAULT_SEARCH_PAGE_STATE, ...overrides });
    return (
      <FiltersBar
        state={state}
        onReloadGenres={jest.fn()}
        genres={genres}
        hasServices={false}
        onChange={(patch) => {
          onChange(patch);
          setState((current) => ({ ...current, ...patch }));
        }}
      />
    );
  };
  render(<Harness />);
  return onChange;
};

describe('FiltersBar', () => {
  it('switches the media type', async () => {
    const onChange = renderBar();
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(screen.getByRole('button', { name: 'Series' }));
    expect(onChange).toHaveBeenCalledWith({ type: 'tv' });
  });

  it('disables "only my services" until services are picked', async () => {
    renderBar();
    expect(screen.getByRole('switch', { name: 'Only my services' })).toBeDisabled();
  });

  it('toggles "only my services"', async () => {
    const onChange = renderBar({}, true);
    await userEvent.click(screen.getByRole('switch', { name: 'Only my services' }));
    expect(onChange).toHaveBeenCalledWith({ mine: true });
  });

  it('offers "Best match" only while searching', async () => {
    const onChange = renderBar();
    const sort = screen.getByRole('combobox', { name: 'Sort results' });
    expect(sort).toHaveValue('popularity');
    expect(screen.queryByRole('option', { name: 'Best match' })).not.toBeInTheDocument();

    await userEvent.selectOptions(sort, 'rating');
    expect(onChange).toHaveBeenCalledWith({ sort: 'rating' });
  });

  it('defaults to "Best match" for a search', () => {
    renderBar({ query: 'dune' });
    expect(screen.getByRole('combobox', { name: 'Sort results' })).toHaveValue('relevance');
  });

  it('picks genres and ratings from the filters popover', async () => {
    const onChange = renderBar({ genreIds: [12] });
    await userEvent.click(screen.getByRole('button', { name: /Filters/ }));

    await userEvent.click(screen.getByRole('button', { name: 'Action' }));
    expect(onChange).toHaveBeenCalledWith({ genreIds: [12, 28] });

    await userEvent.click(screen.getByRole('button', { name: 'Adventure' }));
    expect(onChange).toHaveBeenCalledWith({ genreIds: [] });

    await userEvent.click(screen.getByRole('button', { name: '7+' }));
    expect(onChange).toHaveBeenCalledWith({ minRating: 7 });
  });

  it('commits a year only once four digits are typed', async () => {
    const onChange = renderBar();
    await userEvent.click(screen.getByRole('button', { name: /Filters/ }));

    await userEvent.type(screen.getByLabelText('Year from'), '2019');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ yearFrom: 2019 });
  });

  it('shows the active filter count and resets filters', async () => {
    const onChange = renderBar({ genreIds: [28], minRating: 7, language: 'de' });
    const trigger = screen.getByRole('button', { name: /Filters/ });
    expect(trigger).toHaveTextContent('3');

    await userEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(onChange).toHaveBeenCalledWith({
      genreIds: [],
      yearFrom: undefined,
      yearTo: undefined,
      minRating: 0,
      language: '',
    });
  });

  it.each([
    {
      label: 'loaded genres',
      genres: defaultGenresByType,
      genresLoading: false,
      genresError: null,
      expectedFocus: () => screen.getByRole('button', { name: 'Action' }),
    },
    {
      label: 'loading genres',
      genres: null,
      genresLoading: true,
      genresError: null,
      expectedFocus: () => screen.getByLabelText('Year from'),
    },
    {
      label: 'empty genres',
      genres: buildGenresByType([], []),
      genresLoading: false,
      genresError: null,
      expectedFocus: () => screen.getByLabelText('Year from'),
    },
    {
      label: 'genre error',
      genres: null,
      genresLoading: false,
      genresError: 'failed',
      expectedFocus: () => screen.getByRole('button', { name: 'Retry genres' }),
    },
  ])(
    'keeps focus inside the Filters dialog after keyboard Reset filters ($label) and returns focus on Escape',
    async ({ genres, genresLoading, genresError, expectedFocus }) => {
      const Harness = () => {
        const [state, setState] = useState<SearchPageState>({
          ...DEFAULT_SEARCH_PAGE_STATE,
          minRating: 7,
        });
        return (
          <FiltersBar
            state={state}
            onReloadGenres={jest.fn()}
            genres={genres}
            genresLoading={genresLoading}
            genresError={genresError}
            hasServices={false}
            onChange={(patch) => setState((current) => ({ ...current, ...patch }))}
          />
        );
      };
      render(<Harness />);

      const trigger = screen.getByRole('button', { name: /Filters/ });
      await userEvent.click(trigger);

      const dialog = screen.getByRole('dialog', { name: 'Filters' });
      const resetButton = within(dialog).getByRole('button', { name: 'Reset filters' });
      resetButton.focus();
      await userEvent.keyboard('{Enter}');

      expect(
        within(dialog).queryByRole('button', { name: 'Reset filters' })
      ).not.toBeInTheDocument();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
      expect(expectedFocus()).toHaveFocus();

      await userEvent.keyboard('{Escape}');
      expect(screen.queryByRole('dialog', { name: 'Filters' })).not.toBeInTheDocument();
      expect(trigger).toHaveFocus();
    }
  );
});

describe('year drafts', () => {
  it('restores 2010 after deleting its last digit and tabbing away', async () => {
    const onChange = renderLiveBar({ yearFrom: 2010 });
    await userEvent.click(screen.getByRole('button', { name: /Filters/ }));
    const from = screen.getByLabelText('Year from');
    await userEvent.click(from);
    await userEvent.keyboard('{End}{Backspace}');
    expect(from).toHaveValue('201');
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.tab();
    expect(from).toHaveValue('2010');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('restores an unset partial year to empty on blur', async () => {
    const onChange = renderLiveBar();
    await userEvent.click(screen.getByRole('button', { name: /Filters/ }));
    await userEvent.type(screen.getByLabelText('Year to'), '201');
    await userEvent.tab();
    expect(screen.getByLabelText('Year to')).toHaveValue('');
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each(['Escape', 'outside'])('discards partial drafts on %s dismissal', async (dismiss) => {
    const onChange = renderLiveBar({ yearFrom: 2010 });
    await userEvent.click(screen.getByRole('button', { name: /Filters/ }));
    await userEvent.click(screen.getByLabelText('Year from'));
    await userEvent.keyboard('{End}{Backspace}');
    if (dismiss === 'Escape') await userEvent.keyboard('{Escape}');
    else await userEvent.click(screen.getByRole('combobox', { name: 'Sort results' }));
    await userEvent.click(screen.getByRole('button', { name: /Filters/ }));
    expect(screen.getByLabelText('Year from')).toHaveValue('2010');
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each(['Year from', 'Year to'])('clears %s immediately', async (label) => {
    const onChange = renderLiveBar({ yearFrom: 2010, yearTo: 2020 });
    await userEvent.click(screen.getByRole('button', { name: /Filters/ }));
    await userEvent.clear(screen.getByLabelText(label));
    expect(screen.getByLabelText(label)).toHaveValue('');
    expect(onChange).toHaveBeenCalledWith({
      [label === 'Year from' ? 'yearFrom' : 'yearTo']: undefined,
    });
  });

  it('blocks inversion and commits both pending years when the other bound corrects it', async () => {
    const onChange = renderLiveBar({ yearFrom: 2010, yearTo: 2020 });
    await userEvent.click(screen.getByRole('button', { name: /Filters/ }));
    const from = screen.getByLabelText('Year from');
    const to = screen.getByLabelText('Year to');
    await userEvent.click(from);
    await userEvent.keyboard('{Control>}a{/Control}2030');
    expect(from).toHaveValue('2030');
    expect(onChange).not.toHaveBeenCalled();
    expect(from).toHaveAttribute('aria-invalid', 'true');
    expect(to).toHaveAccessibleDescription(/Change either year/);
    await userEvent.click(to);
    await userEvent.keyboard('{Control>}a{/Control}2040');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ yearFrom: 2030, yearTo: 2040 });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(from).toHaveValue('2030');
    expect(to).toHaveValue('2040');
  });

  it('allows a rejected year to be corrected back to the active bound', async () => {
    const onChange = renderLiveBar({ yearFrom: 2010, yearTo: 2020 });
    await userEvent.click(screen.getByRole('button', { name: /Filters/ }));
    const to = screen.getByLabelText('Year to');
    await userEvent.click(to);
    await userEvent.keyboard('{Control>}a{/Control}2000');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    await userEvent.keyboard('{Control>}a{/Control}2020');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(to).toHaveValue('2020');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('resets rejected drafts and responds to external year values', async () => {
    const props = {
      onReloadGenres: jest.fn(),
      genres: defaultGenresByType,
      hasServices: false,
      onChange: jest.fn(),
    };
    const { rerender } = render(
      <FiltersBar
        {...props}
        state={{ ...DEFAULT_SEARCH_PAGE_STATE, yearFrom: 2010, yearTo: 2020 }}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: /Filters/ }));
    await userEvent.click(screen.getByLabelText('Year to'));
    await userEvent.keyboard('{Control>}a{/Control}2000');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    rerender(
      <FiltersBar
        {...props}
        state={{ ...DEFAULT_SEARCH_PAGE_STATE, yearFrom: 1990, yearTo: 2000 }}
      />
    );
    expect(screen.getByLabelText('Year from')).toHaveValue('1990');
    expect(screen.getByLabelText('Year to')).toHaveValue('2000');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    rerender(<FiltersBar {...props} state={DEFAULT_SEARCH_PAGE_STATE} />);
    expect(screen.getByLabelText('Year from')).toHaveValue('');
    expect(screen.getByLabelText('Year to')).toHaveValue('');
  });
});

describe('genre request states', () => {
  it('shows pending, failure, empty and loaded states without changing selected IDs', async () => {
    const props = {
      state: { ...DEFAULT_SEARCH_PAGE_STATE, genreIds: [28] },
      genres: null as GenresByType | null,
      hasServices: false,
      onChange: jest.fn(),
      onReloadGenres: jest.fn(),
    };
    const { rerender } = render(<FiltersBar {...props} genresLoading />);
    await userEvent.click(screen.getByRole('button', { name: /Filters/ }));
    expect(screen.getByRole('status')).toHaveTextContent('Loading genres');
    expect(screen.getByRole('button', { name: /Filters/ })).toHaveTextContent('1');
    rerender(<FiltersBar {...props} genresError="failed" />);
    expect(screen.getByRole('alert')).toHaveTextContent("We couldn't load genres");
    expect(screen.getByRole('button', { name: /Filters/ })).toHaveTextContent('1');
    const retry = screen.getByRole('button', { name: 'Retry genres' });
    retry.focus();
    await userEvent.keyboard('{Enter}');
    expect(props.onReloadGenres).toHaveBeenCalledTimes(1);
    rerender(<FiltersBar {...props} genres={buildGenresByType([], [])} />);
    expect(screen.getByRole('status')).toHaveTextContent('No genres available');
    rerender(<FiltersBar {...props} genres={defaultGenresByType} />);
    expect(screen.getByRole('button', { name: 'Action' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(props.onChange).not.toHaveBeenCalled();
  });
});

describe('media-type genre scoping', () => {
  it('shows only movie genres for Movies, only TV genres for Series, and the deduplicated union for All', async () => {
    renderLiveBar({}, scopedGenresByType);

    await userEvent.click(screen.getByRole('button', { name: /Filters/ }));
    const genresGroup = () => screen.getByRole('group', { name: 'Genres' });
    expect(
      within(genresGroup())
        .getAllByRole('button')
        .map((button) => button.textContent)
    ).toEqual(['Action', 'Drama', 'Reality', 'Sci-Fi & Fantasy', 'TV Movie']);

    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'Movies' }));
    await userEvent.click(screen.getByRole('button', { name: /Filters/ }));
    expect(
      within(genresGroup())
        .getAllByRole('button')
        .map((button) => button.textContent)
    ).toEqual(['Action', 'Drama', 'TV Movie']);

    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'Series' }));
    await userEvent.click(screen.getByRole('button', { name: /Filters/ }));
    expect(
      within(genresGroup())
        .getAllByRole('button')
        .map((button) => button.textContent)
    ).toEqual(['Drama', 'Reality', 'Sci-Fi & Fantasy']);
  });

  it('retains compatible genres and drops incompatible genres in a single update across media-type transitions', async () => {
    const onChange = renderLiveBar(
      { type: 'all', genreIds: [18, 10770, 10764] },
      scopedGenresByType
    );
    const trigger = screen.getByRole('button', { name: /Filters/ });
    expect(trigger).toHaveTextContent('3');

    // All -> Movies drops TV-only Reality (10764) and keeps Drama (18) + TV Movie (10770)
    await userEvent.click(screen.getByRole('button', { name: 'Movies' }));
    expect(onChange).toHaveBeenLastCalledWith({ type: 'movie', genreIds: [18, 10770] });
    expect(trigger).toHaveTextContent('2');

    // Movies -> Series drops Movie-only TV Movie (10770) and keeps shared Drama (18)
    await userEvent.click(screen.getByRole('button', { name: 'Series' }));
    expect(onChange).toHaveBeenLastCalledWith({ type: 'tv', genreIds: [18] });
    expect(trigger).toHaveTextContent('1');

    // Select TV-only Reality (10764), then Series -> All keeps both
    await userEvent.click(trigger);
    await userEvent.click(screen.getByRole('button', { name: 'Reality' }));
    expect(onChange).toHaveBeenLastCalledWith({ genreIds: [18, 10764] });
    expect(trigger).toHaveTextContent('2');

    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(onChange).toHaveBeenLastCalledWith({ type: 'all' });
    expect(trigger).toHaveTextContent('2');

    // All -> Series keeps Drama (18) and Reality (10764), then Series -> Movies drops Reality (10764)
    await userEvent.click(screen.getByRole('button', { name: 'Series' }));
    expect(onChange).toHaveBeenLastCalledWith({ type: 'tv' });
    await userEvent.click(screen.getByRole('button', { name: 'Movies' }));
    expect(onChange).toHaveBeenLastCalledWith({ type: 'movie', genreIds: [18] });
    expect(trigger).toHaveTextContent('1');
  });

  it('drops all genres when none are compatible with the newly selected media type', async () => {
    const onChange = renderLiveBar({ type: 'tv', genreIds: [10764] }, scopedGenresByType);
    const trigger = screen.getByRole('button', { name: /Filters/ });
    expect(trigger).toHaveTextContent('1');

    await userEvent.click(screen.getByRole('button', { name: 'Movies' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ type: 'movie', genreIds: [] });
    expect(trigger).not.toHaveTextContent('1');
  });

  it('keeps the badge count aligned with applicable genres when loaded and preserves selection during genre errors', async () => {
    const onChange = jest.fn();
    const { rerender } = render(
      <FiltersBar
        state={{ ...DEFAULT_SEARCH_PAGE_STATE, type: 'movie', genreIds: [18, 10764] }}
        genres={null}
        genresError="failed"
        onReloadGenres={jest.fn()}
        hasServices={false}
        onChange={onChange}
      />
    );
    const trigger = screen.getByRole('button', { name: /Filters/ });
    expect(trigger).toHaveTextContent('2');

    await userEvent.click(screen.getByRole('button', { name: 'Series' }));
    expect(onChange).toHaveBeenCalledWith({ type: 'tv' });

    rerender(
      <FiltersBar
        state={{ ...DEFAULT_SEARCH_PAGE_STATE, type: 'movie', genreIds: [18, 10764] }}
        genres={scopedGenresByType}
        onReloadGenres={jest.fn()}
        hasServices={false}
        onChange={onChange}
      />
    );
    expect(trigger).toHaveTextContent('1');
  });
});
