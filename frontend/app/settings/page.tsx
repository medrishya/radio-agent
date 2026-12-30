'use client';

import { useState } from 'react';
import {
  Settings,
  Server,
  Clock,
  Database,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

import DashboardShell from '@/components/layout/dashboard-shell';

export default function SettingsPage() {
  const [pollingInterval, setPollingInterval] = useState('2');
  const [pageSize, setPageSize] = useState('20');

  const apiUrl = process.env.NEXT_PUBLIC_API_BASE_URL || 'Not configured';

  return (
    <DashboardShell
      title="Settings"
      description="Configure your research dashboard preferences."
    >
      <div className="max-w-3xl space-y-6">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">
            Application Settings
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            View your application configuration and dashboard preferences.
          </p>
        </div>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-3">
            <Server className="text-indigo-600" size={21} />
            <h4 className="font-semibold text-slate-900">Backend Connection</h4>
          </div>

          <div className="mt-5 space-y-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                API Base URL
              </p>
              <p className="mt-1 break-all text-sm text-slate-700">{apiUrl}</p>
            </div>

            <div className="flex items-center gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
              <CheckCircle2 size={17} className="text-emerald-600" />
              API connectivity is monitored automatically in the navigation bar.
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-3">
            <Clock className="text-indigo-600" size={21} />
            <h4 className="font-semibold text-slate-900">
              Dashboard Preferences
            </h4>
          </div>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <label className="block">
              <span className="text-sm font-medium text-slate-700">
                Research progress polling
              </span>
              <select
                value={pollingInterval}
                onChange={(event) => setPollingInterval(event.target.value)}
                className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
              >
                <option value="2">Every 2 seconds</option>
                <option value="5">Every 5 seconds</option>
                <option value="10">Every 10 seconds</option>
              </select>
              <span className="mt-1 block text-xs text-slate-400">
                Preference preview only; polling is not configurable yet.
              </span>
            </label>

            <label className="block">
              <span className="text-sm font-medium text-slate-700">
                Default table page size
              </span>
              <select
                value={pageSize}
                onChange={(event) => setPageSize(event.target.value)}
                className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
              >
                <option value="10">10 records</option>
                <option value="20">20 records</option>
                <option value="50">50 records</option>
                <option value="100">100 records</option>
              </select>
              <span className="mt-1 block text-xs text-slate-400">
                Preference preview only; tables currently use their configured
                defaults.
              </span>
            </label>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-3">
            <Database className="text-indigo-600" size={21} />
            <h4 className="font-semibold text-slate-900">
              Data & Infrastructure
            </h4>
          </div>

          <div className="mt-4 space-y-3 text-sm text-slate-600">
            <div className="flex items-center justify-between">
              <span>Database</span>
              <span className="font-medium">PostgreSQL</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Background processing</span>
              <span className="font-medium">Celery + Redis</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Research agent</span>
              <span className="font-medium">LangChain + OpenRouter</span>
            </div>
          </div>
        </section>

        <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-4 text-sm text-amber-800">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <p>
            Settings are currently local UI preferences and are not saved
            between page reloads. Persistent user preferences can be added when
            authentication and user settings are implemented.
          </p>
        </div>
      </div>
    </DashboardShell>
  );
}
