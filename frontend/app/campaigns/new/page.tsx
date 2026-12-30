'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Loader2,
  Mail,
  AlertCircle,
  CheckCircle2,
  FileText,
} from 'lucide-react';

import DashboardShell from '@/components/layout/dashboard-shell';
import { createCampaign } from '@/lib/campaigns-api';
import {
  getEmailCampaignTemplates,
  type EmailCampaignTemplate,
} from '@/lib/email-campaign-template-api';

export default function NewCampaignPage() {
  const router = useRouter();

  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  const [templateVariables, setTemplateVariables] = useState({
    artist_name: '',
    artist_website: '',
    music_link: '',
    release_link: '',
    release_title: '',
    video_link: '',
  });

  const [templates, setTemplates] = useState<EmailCampaignTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [templatesLoading, setTemplatesLoading] = useState(true);
  const [templateError, setTemplateError] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTemplates = useCallback(async () => {
    setTemplatesLoading(true);
    setTemplateError(null);

    try {
      const response = await getEmailCampaignTemplates();
      setTemplates(response.items);
    } catch (err) {
      setTemplateError(
        err instanceof Error
          ? err.message
          : 'Unable to load campaign templates.',
      );
    } finally {
      setTemplatesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  function handleTemplateChange(templateId: string) {
    setSelectedTemplateId(templateId);

    if (!templateId) return;

    const selectedTemplate = templates.find(
      (template) => template.id === templateId,
    );

    if (!selectedTemplate) return;

    setSubject(selectedTemplate.subject);
    setMessage(selectedTemplate.message);
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError(null);

    if (!name.trim() || !subject.trim() || !message.trim()) {
      setError('Please complete all campaign fields.');
      return;
    }

    setLoading(true);

    try {
      const campaign = await createCampaign({
        name: name.trim(),
        subject: subject.trim(),
        message: message.trim(),
        template_variables: templateVariables,
      });

      router.push(`/campaigns/${campaign.id}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to create campaign.',
      );
    } finally {
      setLoading(false);
    }
  }

  const variableFields = [
    {
      key: 'artist_name',
      label: 'Artist name',
      placeholder: 'Your artist or project name',
    },
    {
      key: 'artist_website',
      label: 'Artist website',
      placeholder: 'https://example.com',
    },
    {
      key: 'music_link',
      label: 'Music link',
      placeholder: 'Spotify, SoundCloud, or streaming link',
    },
    {
      key: 'release_link',
      label: 'Release link',
      placeholder: 'Link to your latest release',
    },
    {
      key: 'release_title',
      label: 'Release title',
      placeholder: 'Song or album title',
    },
    {
      key: 'video_link',
      label: 'Video link',
      placeholder: 'YouTube music video URL',
    },
  ] as const;

  return (
    <DashboardShell
      title="Create Campaign"
      description="Create an email campaign and prepare it for sending."
    >
      <div className="mx-auto max-w-3xl space-y-6">
        <Link
          href="/campaigns"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-slate-900"
        >
          <ArrowLeft size={16} />
          Back to campaigns
        </Link>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-7 flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Mail size={22} />
            </div>

            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Campaign details
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Set up your campaign name, email subject, and message.
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-6 flex items-start gap-3 rounded-lg bg-red-50 p-4 text-sm text-red-700">
              <AlertCircle size={18} className="mt-0.5 shrink-0" />
              <p>{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label
                htmlFor="campaign-name"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                Campaign name
              </label>

              <input
                id="campaign-name"
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={255}
                placeholder="e.g. January Radio Station Outreach"
                required
                className="w-full rounded-lg border border-slate-200 px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />

              <p className="mt-1 text-xs text-slate-400">
                {name.length}/255 characters
              </p>
            </div>

            <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-5">
              <div className="mb-3 flex items-center gap-2">
                <FileText size={18} className="text-indigo-600" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Start with a template
                </h3>
              </div>

              <p className="mb-4 text-sm text-slate-600">
                Choose a saved template to automatically fill in the email
                subject and message. You can customize them afterward.
              </p>

              <select
                id="campaign-template"
                value={selectedTemplateId}
                onChange={(event) => handleTemplateChange(event.target.value)}
                disabled={templatesLoading || templates.length === 0}
                className="w-full rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:opacity-60"
              >
                <option value="">
                  {templatesLoading
                    ? 'Loading templates...'
                    : templates.length === 0
                      ? 'No active templates available'
                      : 'Start from scratch'}
                </option>

                {templates.map((template) => (
                  <option key={template.id} value={template.id}>
                    {template.name} ({template.category.replace(/_/g, ' ')})
                  </option>
                ))}
              </select>

              {templateError && (
                <div className="mt-3 flex items-start justify-between gap-3 text-sm text-red-600">
                  <span>{templateError}</span>
                  <button
                    type="button"
                    onClick={() => void loadTemplates()}
                    className="shrink-0 font-medium underline"
                  >
                    Retry
                  </button>
                </div>
              )}

              {selectedTemplateId && (
                <div className="mt-3 flex items-start gap-2 text-sm text-emerald-700">
                  <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
                  <span>
                    Template applied. You can edit the subject and message
                    below.
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-5 rounded-xl border border-slate-200 p-5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Artist and release details
                </h3>

                <p className="mt-1 text-sm text-slate-500">
                  These values are shared across the campaign and inserted
                  wherever their template variables appear.
                </p>
              </div>

              {variableFields.map((field) => (
                <div key={field.key}>
                  <label
                    htmlFor={field.key}
                    className="mb-2 block text-sm font-medium text-slate-700"
                  >
                    {field.label}
                  </label>

                  <input
                    id={field.key}
                    type="text"
                    value={templateVariables[field.key]}
                    onChange={(event) =>
                      setTemplateVariables((previous) => ({
                        ...previous,
                        [field.key]: event.target.value,
                      }))
                    }
                    placeholder={field.placeholder}
                    className="w-full rounded-lg border border-slate-200 px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
              ))}
            </div>

            <div>
              <label
                htmlFor="campaign-subject"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                Email subject
              </label>

              <input
                id="campaign-subject"
                type="text"
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                maxLength={500}
                placeholder="e.g. Introducing our latest music release"
                required
                className="w-full rounded-lg border border-slate-200 px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />

              <p className="mt-1 text-xs text-slate-400">
                {subject.length}/500 characters
              </p>
            </div>

            <div>
              <label
                htmlFor="campaign-message"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                Email message
              </label>

              <textarea
                id="campaign-message"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                rows={12}
                required
                placeholder="Write your email message here..."
                className="w-full resize-y rounded-lg border border-slate-200 px-4 py-3 text-sm leading-6 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />

              <p className="mt-1 text-xs text-slate-400">
                Plain-text email content. Template variables such as
                {' {{station_name}} '}and{' {{artist_name}} '}can be used.
              </p>
            </div>

            <div className="rounded-lg border border-indigo-100 bg-indigo-50/60 p-4">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  size={18}
                  className="mt-0.5 shrink-0 text-indigo-600"
                />

                <div>
                  <p className="text-sm font-medium text-indigo-900">
                    Campaign safety
                  </p>

                  <p className="mt-1 text-sm text-indigo-800">
                    Creating a campaign only saves it as a draft. No emails will
                    be sent until you explicitly approve and launch it.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-5">
              <Link
                href="/campaigns"
                className="rounded-lg border border-slate-200 px-5 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
              >
                Cancel
              </Link>

              <button
                type="submit"
                disabled={
                  loading || !name.trim() || !subject.trim() || !message.trim()
                }
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading && <Loader2 size={16} className="animate-spin" />}

                {loading ? 'Creating...' : 'Create campaign'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </DashboardShell>
  );
}
