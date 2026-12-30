'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Globe,
  Loader2,
  Mail,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';

import { addCampaignRecipients } from '@/lib/campaigns-api';
import { getStations } from '@/lib/stations-api';

import type { RadioStation, EmailVerificationStatus } from '@/types/research';

interface CampaignRecipientPickerProps {
  campaignId: string;
  onRecipientsAdded: () => Promise<void>;
}

const PAGE_SIZE = 20;

interface StationFilters {
  country: string;
  city: string;
  genre: string;
  language: string;
  has_email: boolean | null;
  email_verification: EmailVerificationStatus | '';
  has_website: boolean | null;
}

const INITIAL_FILTERS: StationFilters = {
  country: '',
  city: '',
  genre: '',
  language: '',
  has_email: null,
  email_verification: '',
  has_website: null,
};

function VerificationBadge({
  status,
}: {
  status: EmailVerificationStatus | null;
}) {
  switch (status) {
    case 'verified_same_domain':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
          <ShieldCheck size={13} />
          Same-domain evidence
        </span>
      );

    case 'verified_external_evidence':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
          <ShieldCheck size={13} />
          External evidence
        </span>
      );

    case 'unverified':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
          <AlertCircle size={13} />
          Unverified
        </span>
      );

    default:
      return (
        <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
          Not checked
        </span>
      );
  }
}

function VerificationDescription({
  status,
}: {
  status: EmailVerificationStatus | null;
}) {
  switch (status) {
    case 'verified_same_domain':
      return 'The email was found in evidence associated with the station website domain.';

    case 'verified_external_evidence':
      return 'The email was found in supporting external source evidence.';

    case 'unverified':
      return 'An email address is available, but supporting evidence has not been established.';

    default:
      return 'No email verification evidence is currently recorded.';
  }
}

export default function CampaignRecipientPicker({
  campaignId,
  onRecipientsAdded,
}: CampaignRecipientPickerProps) {
  const [stations, setStations] = useState<RadioStation[]>([]);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');

  const [filters, setFilters] = useState<StationFilters>(INITIAL_FILTERS);

  const [offset, setOffset] = useState(0);
  const [total, setTotal] = useState(0);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const updateFilters = (updates: Partial<StationFilters>) => {
    setFilters((previous) => ({
      ...previous,
      ...updates,
    }));

    setOffset(0);
    setSuccess(null);
  };

  const clearFilters = () => {
    setFilters(INITIAL_FILTERS);
    setSearchInput('');
    setSearch('');
    setOffset(0);
    setSuccess(null);
  };

  const hasActiveFilters =
    search.trim() !== '' ||
    filters.country.trim() !== '' ||
    filters.city.trim() !== '' ||
    filters.genre.trim() !== '' ||
    filters.language.trim() !== '' ||
    filters.has_email !== null ||
    filters.email_verification !== '' ||
    filters.has_website !== null;

  const loadStations = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await getStations({
        search: search || undefined,
        country: filters.country.trim() || undefined,
        city: filters.city.trim() || undefined,
        genre: filters.genre.trim() || undefined,
        language: filters.language.trim() || undefined,
        has_email: filters.has_email ?? undefined,
        email_verification: filters.email_verification || undefined,
        has_website: filters.has_website ?? undefined,
        limit: PAGE_SIZE,
        offset,
      });

      setStations(response.items);
      setTotal(response.pagination.total);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load radio stations.',
      );
    } finally {
      setLoading(false);
    }
  }, [search, filters, offset]);

  useEffect(() => {
    void loadStations();
  }, [loadStations]);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOffset(0);
    setSearch(searchInput.trim());
    setSuccess(null);
  }

  function toggleStation(stationId: string) {
    setSelectedIds((previous) => {
      const next = new Set(previous);

      if (next.has(stationId)) {
        next.delete(stationId);
      } else {
        next.add(stationId);
      }

      return next;
    });

    setSuccess(null);
  }

  const selectableStations = stations.filter((station) =>
    Boolean(station.email?.trim()),
  );

  const allCurrentPageSelected =
    selectableStations.length > 0 &&
    selectableStations.every((station) => selectedIds.has(station.id));

  function toggleCurrentPage() {
    const allSelected = allCurrentPageSelected;

    setSelectedIds((previous) => {
      const next = new Set(previous);

      for (const station of selectableStations) {
        if (allSelected) {
          next.delete(station.id);
        } else {
          next.add(station.id);
        }
      }

      return next;
    });

    setSuccess(null);
  }

  async function handleAddRecipients() {
    if (selectedIds.size === 0 || adding) return;

    setAdding(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await addCampaignRecipients(
        campaignId,
        Array.from(selectedIds),
      );

      setSelectedIds(new Set());

      setSuccess(
        `Successfully processed ${response.added + response.skipped} selected stations: ${response.added} added and ${response.skipped} skipped.`,
      );

      await onRecipientsAdded();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to add campaign recipients.',
      );
    } finally {
      setAdding(false);
    }
  }

  const start = total === 0 ? 0 : offset + 1;
  const end = Math.min(offset + PAGE_SIZE, total);

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-6">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">
            Select Radio Stations
          </h3>

          <p className="mt-1 text-sm text-slate-500">
            Filter stations, review email evidence, and choose campaign
            recipients.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg bg-indigo-50 px-3 py-2 text-sm font-medium text-indigo-700">
          <Users size={17} />
          {selectedIds.size} selected
        </div>
      </div>

      {/* Search */}
      <form
        onSubmit={handleSearch}
        className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50 p-5 sm:flex-row"
      >
        <div className="relative flex-1">
          <Search
            size={17}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />

          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search name, email, website, phone, or location..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          <Search size={16} />
          Search
        </button>
      </form>

      {/* Filters */}
      <div className="space-y-3 border-b border-slate-200 bg-white p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            value={filters.country}
            onChange={(event) => updateFilters({ country: event.target.value })}
            placeholder="Country"
            className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
          />

          <input
            value={filters.city}
            onChange={(event) => updateFilters({ city: event.target.value })}
            placeholder="City"
            className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
          />

          <input
            value={filters.genre}
            onChange={(event) => updateFilters({ genre: event.target.value })}
            placeholder="Genre (e.g. Rock)"
            className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
          />

          <input
            value={filters.language}
            onChange={(event) =>
              updateFilters({ language: event.target.value })
            }
            placeholder="Language"
            className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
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
            className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
          >
            <option value="">All email availability</option>
            <option value="true">Has email</option>
            <option value="false">No email</option>
          </select>

          <select
            value={filters.email_verification}
            onChange={(event) =>
              updateFilters({
                email_verification: event.target.value as
                  | EmailVerificationStatus
                  | '',
              })
            }
            className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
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
            className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
          >
            <option value="">All website availability</option>
            <option value="true">Has website</option>
            <option value="false">No website</option>
          </select>

          <button
            type="button"
            onClick={clearFilters}
            disabled={!hasActiveFilters}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <X size={15} />
            Clear filters
          </button>
        </div>
      </div>

      {/* Error and success messages */}
      {error && (
        <div className="m-5 flex items-start gap-2 rounded-lg bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {success && (
        <div className="m-5 flex items-start gap-2 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-700">
          <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
          <p>{success}</p>
        </div>
      )}

      {/* Station results */}
      {loading ? (
        <div className="flex min-h-48 items-center justify-center gap-3 text-sm text-slate-500">
          <Loader2 size={22} className="animate-spin text-indigo-600" />
          Loading stations...
        </div>
      ) : stations.length === 0 ? (
        <div className="flex min-h-48 flex-col items-center justify-center gap-2 text-slate-500">
          <Users size={28} />
          <p className="text-sm">No radio stations found.</p>
          <p className="text-xs">Try adjusting your search or filters.</p>
        </div>
      ) : (
        <>
          {/* Select page */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-600">
              <input
                type="checkbox"
                checked={allCurrentPageSelected}
                onChange={toggleCurrentPage}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Select all stations with email on this page
            </label>

            <span className="text-xs text-slate-500">
              {total} stations found · {selectableStations.length} selectable on
              this page
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {stations.map((station) => {
              const hasEmail = Boolean(station.email?.trim());
              const selected = selectedIds.has(station.id);

              return (
                <div
                  key={station.id}
                  className={`px-5 py-5 transition ${
                    hasEmail ? 'hover:bg-slate-50' : 'bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={selected}
                      disabled={!hasEmail || adding}
                      onChange={() => toggleStation(station.id)}
                      className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:cursor-not-allowed"
                    />

                    <div className="min-w-0 flex-1">
                      {/* Station identity */}
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-slate-900">
                          {station.name}
                        </p>

                        {!hasEmail && (
                          <span className="rounded-full bg-slate-200 px-2 py-1 text-xs text-slate-600">
                            No email
                          </span>
                        )}
                      </div>

                      {/* Contact details */}
                      <div className="mt-2 space-y-2">
                        {station.email ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <a
                              href={`mailto:${station.email}`}
                              className="inline-flex items-center gap-2 break-all text-sm font-medium text-indigo-600 hover:underline"
                            >
                              <Mail size={14} />
                              {station.email}
                            </a>

                            <VerificationBadge
                              status={station.email_verification}
                            />
                          </div>
                        ) : (
                          <p className="text-sm text-slate-400">
                            No email address available
                          </p>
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
                      </div>

                      {/* Location and station metadata */}
                      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                        {(station.city || station.country) && (
                          <span>
                            {[station.city, station.country]
                              .filter(Boolean)
                              .join(', ')}
                          </span>
                        )}

                        {station.language && (
                          <span>Language: {station.language}</span>
                        )}

                        {station.genres?.length > 0 && (
                          <span>Genres: {station.genres.join(', ')}</span>
                        )}
                      </div>

                      {/* Website and contact links */}
                      <div className="mt-3 flex flex-wrap gap-3">
                        {station.website && (
                          <a
                            href={station.website}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:underline"
                          >
                            <Globe size={12} />
                            Website
                            <ExternalLink size={11} />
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

                      {/* Email evidence */}
                      {hasEmail && (
                        <div className="mt-4 rounded-lg border border-slate-200 bg-white p-3">
                          <p className="text-xs font-semibold text-slate-700">
                            Email research evidence
                          </p>

                          <p className="mt-2 text-xs leading-5 text-slate-500">
                            <VerificationDescription
                              status={station.email_verification}
                            />
                          </p>

                          {station.email_source_url && (
                            <a
                              href={station.email_source_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-2 inline-flex max-w-full items-center gap-1 break-all text-xs text-indigo-600 hover:underline"
                            >
                              <ExternalLink size={12} className="shrink-0" />
                              Primary email source
                            </a>
                          )}

                          {station.email_candidates?.length > 0 && (
                            <details className="mt-3">
                              <summary className="cursor-pointer text-xs font-medium text-indigo-600 hover:text-indigo-700">
                                View {station.email_candidates.length} email
                                candidate(s) and evidence
                              </summary>

                              <div className="mt-3 space-y-3">
                                {station.email_candidates.map(
                                  (candidate, index) => (
                                    <div
                                      key={`${candidate.email}-${candidate.source_url}-${index}`}
                                      className="rounded-lg bg-slate-50 p-3"
                                    >
                                      <p className="break-all text-xs font-medium text-slate-800">
                                        {candidate.email}
                                      </p>

                                      {candidate.source_url && (
                                        <a
                                          href={candidate.source_url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="mt-1 inline-flex items-center gap-1 break-all text-xs text-indigo-600 hover:underline"
                                        >
                                          Evidence source
                                          <ExternalLink size={10} />
                                        </a>
                                      )}

                                      {candidate.snippet && (
                                        <p className="mt-2 text-xs leading-5 text-slate-500">
                                          {candidate.snippet}
                                        </p>
                                      )}

                                      <div className="mt-2 flex flex-wrap gap-2 text-xs">
                                        <span className="rounded bg-white px-2 py-1 text-slate-600">
                                          {candidate.same_domain
                                            ? 'Same domain'
                                            : 'External domain'}
                                        </span>

                                        <span className="rounded bg-white px-2 py-1 text-slate-600">
                                          Role score: {candidate.role_score}
                                        </span>

                                        <span
                                          className={`rounded px-2 py-1 ${
                                            candidate.mx_valid === true
                                              ? 'bg-emerald-50 text-emerald-700'
                                              : candidate.mx_valid === false
                                                ? 'bg-red-50 text-red-700'
                                                : 'bg-white text-slate-500'
                                          }`}
                                        >
                                          MX:{' '}
                                          {candidate.mx_valid === true
                                            ? 'Present'
                                            : candidate.mx_valid === false
                                              ? 'Not found'
                                              : 'Not checked'}
                                        </span>
                                      </div>
                                    </div>
                                  ),
                                )}
                              </div>
                            </details>
                          )}

                          <p className="mt-3 border-t border-slate-100 pt-2 text-xs text-slate-400">
                            Source evidence and MX records do not guarantee that
                            an individual mailbox is deliverable.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 bg-slate-50 px-5 py-4">
        <p className="text-sm text-slate-500">
          Showing {start}–{end} of {total} stations
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOffset((value) => Math.max(0, value - PAGE_SIZE))}
            disabled={offset === 0 || loading}
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
            aria-label="Previous station page"
          >
            <ChevronLeft size={18} />
          </button>

          <button
            type="button"
            onClick={() => setOffset((value) => value + PAGE_SIZE)}
            disabled={offset + PAGE_SIZE >= total || loading}
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
            aria-label="Next station page"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      {/* Add recipients */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 p-5">
        <p className="max-w-xl text-sm text-slate-500">
          Selected stations are checked for duplicates and global suppression by
          the backend.
        </p>

        <button
          type="button"
          onClick={() => void handleAddRecipients()}
          disabled={selectedIds.size === 0 || adding}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {adding ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <Plus size={16} />
          )}

          {adding
            ? 'Adding recipients...'
            : `Add ${selectedIds.size} recipients`}
        </button>
      </div>
    </section>
  );
}
