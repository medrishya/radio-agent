'use client';

import { useEffect, useState } from 'react';
import { getResearchJob } from '@/lib/research-api';
import type { ResearchJob } from '@/types/research';

interface UseResearchJobResult {
  job: ResearchJob | null;
  loading: boolean;
  error: string | null;
}

export function useResearchJob(jobId: string | null): UseResearchJobResult {
  const [job, setJob] = useState<ResearchJob | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!jobId) {
      setJob(null);
      setLoading(false);
      setError(null);
      return;
    }

    let active = true;
    let interval: ReturnType<typeof setInterval> | undefined;

    const fetchJob = async () => {
      try {
        const result = await getResearchJob(jobId);

        if (!active) return;

        setJob(result);
        setError(null);

        const isFinished = ['completed', 'failed', 'cancelled'].includes(
          result.status,
        );

        if (isFinished && interval) {
          clearInterval(interval);
        }
      } catch (err) {
        if (!active) return;

        setError(
          err instanceof Error
            ? err.message
            : 'Unable to retrieve research progress.',
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    setLoading(true);
    fetchJob();

    interval = setInterval(fetchJob, 2000);

    return () => {
      active = false;

      if (interval) {
        clearInterval(interval);
      }
    };
  }, [jobId]);

  return { job, loading, error };
}
