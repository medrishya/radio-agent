'use client';

import {
  Globe,
  Mail,
  Phone,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RadioTower,
  RefreshCw,
  Search,
  X,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';

import type { RadioStation, PaginationMetadata } from '@/types/research';

import type { StationFilters } from '@/hooks/use-stations';

interface StationsTableProps {
  stations: RadioStation[];
  pagination: PaginationMetadata | null;
  loading: boolean;
  error: string | null;
  setOffset: (offset: number) => void;
  refresh: () => Promise<void>;
  filters: StationFilters;
  updateFilters: (updates: Partial<StationFilters>) => void;
  clearFilters: () => void;
}

const inputClass =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100';

function verificationLabel(status: string | null) {
  switch (status) {
    case 'verified_same_domain':
      return 'Same-domain evidence';

    case 'verified_external_evidence':
      return 'External evidence';

    case 'unverified':
      return 'Unverified';

    default:
      return `Not checked`;
  }
}

function VerificationBadge({ status }: { status: string | null }) {
  if (status === 'verified_same_domain') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-1 text-xs font-medium text-green-700">
        <ShieldCheck size={12} />
        Same-domain verified
      </span>
    );
  }

  if (status === 'verified_external_evidence') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700">
        <ShieldCheck size={12} />
        External evidence
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-xs font-medium text-amber-700">
      {verificationLabel(status)}
    </span>
  );
}

export default function StationsTable({
  stations,
  pagination,
  loading,
  error,
  setOffset,
  refresh,
  filters,
  updateFilters,
  clearFilters,
}: StationsTableProps) {
  const currentPage = pagination
    ? Math.floor(pagination.offset / pagination.limit) + 1
    : 1;

  const totalPages = pagination
    ? Math.max(1, Math.ceil(pagination.total / pagination.limit))
    : 1;

  const hasActiveFilters =
    filters.search.trim() !== '' ||
    filters.country.trim() !== '' ||
    filters.city.trim() !== '' ||
    filters.genre.trim() !== '' ||
    filters.language.trim() !== '' ||
    filters.has_email !== null ||
    filters.email_verification !== '' ||
    filters.has_website !== null;

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-5">
        <div>
          <h3 className="font-semibold text-slate-900">Radio Stations</h3>

          <p className="mt-1 text-sm text-slate-500">
            {pagination
              ? `${pagination.total} stations found`
              : 'Browse discovered stations'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => refresh()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="space-y-4 border-b border-slate-100 bg-slate-50/60 px-6 py-5">
        <div className="relative">
          <Search
            size={17}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />

          <input
            type="search"
            value={filters.search}
            onChange={(event) => updateFilters({ search: event.target.value })}
            placeholder="Search station, email, website, phone, location..."
            className={`${inputClass} pl-10`}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            value={filters.country}
            onChange={(event) => updateFilters({ country: event.target.value })}
            placeholder="Country"
            className={inputClass}
          />

          <input
            value={filters.city}
            onChange={(event) => updateFilters({ city: event.target.value })}
            placeholder="City"
            className={inputClass}
          />

          <input
            value={filters.genre}
            onChange={(event) => updateFilters({ genre: event.target.value })}
            placeholder="Genre (e.g. Pop)"
            className={inputClass}
          />

          <input
            value={filters.language}
            onChange={(event) =>
              updateFilters({ language: event.target.value })
            }
            placeholder="Language"
            className={inputClass}
          />

          <select
            value={filters.has_email === null ? '' : String(filters.has_email)}
            onChange={(event) =>
              updateFilters({
                has_email:
                  event.target.value === ''
                    ? null
                    : event.target.value === 'true',
              })
            }
            className={inputClass}
          >
            <option value="">All email availability</option>
            <option value="true">Has email</option>
            <option value="false">No email</option>
          </select>

          <select
            value={filters.email_verification}
            onChange={(event) =>
              updateFilters({
                email_verification: event.target
                  .value as StationFilters['email_verification'],
              })
            }
            className={inputClass}
          >
            <option value="">All verification statuses</option>
            <option value="verified_same_domain">Same-domain evidence</option>
            <option value="verified_external_evidence">
              External evidence
            </option>
            <option value="unverified">Unverified</option>
          </select>

          <select
            value={
              filters.has_website === null ? '' : String(filters.has_website)
            }
            onChange={(event) =>
              updateFilters({
                has_website:
                  event.target.value === ''
                    ? null
                    : event.target.value === 'true',
              })
            }
            className={inputClass}
          >
            <option value="">All website availability</option>
            <option value="true">Has website</option>
            <option value="false">No website</option>
          </select>

          <button
            type="button"
            onClick={clearFilters}
            disabled={!hasActiveFilters}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <X size={15} />
            Clear filters
          </button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="border-b border-red-100 bg-red-50 px-6 py-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1050px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-6 py-4 font-medium">Station</th>
              <th className="px-6 py-4 font-medium">Location</th>
              <th className="px-6 py-4 font-medium">Genres</th>
              <th className="px-6 py-4 font-medium">Contact details</th>
              <th className="px-6 py-4 font-medium">Email evidence</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center">
                  <Loader2
                    size={22}
                    className="mx-auto animate-spin text-indigo-600"
                  />
                  <p className="mt-3 text-sm text-slate-500">
                    Loading stations...
                  </p>
                </td>
              </tr>
            ) : stations.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center">
                  <RadioTower size={26} className="mx-auto text-slate-300" />
                  <p className="mt-3 font-medium text-slate-600">
                    No stations found
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Try adjusting your filters or start a research job.
                  </p>
                </td>
              </tr>
            ) : (
              stations.map((station) => (
                <tr
                  key={station.id}
                  className="align-top transition hover:bg-slate-50"
                >
                  {/* Station */}
                  <td className="px-6 py-5">
                    <p className="font-medium text-slate-900">{station.name}</p>

                    {station.website && (
                      <a
                        href={station.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1 text-xs text-indigo-600 hover:underline"
                      >
                        <Globe size={12} />
                        Website
                        <ExternalLink size={11} />
                      </a>
                    )}

                    {station.description && (
                      <p className="mt-2 max-w-xs text-xs leading-5 text-slate-500">
                        {station.description}
                      </p>
                    )}

                    {station.language && (
                      <p className="mt-2 text-xs text-slate-500">
                        Language: {station.language}
                      </p>
                    )}
                  </td>

                  {/* Location */}
                  <td className="px-6 py-5 text-slate-600">
                    {[station.city, station.country]
                      .filter(Boolean)
                      .join(', ') || '—'}
                  </td>

                  {/* Genres */}
                  <td className="px-6 py-5">
                    <div className="flex max-w-xs flex-wrap gap-1.5">
                      {station.genres?.length > 0 ? (
                        station.genres.map((genre) => (
                          <span
                            key={genre}
                            className="rounded-full bg-indigo-50 px-2 py-1 text-xs text-indigo-700"
                          >
                            {genre}
                          </span>
                        ))
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </div>
                  </td>

                  {/* Contact */}
                  <td className="px-6 py-5">
                    <div className="space-y-2">
                      {station.email ? (
                        <a
                          href={`mailto:${station.email}`}
                          className="flex items-start gap-2 break-all text-indigo-600 hover:underline"
                        >
                          <Mail size={14} className="mt-0.5 shrink-0" />
                          {station.email}
                        </a>
                      ) : (
                        <span className="text-xs text-slate-400">No email</span>
                      )}

                      {station.phone && (
                        <a
                          href={`tel:${station.phone}`}
                          className="flex items-center gap-2 text-xs text-slate-600 hover:text-indigo-600"
                        >
                          <Phone size={13} />
                          {station.phone}
                        </a>
                      )}

                      {station.contact_page_url && (
                        <a
                          href={station.contact_page_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:underline"
                        >
                          Contact page
                          <ExternalLink size={11} />
                        </a>
                      )}
                    </div>
                  </td>

                  {/* Email evidence */}
                  <td className="px-6 py-5">
                    <div className="space-y-2">
                      <VerificationBadge status={station.email_verification} />

                      {station.email_source_url && (
                        <a
                          href={station.email_source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex max-w-[220px] items-start gap-1 break-all text-xs text-indigo-600 hover:underline"
                        >
                          <ExternalLink size={12} className="mt-0.5 shrink-0" />
                          Email source
                        </a>
                      )}

                      {station.email_candidates?.length > 0 && (
                        <details className="text-xs">
                          <summary className="cursor-pointer text-slate-600 hover:text-indigo-600">
                            {station.email_candidates.length} email evidence
                            record(s)
                          </summary>

                          <div className="mt-2 space-y-2 rounded-lg bg-slate-50 p-3">
                            {station.email_candidates.map(
                              (candidate, index) => (
                                <div
                                  key={`${candidate.email}-${candidate.source_url}-${index}`}
                                  className="space-y-1 border-b border-slate-200 pb-2 last:border-0 last:pb-0"
                                >
                                  <p className="break-all font-medium text-slate-700">
                                    {candidate.email}
                                  </p>

                                  {candidate.source_url && (
                                    <a
                                      href={candidate.source_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="break-all text-indigo-600 hover:underline"
                                    >
                                      Evidence source
                                    </a>
                                  )}

                                  {candidate.snippet && (
                                    <p className="text-slate-500">
                                      {candidate.snippet}
                                    </p>
                                  )}

                                  <p className="text-slate-500">
                                    Role score: {candidate.role_score}
                                    {' · '}
                                    {candidate.same_domain
                                      ? 'Same domain'
                                      : 'External domain'}
                                  </p>
                                </div>
                              ),
                            )}
                          </div>
                        </details>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {pagination && pagination.total > 0 && (
        <div className="flex items-center justify-between border-t border-slate-100 px-6 py-4">
          <p className="text-xs text-slate-500">
            Page {currentPage} of {totalPages}
            <span className="ml-2">({pagination.total} results)</span>
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading || pagination.offset === 0}
              onClick={() =>
                setOffset(Math.max(0, pagination.offset - pagination.limit))
              }
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Previous page"
            >
              <ChevronLeft size={17} />
            </button>

            <button
              type="button"
              disabled={loading || !pagination.has_next}
              onClick={() => setOffset(pagination.offset + pagination.limit)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Next page"
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
