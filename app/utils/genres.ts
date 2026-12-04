import { SearchType } from '@/app/searchContract';
import { Genre } from '@/app/types';

export interface GenresByType {
  movie: Genre[];
  tv: Genre[];
  all: Genre[];
}

export const EMPTY_GENRES: Genre[] = [];

/**
 * Deduplicates genres by ID while preserving first-seen order.
 */
export function deduplicateGenres(genres: Genre[]): Genre[] {
  const seen = new Set<number>();
  const unique: Genre[] = [];
  for (const genre of genres) {
    if (seen.has(genre.id)) continue;
    seen.add(genre.id);
    unique.push(genre);
  }
  return unique;
}

/**
 * Builds scoped movie, TV, and combined deduplicated genre lists from an API payload.
 */
export function buildGenresByType(movie: unknown, tv: unknown): GenresByType {
  const movieGenres = deduplicateGenres(Array.isArray(movie) ? movie : []);
  const tvGenres = deduplicateGenres(Array.isArray(tv) ? tv : []);
  return {
    movie: movieGenres,
    tv: tvGenres,
    all: deduplicateGenres([...movieGenres, ...tvGenres]),
  };
}

/**
 * Returns the genre list applicable to a media type, or an empty list when unavailable.
 */
export function genresForType(genresByType: GenresByType | null, type: SearchType): Genre[] {
  return genresByType ? genresByType[type] : EMPTY_GENRES;
}

/**
 * Retains only genre IDs present in `availableGenres`, deduplicating while
 * preserving the original order. Returns the original array reference when unchanged.
 */
export function filterCompatibleGenreIds(genreIds: number[], availableGenres: Genre[]): number[] {
  if (genreIds.length === 0) return genreIds;
  const allowed = new Set(availableGenres.map((genre) => genre.id));
  const seen = new Set<number>();
  const compatible: number[] = [];
  for (const id of genreIds) {
    if (!allowed.has(id) || seen.has(id)) continue;
    seen.add(id);
    compatible.push(id);
  }
  return compatible.length === genreIds.length ? genreIds : compatible;
}
