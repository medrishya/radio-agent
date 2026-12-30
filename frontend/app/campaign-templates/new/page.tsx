'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Save,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Copy,
} from 'lucide-react';

import DashboardShell from '@/components/layout/dashboard-shell';
import {
  createEmailCampaignTemplate,
  type EmailCampaignTemplateCreate,
} from '@/lib/email-campaign-template-api';

const CATEGORIES = [
  { value: 'festival', label: 'Festival submission' },
  { value: 'radio', label: 'Radio airplay' },
  { value: 'release', label: 'New music release' },
  { value: 'follow_up', label: 'Follow-up' },
  { value: 'booking', label: 'Booking inquiry' },
];

const VARIABLES = [
  {
    group: 'Radio station',
    items: [
      'station_name',
      'station_website',
      'station_email',
      'station_phone',
      'station_country',
      'station_city',
      'station_genres',
      'station_language',
      'station_description',
      'station_contact_page_url',
    ],
  },
  {
    group: 'Contact',
    items: ['contact_name'],
  },
  {
    group: 'Artist',
    items: ['artist_name', 'artist_website'],
  },
  {
    group: 'Music and release',
    items: ['music_link', 'release_link', 'release_title', 'video_link'],
  },
];

export default function NewCampaignTemplatePage() {
  const [form, setForm] = useState<EmailCampaignTemplateCreate>({
    name: '',
    category: 'radio',
    description: '',
    subject: '',
    message: '',
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const updateField = (
    field: keyof EmailCampaignTemplateCreate,
    value: string,
  ) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const insertVariable = async (variable: string) => {
    const value = `{{${variable}}}`;

    try {
      await navigator.clipboard.writeText(value);
      setError(null);
    } catch {
      setError('Unable to copy variable. You can insert it manually.');
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setSaving(true);
    setError(null);
    setSuccess(false);

    try {
      await createEmailCampaignTemplate({
        ...form,
        description: form.description?.trim() || null,
        name: form.name.trim(),
        subject: form.subject.trim(),
        message: form.message.trim(),
      });

      setSuccess(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to create the email template.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardShell
      title="Create Email Template"
      description="Create a reusable email template for your radio outreach campaigns."
    >
      <div className="mx-auto max-w-5xl space-y-6">
        <Link
          href="/campaign-templates"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-indigo-600"
        >
          <ArrowLeft size={16} />
          Back to templates
        </Link>

        {error && (
          <div className="flex items-start gap-3 rounded-lg bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        {success && (
          <div className="flex items-start gap-3 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-700">
            <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-medium">Template created successfully.</p>
              <Link
                href="/campaign-templates"
                className="mt-1 inline-block font-medium underline"
              >
                Return to templates
              </Link>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-base font-semibold text-slate-900">
              Template details
            </h3>

            <div className="mt-5 grid gap-5 md:grid-cols-2">
              <div>
                <label
                  htmlFor="template-name"
                  className="mb-2 block text-sm font-medium text-slate-700"
                >
                  Template name
                </label>
                <input
                  id="template-name"
                  required
                  maxLength={255}
                  value={form.name}
                  onChange={(event) => updateField('name', event.target.value)}
                  placeholder="e.g. Indie Radio Introduction"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              <div>
                <label
                  htmlFor="template-category"
                  className="mb-2 block text-sm font-medium text-slate-700"
                >
                  Category
                </label>
                <select
                  id="template-category"
                  value={form.category}
                  onChange={(event) =>
                    updateField('category', event.target.value)
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                >
                  {CATEGORIES.map((category) => (
                    <option key={category.value} value={category.value}>
                      {category.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label
                  htmlFor="template-description"
                  className="mb-2 block text-sm font-medium text-slate-700"
                >
                  Description
                </label>
                <textarea
                  id="template-description"
                  rows={2}
                  value={form.description || ''}
                  onChange={(event) =>
                    updateField('description', event.target.value)
                  }
                  placeholder="Briefly explain when this template should be used."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-base font-semibold text-slate-900">
              Email content
            </h3>

            <div className="mt-5 space-y-5">
              <div>
                <label
                  htmlFor="template-subject"
                  className="mb-2 block text-sm font-medium text-slate-700"
                >
                  Email subject
                </label>
                <input
                  id="template-subject"
                  required
                  maxLength={500}
                  value={form.subject}
                  onChange={(event) =>
                    updateField('subject', event.target.value)
                  }
                  placeholder="Music submission: {{artist_name}} - {{release_title}}"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              <div>
                <label
                  htmlFor="template-message"
                  className="mb-2 block text-sm font-medium text-slate-700"
                >
                  Email message
                </label>
                <textarea
                  id="template-message"
                  required
                  rows={14}
                  value={form.message}
                  onChange={(event) =>
                    updateField('message', event.target.value)
                  }
                  placeholder={`Hi {{contact_name}},\n\nI hope you're doing well...\n\nBest regards,\n{{artist_name}}`}
                  className="w-full rounded-lg border border-slate-200 px-3 py-3 font-mono text-sm leading-6 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Available variables
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Copy a variable and paste it into your subject or message.
                Values will be substituted when the campaign is sent.
              </p>
            </div>

            <div className="mt-5 space-y-5">
              {VARIABLES.map((group) => (
                <div key={group.group}>
                  <h4 className="mb-2 text-sm font-medium text-slate-700">
                    {group.group}
                  </h4>

                  <div className="flex flex-wrap gap-2">
                    {group.items.map((variable) => (
                      <button
                        key={variable}
                        type="button"
                        onClick={() => void insertVariable(variable)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                        title={`Copy {{${variable}}}`}
                      >
                        <Copy size={12} />
                        {`{{${variable}}}`}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-3">
            <Link
              href="/campaign-templates"
              className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </Link>

            <button
              type="submit"
              disabled={saving || success}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Save size={16} />
              )}
              {saving ? 'Saving...' : 'Save Template'}
            </button>
          </div>
        </form>
      </div>
    </DashboardShell>
  );
}
