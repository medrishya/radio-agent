'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  Loader2,
  AlertCircle,
  CheckCircle2,
  X,
} from 'lucide-react';

import DashboardShell from '@/components/layout/dashboard-shell';
import { downloadExport } from '@/lib/export-api';
import type { ExportType, ExportFilters } from '@/lib/export-api';
import { getStations } from '@/lib/stations-api';

function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

export default function ExportsPage() {
  const [loading, setLoading] = useState<ExportType | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [countries, setCountries] = useState<string[]>([]);
  const [countriesLoading, setCountriesLoading] = useState(true);
  const [countryError, setCountryError] = useState<string | null>(null);

  const [country, setCountry] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const loadCountries = useCallback(async () => {
    setCountriesLoading(true);
    setCountryError(null);

    try {
      const uniqueCountries = new Set<string>();
      const limit = 100;
      let offset = 0;
      let total = 0;

      do {
        const response = await getStations({ limit, offset });

        for (const station of response.items) {
          const value = station.country?.trim();

          if (value) {
            uniqueCountries.add(value);
          }
        }

        total = response.pagination.total;
        offset += response.items.length;

        if (response.items.length === 0) {
          break;
        }
      } while (offset < total);

      setCountries(
        Array.from(uniqueCountries).sort((a, b) => a.localeCompare(b)),
      );
    } catch (err) {
      setCountryError(
        err instanceof Error
          ? err.message
          : 'Unable to load available countries.',
      );
    } finally {
      setCountriesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCountries();
  }, [loadCountries]);

  async function handleDownload(type: ExportType) {
    setLoading(type);
    setError(null);
    setSuccess(null);

    const filters: ExportFilters = {
      country: country || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
    };

    try {
      await downloadExport(type, undefined, filters);

      setSuccess(
        type === 'leads'
          ? 'Radio leads CSV downloaded successfully.'
          : 'Radio failures CSV downloaded successfully.',
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to download export.',
      );
    } finally {
      setLoading(null);
    }
  }

  function applyDateRange(days: number) {
    const today = new Date();
    const start = new Date(today);

    start.setDate(today.getDate() - (days - 1));

    setStartDate(formatLocalDate(start));
    setEndDate(formatLocalDate(today));
  }

  function clearFilters() {
    setCountry('');
    setStartDate('');
    setEndDate('');
    setError(null);
    setSuccess(null);
  }

  const hasFilters = Boolean(country || startDate || endDate);
  const invalidDateRange = Boolean(startDate && endDate && startDate > endDate);

  const exports = [
    {
      type: 'leads' as const,
      title: 'Radio Leads',
      description:
        'Export discovered radio stations, contact details, genres, locations, and research metadata.',
      filename: 'radio_leads.csv',
    },
    {
      type: 'failures' as const,
      title: 'Research Failures',
      description:
        'Export failed station research records, including country, error messages, and retry information.',
      filename: 'radio_failures.csv',
    },
  ];

  return (
    <DashboardShell
      title="Exports"
      description="Download your research data as CSV files."
    >
      <div className="max-w-4xl space-y-6">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">
            Download Research Data
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Export your collected data for spreadsheets, reporting, or further
            analysis.
          </p>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-lg bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={18} />
            {error}
          </div>
        )}

        {success && (
          <div className="flex items-center gap-2 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-700">
            <CheckCircle2 size={18} />
            {success}
          </div>
        )}

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-slate-900">Export Filters</h3>
              <p className="mt-1 text-sm text-slate-500">
                These filters apply to both Radio Leads and Research Failures.
              </p>
            </div>

            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900"
              >
                <X size={15} />
                Clear filters
              </button>
            )}
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="country-filter"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                Country
              </label>

              <select
                id="country-filter"
                value={country}
                onChange={(event) => setCountry(event.target.value)}
                disabled={countriesLoading}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:opacity-60"
              >
                <option value="">
                  {countriesLoading ? 'Loading countries...' : 'All countries'}
                </option>

                {countries.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>

              {countryError && (
                <p className="mt-1 text-xs text-red-600">{countryError}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="start-date"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                Created from
              </label>

              <input
                id="start-date"
                type="date"
                value={startDate}
                max={endDate || undefined}
                onChange={(event) => setStartDate(event.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            <div>
              <label
                htmlFor="end-date"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                Created until
              </label>

              <input
                id="end-date"
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(event) => setEndDate(event.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs font-medium text-slate-500">
              Quick ranges:
            </span>

            {[7, 30, 90].map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => applyDateRange(days)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
              >
                Last {days} days
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                const today = formatLocalDate(new Date());
                setStartDate(today);
                setEndDate(today);
              }}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
            >
              Today
            </button>
          </div>

          {invalidDateRange && (
            <p className="mt-3 text-sm text-red-600">
              Start date cannot be later than end date.
            </p>
          )}

          {hasFilters && (
            <p className="mt-4 text-xs text-slate-500">
              Radio Leads are filtered by station discovery date. Research
              Failures are filtered by the date the failure was recorded.
            </p>
          )}
        </section>

        <div className="grid gap-5 md:grid-cols-2">
          {exports.map((item) => {
            const isLoading = loading === item.type;
            const anotherLoading = loading !== null && !isLoading;

            return (
              <div
                key={item.type}
                className="rounded-xl border border-slate-200 bg-white p-6"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <FileSpreadsheet size={24} />
                </div>

                <h4 className="mt-5 font-semibold text-slate-900">
                  {item.title}
                </h4>

                <p className="mt-2 min-h-16 text-sm leading-6 text-slate-500">
                  {item.description}
                </p>

                <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <span className="truncate text-xs text-slate-400">
                    {item.filename}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleDownload(item.type)}
                    disabled={
                      loading !== null || invalidDateRange || countriesLoading
                    }
                    className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isLoading ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <Download size={16} />
                    )}

                    {isLoading
                      ? 'Downloading...'
                      : anotherLoading
                        ? 'Please wait'
                        : 'Download'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h4 className="text-sm font-semibold text-slate-900">
            Export information
          </h4>

          <ul className="mt-3 space-y-2 text-sm text-slate-500">
            <li>• Files are generated directly by the backend.</li>
            <li>• Exports include all jobs when no job filter is provided.</li>
            <li>
              • Lead date filters use the station&apos;s original discovery
              date.
            </li>
            <li>
              • Failure date filters use the date the failure was recorded.
            </li>
            <li>
              • Failure exports include both failed and resolved research
              records.
            </li>
            <li>
              • Historical failures without a country remain available when no
              country filter is selected.
            </li>
            <li>
              • CSV values are protected against spreadsheet formula injection
              by the backend.
            </li>
          </ul>
        </div>
      </div>
    </DashboardShell>
  );
}
