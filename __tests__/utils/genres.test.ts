import {
  EMPTY_GENRES,
  buildGenresByType,
  deduplicateGenres,
  filterCompatibleGenreIds,
  genresForType,
} from '@/app/utils/genres';

const MOVIE_GENRES = [
  { id: 28, name: 'Action' },
  { id: 18, name: 'Drama' },
  { id: 10770, name: 'TV Movie' },
];

const TV_GENRES = [
  { id: 18, name: 'Drama' },
  { id: 10764, name: 'Reality' },
  { id: 10765, name: 'Sci-Fi & Fantasy' },
];

describe('genres utilities', () => {
  it('deduplicates genres by ID while preserving first-seen order', () => {
    expect(
      deduplicateGenres([
        { id: 18, name: 'Drama' },
        { id: 28, name: 'Action' },
        { id: 18, name: 'Drama Duplicate' },
      ])
    ).toEqual([
      { id: 18, name: 'Drama' },
      { id: 28, name: 'Action' },
    ]);
  });

  it('builds separate movie, TV, and deduplicated all genre lists', () => {
    const catalog = buildGenresByType(MOVIE_GENRES, TV_GENRES);

    expect(catalog.movie).toEqual(MOVIE_GENRES);
    expect(catalog.tv).toEqual(TV_GENRES);
    expect(catalog.all).toEqual([
      { id: 28, name: 'Action' },
      { id: 18, name: 'Drama' },
      { id: 10770, name: 'TV Movie' },
      { id: 10764, name: 'Reality' },
      { id: 10765, name: 'Sci-Fi & Fantasy' },
    ]);
  });

  it('handles non-array API payloads safely', () => {
    expect(buildGenresByType(undefined, null)).toEqual({
      movie: [],
      tv: [],
      all: [],
    });
  });

  it('returns the scoped list for each media type and an empty list when unavailable', () => {
    const catalog = buildGenresByType(MOVIE_GENRES, TV_GENRES);

    expect(genresForType(catalog, 'movie')).toEqual(MOVIE_GENRES);
    expect(genresForType(catalog, 'tv')).toEqual(TV_GENRES);
    expect(genresForType(catalog, 'all')).toEqual(catalog.all);
    expect(genresForType(null, 'movie')).toBe(EMPTY_GENRES);
  });

  it('retains compatible genre IDs, drops incompatible or duplicate IDs, and preserves identity when unchanged', () => {
    const unchanged = [28, 18];
    expect(filterCompatibleGenreIds(unchanged, MOVIE_GENRES)).toBe(unchanged);
    expect(filterCompatibleGenreIds([], MOVIE_GENRES)).toEqual([]);

    expect(filterCompatibleGenreIds([10764, 18, 10770, 18], MOVIE_GENRES)).toEqual([18, 10770]);
    expect(filterCompatibleGenreIds([28, 18, 10764], TV_GENRES)).toEqual([18, 10764]);
    expect(filterCompatibleGenreIds([28, 10770], TV_GENRES)).toEqual([]);
  });
});
