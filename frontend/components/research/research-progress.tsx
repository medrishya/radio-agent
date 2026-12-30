'use client';

import {
  CheckCircle,
  Clock,
  Loader2,
  XCircle,
  Wifi,
  WifiOff,
} from 'lucide-react';

import type { ResearchJob, ResearchProgressEvent } from '@/types/research';

interface ResearchProgressProps {
  job: ResearchJob;
  liveProgress?: ResearchProgressEvent | null;
  streamConnected?: boolean;
}

export default function ResearchProgress({
  job,
  liveProgress,
  streamConnected = false,
}: ResearchProgressProps) {
  const current =
    liveProgress?.job_id === job.id ? { ...job, ...liveProgress } : job;

  const progress =
    current.total_stations > 0
      ? Math.min(
          100,
          Math.round(
            (current.processed_stations / current.total_stations) * 100,
          ),
        )
      : 0;

  const statusConfig = {
    pending: {
      label: 'Pending',
      icon: Clock,
      color: 'text-amber-600 bg-amber-50',
    },
    running: {
      label: 'Running',
      icon: Loader2,
      color: 'text-indigo-600 bg-indigo-50',
    },
    completed: {
      label: 'Completed',
      icon: CheckCircle,
      color: 'text-emerald-600 bg-emerald-50',
    },
    failed: {
      label: 'Failed',
      icon: XCircle,
      color: 'text-red-600 bg-red-50',
    },
    cancelled: {
      label: 'Cancelled',
      icon: XCircle,
      color: 'text-slate-600 bg-slate-100',
    },
    cancelling: {
      label: 'Cancelling',
      icon: Clock,
      color: 'text-amber-600 bg-amber-50',
    },
  };

  const status = statusConfig[current.status];
  const StatusIcon = status.icon;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-slate-900">Research Progress</h3>
          <p className="mt-1 text-sm text-slate-500">{current.query}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium ${status.color}`}
          >
            <StatusIcon
              size={14}
              className={current.status === 'running' ? 'animate-spin' : ''}
            />
            {status.label}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs ${
              streamConnected
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-slate-100 text-slate-500'
            }`}
          >
            {streamConnected ? <Wifi size={13} /> : <WifiOff size={13} />}
            {streamConnected ? 'Live' : 'Polling'}
          </span>
        </div>
      </div>

      <div className="mt-6">
        <div className="mb-2 flex justify-between text-sm">
          <span className="text-slate-500">Overall progress</span>
          <span className="font-semibold text-slate-900">{progress}%</span>
        </div>

        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-indigo-600 transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div>
          <p className="text-xs text-slate-500">Total</p>
          <p className="mt-1 text-xl font-semibold text-slate-900">
            {current.total_stations}
          </p>
        </div>

        <div>
          <p className="text-xs text-slate-500">Processed</p>
          <p className="mt-1 text-xl font-semibold text-indigo-600">
            {current.processed_stations}
          </p>
        </div>

        <div>
          <p className="text-xs text-slate-500">Successful</p>
          <p className="mt-1 text-xl font-semibold text-emerald-600">
            {current.completed_stations}
          </p>
        </div>

        <div>
          <p className="text-xs text-slate-500">Failed</p>
          <p className="mt-1 text-xl font-semibold text-red-600">
            {current.failed_stations}
          </p>
        </div>
      </div>
    </div>
  );
}
