'use client';

import { useState, FormEvent } from 'react';
import { Search, Loader2, AlertCircle, XCircle } from 'lucide-react';

import { startResearch, cancelResearch } from '@/lib/research-api';

import { useResearchJob } from '@/hooks/use-research-job';
import { useResearchEvents } from '@/hooks/use-research-events';

import ResearchProgress from './research-progress';

export default function ResearchForm() {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelMessage, setCancelMessage] = useState<string | null>(null);

  const {
    job,
    loading: fetchingJob,
    error: progressError,
  } = useResearchJob(jobId);

  const {
    progress: liveProgress,
    events,
    connected,
    error: streamError,
  } = useResearchEvents(jobId);

  const currentStatus =
    liveProgress?.job_id === jobId ? liveProgress.status : job?.status;

  const canCancel = currentStatus === 'pending' || currentStatus === 'running';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!query.trim()) return;

    setLoading(true);
    setError(null);
    setCancelError(null);
    setCancelMessage(null);
    setJobId(null);

    try {
      const result = await startResearch({ query: query.trim() });
      setJobId(result.id);
      setQuery('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to start research.',
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleCancel() {
    if (!jobId || !canCancel || cancelling) return;

    setCancelling(true);
    setCancelError(null);
    setCancelMessage(null);

    try {
      await cancelResearch(jobId);
      setCancelMessage(
        'Cancellation requested. Waiting for the worker to stop.',
      );
    } catch (err) {
      setCancelError(
        err instanceof Error ? err.message : 'Failed to cancel research.',
      );
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="research-query"
              className="mb-2 block text-sm font-medium text-slate-700"
            >
              Research query
            </label>

            <textarea
              id="research-query"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Example: Find independent alternative and pop radio stations in the United Kingdom that accept submissions from independent artists."
              rows={4}
              minLength={3}
              maxLength={2000}
              required
              disabled={loading}
              className="w-full rounded-lg border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50"
            />

            <p className="mt-1 text-xs text-slate-400">
              {query.length}/2000 characters
            </p>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              <AlertCircle size={17} />
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || query.trim().length < 3}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <Search size={17} />
            )}
            {loading ? 'Starting research...' : 'Start Research'}
          </button>
        </form>
      </div>

      {jobId && (
        <div className="space-y-4">
          {job ? (
            <ResearchProgress
              job={job}
              liveProgress={liveProgress}
              streamConnected={connected}
            />
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500">
              Retrieving research progress...
            </div>
          )}

          {canCancel && (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleCancel}
                disabled={cancelling}
                className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2.5 text-sm font-medium text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {cancelling ? (
                  <Loader2 size={17} className="animate-spin" />
                ) : (
                  <XCircle size={17} />
                )}
                {cancelling ? 'Cancelling...' : 'Cancel Research'}
              </button>
            </div>
          )}

          {cancelMessage && (
            <p className="text-sm text-emerald-700">{cancelMessage}</p>
          )}

          {cancelError && (
            <p className="text-sm text-red-600">
              Unable to cancel research: {cancelError}
            </p>
          )}

          {progressError && (
            <p className="text-sm text-red-600">
              Unable to refresh research progress: {progressError}
            </p>
          )}

          {streamError && (
            <p className="text-sm text-amber-700">
              Live updates unavailable: {streamError}. Polling remains active.
            </p>
          )}

          {events.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="font-semibold text-slate-900">
                Research Activity
              </h3>

              <div className="mt-4 max-h-80 space-y-3 overflow-y-auto">
                {events.map((item) => (
                  <div
                    key={item.sequence_id}
                    className="border-l-2 border-indigo-200 py-1 pl-4"
                  >
                    <p className="text-sm text-slate-700">{item.message}</p>

                    <div className="mt-1 flex flex-wrap gap-2 text-xs text-slate-400">
                      {item.station_name && <span>{item.station_name}</span>}

                      {item.created_at && (
                        <span>
                          {new Date(item.created_at).toLocaleTimeString()}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
