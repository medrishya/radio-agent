'use client';

import { useCallback, useEffect, useState } from 'react';

import { getFailures } from '@/lib/failures-api';

import type {
  FailureStatus,
  ResearchFailure,
  PaginationMetadata,
} from '@/types/research';

interface UseFailuresResult {
  failures: ResearchFailure[];
  pagination: PaginationMetadata | null;
  loading: boolean;
  error: string | null;
  status: FailureStatus | undefined;
  setStatus: (status: FailureStatus | undefined) => void;
  setOffset: (offset: number) => void;
  refresh: () => Promise<void>;
}

export function useFailures(limit = 20): UseFailuresResult {
  const [failures, setFailures] = useState<ResearchFailure[]>([]);
  const [pagination, setPagination] = useState<PaginationMetadata | null>(null);
  const [status, setStatus] = useState<FailureStatus | undefined>();
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchFailures = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const result = await getFailures({
        status,
        limit,
        offset,
      });

      setFailures(result.items);
      setPagination(result.pagination);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load research failures.',
      );
    } finally {
      setLoading(false);
    }
  }, [status, limit, offset]);

  useEffect(() => {
    fetchFailures();
  }, [fetchFailures]);

  const handleSetStatus = (nextStatus: FailureStatus | undefined) => {
    setStatus(nextStatus);
    setOffset(0);
  };

  return {
    failures,
    pagination,
    loading,
    error,
    status,
    setStatus: handleSetStatus,
    setOffset,
    refresh: fetchFailures,
  };
}
