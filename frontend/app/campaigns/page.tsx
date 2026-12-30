'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Mail,
  Loader2,
  AlertCircle,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Plus,
  Calendar,
} from 'lucide-react';

import DashboardShell from '@/components/layout/dashboard-shell';
import { getCampaigns, type EmailCampaign } from '@/lib/campaigns-api';

const PAGE_SIZE = 10;

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function getStatusClasses(status: string): string {
  switch (status.toLowerCase()) {
    case 'completed':
      return 'bg-emerald-50 text-emerald-700';

    case 'sending':
      return 'bg-blue-50 text-blue-700';

    case 'approved':
      return 'bg-indigo-50 text-indigo-700';

    case 'failed':
      return 'bg-red-50 text-red-700';

    case 'draft':
      return 'bg-slate-100 text-slate-600';

    default:
      return 'bg-amber-50 text-amber-700';
  }
}

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<EmailCampaign[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCampaigns = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await getCampaigns(PAGE_SIZE, offset);

      setCampaigns(response.items);
      setTotal(response.pagination.total);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load email campaigns.',
      );
    } finally {
      setLoading(false);
    }
  }, [offset]);

  useEffect(() => {
    void loadCampaigns();
  }, [loadCampaigns]);

  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <DashboardShell
      title="Email Campaigns"
      description="Manage email campaigns and monitor delivery performance."
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">
              All Campaigns
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {total} campaign{total === 1 ? '' : 's'} created
            </p>
          </div>

          <div>
            <Link
              href="/campaigns/new"
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700"
            >
              <Plus size={16} />
              Create Campaign
            </Link>
            <button
              type="button"
              onClick={() => void loadCampaigns()}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-3 rounded-lg bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />

            <div className="flex-1">
              <p className="font-medium">Unable to load campaigns</p>
              <p className="mt-1">{error}</p>
            </div>

            <button
              type="button"
              onClick={() => void loadCampaigns()}
              className="font-medium underline"
            >
              Retry
            </button>
          </div>
        )}

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          {loading ? (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 size={28} className="animate-spin text-indigo-600" />
              <p className="text-sm">Loading campaigns...</p>
            </div>
          ) : campaigns.length === 0 && !error ? (
            <div className="flex min-h-72 flex-col items-center justify-center px-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <Mail size={26} />
              </div>

              <h3 className="mt-4 font-semibold text-slate-900">
                No campaigns yet
              </h3>

              <p className="mt-2 max-w-md text-sm text-slate-500">
                Your email campaigns will appear here once you create them
                through the campaign API.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="border-b border-slate-200 bg-slate-50">
                    <tr>
                      <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Campaign
                      </th>
                      <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Status
                      </th>
                      <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Created
                      </th>
                      <th className="px-6 py-4 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Action
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {campaigns.map((campaign) => (
                      <tr
                        key={campaign.id}
                        className="transition hover:bg-slate-50"
                      >
                        <td className="px-6 py-4">
                          <p className="font-medium text-slate-900">
                            {campaign.name}
                          </p>
                          <p className="mt-1 max-w-xs truncate text-sm text-slate-500">
                            {campaign.subject}
                          </p>
                        </td>

                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium capitalize ${getStatusClasses(campaign.status)}`}
                          >
                            {campaign.status}
                          </span>
                        </td>

                        <td className="px-6 py-4">
                          <span className="inline-flex items-center gap-2 text-sm text-slate-500">
                            <Calendar size={15} />
                            {formatDate(campaign.created_at)}
                          </span>
                        </td>

                        <td className="px-6 py-4 text-right">
                          <Link
                            href={`/campaigns/${campaign.id}`}
                            className="text-sm font-medium text-indigo-600 hover:text-indigo-800"
                          >
                            View analytics
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-6 py-4">
                <p className="text-sm text-slate-500">
                  Page {currentPage} of {totalPages}
                </p>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                    disabled={offset === 0}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft size={16} />
                    Previous
                  </button>

                  <button
                    type="button"
                    onClick={() => setOffset(offset + PAGE_SIZE)}
                    disabled={offset + PAGE_SIZE >= total}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
