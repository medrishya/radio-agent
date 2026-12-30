'use client';

import { useCallback, useEffect, useState } from 'react';

import { getResearchJobs } from '@/lib/research-api';
import { getStations } from '@/lib/stations-api';
import { getFailures } from '@/lib/failures-api';

interface DashboardStats {
  totalStations: number;
  totalJobs: number;
  successfulLeads: number;
  failedResearch: number;
}

const initialStats: DashboardStats = {
  totalStations: 0,
  totalJobs: 0,
  successfulLeads: 0,
  failedResearch: 0,
};

export function useDashboardStats() {
  const [stats, setStats] = useState<DashboardStats>(initialStats);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = useCallback(async () => {
    try {
      const [stations, failures, jobs] = await Promise.all([
        getStations({ limit: 1 }),
        getFailures({ limit: 1 }),
        getResearchJobs(10, 0),
      ]);

      setStats({
        totalStations: stations.pagination.total,
        totalJobs: jobs.pagination.total,
        failedResearch: failures.pagination.total,
        successfulLeads: jobs.items.reduce(
          (total, job) => total + job.completed_stations,
          0,
        ),
      });

      setError(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load dashboard statistics.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let requestInProgress = false;

    const refresh = async () => {
      if (!active || requestInProgress) return;

      requestInProgress = true;

      try {
        await fetchStats();
      } finally {
        requestInProgress = false;
      }
    };

    refresh();

    const interval = setInterval(() => {
      if (active) refresh();
    }, 15000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [fetchStats]);

  return { stats, loading, error, refresh: fetchStats };
}
