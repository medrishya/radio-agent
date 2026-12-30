'use client';

import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  RotateCcw,
  XCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

import { retryFailure } from '@/lib/failures-api';

import type {
  FailureStatus,
  ResearchFailure,
  PaginationMetadata,
} from '@/types/research';

interface FailuresTableProps {
  failures: ResearchFailure[];
  pagination: PaginationMetadata | null;
  loading: boolean;
  error: string | null;
  status: FailureStatus | undefined;
  setStatus: (status: FailureStatus | undefined) => void;
  setOffset: (offset: number) => void;
  refresh: () => Promise<void>;
}

const statusConfig = {
  failed: {
    label: 'Failed',
    icon: XCircle,
    className: 'bg-red-50 text-red-700',
  },
  retrying: {
    label: 'Retrying',
    icon: Clock,
    className: 'bg-amber-50 text-amber-700',
  },
  resolved: {
    label: 'Resolved',
    icon: CheckCircle2,
    className: 'bg-emerald-50 text-emerald-700',
  },
};

export default function FailuresTable({
  failures,
  pagination,
  loading,
  error,
  status,
  setStatus,
  setOffset,
  refresh,
}: FailuresTableProps) {
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);
  const [retryMessage, setRetryMessage] = useState<string | null>(null);

  const currentPage = pagination
    ? Math.floor(pagination.offset / pagination.limit) + 1
    : 1;

  const totalPages = pagination
    ? Math.max(1, Math.ceil(pagination.total / pagination.limit))
    : 1;

  async function handleRetry(failureId: string) {
    setRetryingId(failureId);
    setRetryError(null);
    setRetryMessage(null);

    try {
      const result = await retryFailure(failureId);
      setRetryMessage(result.message);
      await refresh();
    } catch (err) {
      setRetryError(
        err instanceof Error ? err.message : 'Unable to queue station retry.',
      );
    } finally {
      setRetryingId(null);
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-5">
        <div>
          <h3 className="font-semibold text-slate-900">Research Failures</h3>
          <p className="mt-1 text-sm text-slate-500">
            {pagination
              ? `${pagination.total} failure records`
              : 'Review unsuccessful station research attempts'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => refresh()}
          disabled={loading}
          className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-6 py-4">
        <span className="mr-2 text-sm font-medium text-slate-500">Filter:</span>

        {[
          { label: 'All', value: undefined },
          { label: 'Failed', value: 'failed' },
          { label: 'Retrying', value: 'retrying' },
          { label: 'Resolved', value: 'resolved' },
        ].map((filter) => (
          <button
            key={filter.label}
            type="button"
            onClick={() => setStatus(filter.value as FailureStatus | undefined)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              status === filter.value
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {filter.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="m-4 flex items-center gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle size={17} />
          {error}
        </div>
      )}

      {retryError && (
        <div className="m-4 flex items-center gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle size={17} />
          {retryError}
        </div>
      )}

      {retryMessage && (
        <div className="m-4 flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
          <CheckCircle2 size={17} />
          {retryMessage}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-6 py-4 font-semibold">Station</th>
              <th className="px-6 py-4 font-semibold">Error</th>
              <th className="px-6 py-4 font-semibold">Retries</th>
              <th className="px-6 py-4 font-semibold">Status</th>
              <th className="px-6 py-4 font-semibold">Last Updated</th>
              <th className="px-6 py-4 text-right font-semibold">Action</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-6 py-12 text-center text-slate-500"
                >
                  <Loader2 size={20} className="mx-auto mb-2 animate-spin" />
                  Loading failures...
                </td>
              </tr>
            ) : failures.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-6 py-12 text-center">
                  <CheckCircle2
                    size={24}
                    className="mx-auto mb-2 text-emerald-500"
                  />
                  <p className="font-medium text-slate-700">
                    No failures found
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    There are no records matching this filter.
                  </p>
                </td>
              </tr>
            ) : (
              failures.map((failure) => {
                const config = statusConfig[failure.status];
                const StatusIcon = config.icon;
                const isRetrying = retryingId === failure.id;

                return (
                  <tr key={failure.id} className="align-top hover:bg-slate-50">
                    <td className="px-6 py-4">
                      <p className="font-medium text-slate-900">
                        {failure.station_name}
                      </p>
                      {failure.website && (
                        <a
                          href={failure.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 block max-w-48 truncate text-xs text-indigo-600 hover:underline"
                        >
                          {failure.website}
                        </a>
                      )}
                    </td>

                    <td className="max-w-xs px-6 py-4">
                      <p className="line-clamp-3 text-slate-600">
                        {failure.error_message}
                      </p>
                    </td>

                    <td className="px-6 py-4 text-slate-600">
                      {failure.retry_count}
                    </td>

                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${config.className}`}
                      >
                        <StatusIcon size={13} />
                        {config.label}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-6 py-4 text-xs text-slate-500">
                      {new Date(failure.updated_at).toLocaleString()}
                    </td>

                    <td className="px-6 py-4 text-right">
                      {failure.status === 'failed' ? (
                        <button
                          type="button"
                          onClick={() => handleRetry(failure.id)}
                          disabled={retryingId !== null || loading}
                          className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 px-3 py-2 text-xs font-medium text-indigo-700 transition hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {isRetrying ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <RotateCcw size={14} />
                          )}
                          {isRetrying ? 'Queueing...' : 'Retry'}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {pagination && pagination.total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-6 py-4">
          <p className="text-sm text-slate-500">
            Page {currentPage} of {totalPages}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading || pagination.offset === 0}
              onClick={() =>
                setOffset(Math.max(0, pagination.offset - pagination.limit))
              }
              className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={16} />
              Previous
            </button>

            <button
              type="button"
              disabled={loading || !pagination.has_next}
              onClick={() => setOffset(pagination.offset + pagination.limit)}
              className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
