'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Mail,
  Loader2,
  AlertCircle,
  RefreshCw,
  Plus,
  FileText,
  Pencil,
  Eye,
  Power,
} from 'lucide-react';

import DashboardShell from '@/components/layout/dashboard-shell';
import {
  getEmailCampaignTemplates,
  deactivateEmailCampaignTemplate,
  type EmailCampaignTemplate,
} from '@/lib/email-campaign-template-api';

const CATEGORIES = [
  { value: '', label: 'All categories' },
  { value: 'festival', label: 'Festival submission' },
  { value: 'radio', label: 'Radio airplay' },
  { value: 'release', label: 'New music release' },
  { value: 'follow_up', label: 'Follow-up' },
  { value: 'booking', label: 'Booking inquiry' },
];

export default function CampaignTemplatesPage() {
  const [templates, setTemplates] = useState<EmailCampaignTemplate[]>([]);
  const [total, setTotal] = useState(0);
  const [category, setCategory] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [deactivatingId, setDeactivatingId] = useState<string | null>(null);

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await getEmailCampaignTemplates(category);
      setTemplates(response.items);
      setTotal(response.total);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load email templates.',
      );
    } finally {
      setLoading(false);
    }
  }, [category]);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  const handleDeactivate = async (template: EmailCampaignTemplate) => {
    const confirmed = window.confirm(
      `Deactivate "${template.name}"? It will no longer be available for new campaigns.`,
    );

    if (!confirmed) return;

    setDeactivatingId(template.id);
    setActionError(null);
    setSuccess(null);

    try {
      await deactivateEmailCampaignTemplate(template.id);
      setSuccess(`"${template.name}" was deactivated.`);
      await loadTemplates();
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Unable to deactivate this template.',
      );
    } finally {
      setDeactivatingId(null);
    }
  };

  return (
    <DashboardShell
      title="Campaign Templates"
      description="Create reusable email templates for radio outreach and artist promotion."
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">
              All Templates
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {total} active template{total === 1 ? '' : 's'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadTemplates()}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>

            <Link
              href="/campaign-templates/new"
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700"
            >
              <Plus size={16} />
              Create Template
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label
            htmlFor="template-category"
            className="text-sm font-medium text-slate-600"
          >
            Category
          </label>

          <select
            id="template-category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          >
            {CATEGORIES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <div className="flex items-start gap-3 rounded-lg bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <div className="flex-1">
              <p className="font-medium">Unable to load templates</p>
              <p className="mt-1">{error}</p>
            </div>
            <button
              type="button"
              onClick={() => void loadTemplates()}
              className="font-medium underline"
            >
              Retry
            </button>
          </div>
        )}

        {actionError && (
          <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
            {actionError}
          </div>
        )}

        {success && (
          <div className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-700">
            {success}
          </div>
        )}

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          {loading ? (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 size={28} className="animate-spin text-indigo-600" />
              <p className="text-sm">Loading templates...</p>
            </div>
          ) : templates.length === 0 && !error ? (
            <div className="flex min-h-72 flex-col items-center justify-center px-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <FileText size={26} />
              </div>

              <h3 className="mt-4 font-semibold text-slate-900">
                No templates found
              </h3>

              <p className="mt-2 max-w-md text-sm text-slate-500">
                Create a reusable email template or choose another category.
              </p>

              <Link
                href="/campaign-templates/new"
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
              >
                <Plus size={16} />
                Create Template
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {templates.map((template) => (
                <div
                  key={template.id}
                  className="flex flex-col gap-4 p-5 transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                      <Mail size={21} />
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-semibold text-slate-900">
                          {template.name}
                        </h4>

                        {template.is_system && (
                          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                            Built-in
                          </span>
                        )}

                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium capitalize text-slate-600">
                          {template.category.replace(/_/g, ' ')}
                        </span>
                      </div>

                      <p className="mt-1 text-sm font-medium text-slate-700">
                        {template.subject}
                      </p>

                      <p className="mt-1 line-clamp-2 text-sm text-slate-500">
                        {template.description || template.message}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Link
                      href={`/campaign-templates/${template.id}?mode=preview`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                    >
                      <Eye size={15} />
                      Preview
                    </Link>

                    {!template.is_system && (
                      <>
                        <Link
                          href={`/campaign-templates/${template.id}/edit`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                        >
                          <Pencil size={15} />
                          Edit
                        </Link>

                        <button
                          type="button"
                          onClick={() => void handleDeactivate(template)}
                          disabled={deactivatingId === template.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                        >
                          {deactivatingId === template.id ? (
                            <Loader2 size={15} className="animate-spin" />
                          ) : (
                            <Power size={15} />
                          )}
                          Deactivate
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
