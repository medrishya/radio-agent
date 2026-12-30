'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';

import { getResearchJobs } from '@/lib/research-api';
import type { ResearchJob } from '@/types/research';

const statusStyles: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-700',
  running: 'bg-indigo-50 text-indigo-700',
  cancelling: 'bg-orange-50 text-orange-700',
  completed: 'bg-emerald-50 text-emerald-700',
  failed: 'bg-red-50 text-red-700',
  cancelled: 'bg-slate-100 text-slate-600',
};

export default function RecentActivity() {
  const [jobs, setJobs] = useState<ResearchJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mountedRef = useRef(false);
  const inFlightRef = useRef(false);

  const fetchJobs = useCallback(async () => {
    if (!mountedRef.current || inFlightRef.current) return;

    inFlightRef.current = true;
    setRefreshing(true);

    try {
      const result = await getResearchJobs(10, 0);

      if (mountedRef.current) {
        setJobs(result.items);
        setError(null);
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load recent research activity.',
        );
      }
    } finally {
      inFlightRef.current = false;

      if (mountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    fetchJobs();

    const interval = setInterval(fetchJobs, 15000);

    return () => {
      mountedRef.current = false;
      clearInterval(interval);
    };
  }, [fetchJobs]);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
        <div>
          <h3 className="font-semibold text-slate-900">Recent Research</h3>
          <p className="mt-1 text-sm text-slate-500">
            Your latest research activity
          </p>
        </div>

        <button
          type="button"
          onClick={fetchJobs}
          disabled={refreshing}
          aria-label="Refresh research activity"
          className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
        >
          <RefreshCw size={18} className={refreshing ? 'animate-spin' : ''} />
        </button>
      </div>

      {error && (
        <div className="border-b border-red-100 bg-red-50 px-6 py-3 text-sm text-red-600">
          {error}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-6 py-3 font-medium">Search Query</th>
              <th className="px-6 py-3 font-medium">Status</th>
              <th className="px-6 py-3 font-medium">Stations</th>
              <th className="px-6 py-3 font-medium">Created</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td
                  colSpan={4}
                  className="px-6 py-12 text-center text-slate-400"
                >
                  Loading research activity...
                </td>
              </tr>
            ) : jobs.length === 0 ? (
              <tr>
                <td
                  colSpan={4}
                  className="px-6 py-12 text-center text-slate-400"
                >
                  {error
                    ? 'Unable to display research activity.'
                    : 'No research activity to display yet.'}
                </td>
              </tr>
            ) : (
              jobs.map((job) => (
                <tr key={job.id} className="transition hover:bg-slate-50">
                  <td className="max-w-sm px-6 py-4">
                    <p className="truncate font-medium text-slate-800">
                      {job.query}
                    </p>
                  </td>

                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium capitalize ${
                        statusStyles[job.status] ??
                        'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {job.status}
                    </span>
                  </td>

                  <td className="whitespace-nowrap px-6 py-4 text-slate-600">
                    {job.completed_stations} / {job.total_stations}
                  </td>

                  <td className="whitespace-nowrap px-6 py-4 text-slate-500">
                    {new Date(job.created_at).toLocaleString()}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
