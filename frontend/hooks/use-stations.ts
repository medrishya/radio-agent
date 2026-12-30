'use client';

import { useCallback, useEffect, useState } from 'react';

import { getStations } from '@/lib/stations-api';
import type {
  RadioStation,
  PaginationMetadata,
  EmailVerificationStatus,
} from '@/types/research';

export interface StationFilters {
  search: string;
  country: string;
  city: string;
  genre: string;
  language: string;
  has_email: boolean | null;
  email_verification: EmailVerificationStatus | '';
  has_website: boolean | null;
}

const initialFilters: StationFilters = {
  search: '',
  country: '',
  city: '',
  genre: '',
  language: '',
  has_email: null,
  email_verification: '',
  has_website: null,
};

interface UseStationsResult {
  stations: RadioStation[];
  pagination: PaginationMetadata | null;
  loading: boolean;
  error: string | null;
  filters: StationFilters;
  updateFilters: (updates: Partial<StationFilters>) => void;
  clearFilters: () => void;
  refresh: () => Promise<void>;
  setOffset: (offset: number) => void;
}

export function useStations(jobId?: string, limit = 20): UseStationsResult {
  const [stations, setStations] = useState<RadioStation[]>([]);
  const [pagination, setPagination] = useState<PaginationMetadata | null>(null);

  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filters, setFilters] = useState<StationFilters>(initialFilters);

  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebouncedSearch(filters.search.trim());
    }, 400);

    return () => clearTimeout(timeout);
  }, [filters.search]);

  const updateFilters = useCallback((updates: Partial<StationFilters>) => {
    setFilters((current) => ({
      ...current,
      ...updates,
    }));

    setOffset(0);
  }, []);

  const clearFilters = useCallback(() => {
    setFilters(initialFilters);
    setDebouncedSearch('');
    setOffset(0);
  }, []);

  const fetchStations = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const result = await getStations({
        jobId,
        limit,
        offset,
        search: debouncedSearch || undefined,
        country: filters.country.trim() || undefined,
        city: filters.city.trim() || undefined,
        genre: filters.genre.trim() || undefined,
        language: filters.language.trim() || undefined,
        has_email: filters.has_email ?? undefined,
        email_verification: filters.email_verification || undefined,
        has_website: filters.has_website ?? undefined,
      });

      setStations(result.items);
      setPagination(result.pagination);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load radio stations.',
      );
    } finally {
      setLoading(false);
    }
  }, [
    jobId,
    limit,
    offset,
    debouncedSearch,
    filters.country,
    filters.city,
    filters.genre,
    filters.language,
    filters.has_email,
    filters.email_verification,
    filters.has_website,
  ]);

  useEffect(() => {
    fetchStations();
  }, [fetchStations]);

  return {
    stations,
    pagination,
    loading,
    error,
    filters,
    updateFilters,
    clearFilters,
    refresh: fetchStations,
    setOffset,
  };
}
