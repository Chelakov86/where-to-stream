import { useState, useEffect, useCallback } from 'react';
import { useFetchLifecycle } from '@/app/hooks/useFetchLifecycle';
import { EMPTY_GENRES, GenresByType, buildGenresByType } from '@/app/utils/genres';

/**
 * Custom hook for fetching and managing genres state with request cancellation.
 * Fetches movie and TV genres from the API on mount, preserving each list alongside
 * their deduplicated union, and handles loading and error states.
 * Cancels the request if component unmounts before completion.
 *
 * @returns Object containing combined genres, per-media-type genres, loading state,
 *   and error handling functions
 */
export function useGenres() {
  const [genresByType, setGenresByType] = useState<GenresByType | null>(null);
  const { run, isLoading, error, clearError } = useFetchLifecycle();

  const reload = useCallback(() => {
    clearError();
    setGenresByType(null);
    return run(async (signal) => {
      const response = await fetch('/api/genres', { signal });

      if (!response.ok) {
        throw new Error('Failed to fetch genres');
      }

      const data = await response.json();
      if (signal.aborted) {
        return;
      }
      setGenresByType(buildGenresByType(data?.movie, data?.tv));
    });
  }, [run, clearError]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return {
    genres: genresByType?.all ?? EMPTY_GENRES,
    genresByType,
    isLoading,
    error,
    clearError,
    reload,
  };
}
