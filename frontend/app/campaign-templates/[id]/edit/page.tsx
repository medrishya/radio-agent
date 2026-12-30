'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Save,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';

import DashboardShell from '@/components/layout/dashboard-shell';
import {
  getEmailCampaignTemplate,
  updateEmailCampaignTemplate,
  type EmailCampaignTemplate,
  type EmailCampaignTemplateUpdate,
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
  { group: 'Contact', items: ['contact_name'] },
  { group: 'Artist', items: ['artist_name', 'artist_website'] },
  {
    group: 'Music and release',
    items: ['music_link', 'release_link', 'release_title', 'video_link'],
  },
];

function EditCampaignTemplateContent() {
  const params = useParams<{ id: string }>();
  const templateId = params.id;

  const subjectRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);

  const [template, setTemplate] = useState<EmailCampaignTemplate | null>(null);
  const [form, setForm] = useState<EmailCampaignTemplateUpdate>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const loadTemplate = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const result = await getEmailCampaignTemplate(templateId);

      if (result.is_system) {
        setTemplate(result);
        setError('Built-in system templates cannot be edited.');
        return;
      }

      setTemplate(result);
      setForm({
        name: result.name,
        category: result.category,
        description: result.description || '',
        subject: result.subject,
        message: result.message,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load this template.',
      );
    } finally {
      setLoading(false);
    }
  }, [templateId]);

  useEffect(() => {
    void loadTemplate();
  }, [loadTemplate]);

  const updateField = (
    field: keyof EmailCampaignTemplateUpdate,
    value: string,
  ) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
    setSuccess(false);
  };

  const insertVariable = (variable: string) => {
    const target = document.activeElement;
    const value = `{{${variable}}}`;

    if (target === subjectRef.current && subjectRef.current) {
      const input = subjectRef.current;
      const start = input.selectionStart ?? input.value.length;
      const end = input.selectionEnd ?? start;
      const next = `${input.value.slice(0, start)}${value}${input.value.slice(end)}`;

      updateField('subject', next);

      requestAnimationFrame(() => {
        input.focus();
        input.setSelectionRange(start + value.length, start + value.length);
      });

      return;
    }

    const textarea = messageRef.current;

    if (textarea) {
      const start = textarea.selectionStart ?? textarea.value.length;
      const end = textarea.selectionEnd ?? start;
      const current = String(form.message ?? '');
      const next = `${current.slice(0, start)}${value}${current.slice(end)}`;

      updateField('message', next);

      requestAnimationFrame(() => {
        textarea.focus();
        textarea.setSelectionRange(start + value.length, start + value.length);
      });
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!template || template.is_system) return;

    setSaving(true);
    setError(null);
    setSuccess(false);

    try {
      await updateEmailCampaignTemplate(template.id, {
        ...form,
        name: String(form.name || '').trim(),
        category: String(form.category || '').trim(),
        description: String(form.description || '').trim() || null,
        subject: String(form.subject || '').trim(),
        message: String(form.message || '').trim(),
      });

      setSuccess(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update the template.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardShell
      title="Edit Email Template"
      description="Update your reusable email template."
    >
      <div className="mx-auto max-w-5xl space-y-6">
        <Link
          href="/campaign-templates"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-indigo-600"
        >
          <ArrowLeft size={16} />
          Back to templates
        </Link>

        {loading ? (
          <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 size={28} className="animate-spin text-indigo-600" />
            <p className="text-sm">Loading template...</p>
          </div>
        ) : error && !template ? (
          <div className="rounded-xl border border-red-100 bg-red-50 p-5 text-sm text-red-700">
            <div className="flex items-center gap-2 font-medium">
              <AlertCircle size={18} />
              Unable to load template
            </div>
            <p className="mt-2">{error}</p>
          </div>
        ) : error && template?.is_system ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800">
            <div className="flex items-center gap-2 font-medium">
              <AlertCircle size={18} />
              Editing unavailable
            </div>
            <p className="mt-2">{error}</p>
            <Link
              href="/campaign-templates"
              className="mt-3 inline-block font-medium underline"
            >
              Return to templates
            </Link>
          </div>
        ) : (
          <>
            {error && (
              <div className="flex items-start gap-3 rounded-lg bg-red-50 p-4 text-sm text-red-700">
                <AlertCircle size={18} className="mt-0.5 shrink-0" />
                <p>{error}</p>
              </div>
            )}

            {success && (
              <div className="flex items-center gap-2 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-700">
                <CheckCircle2 size={18} />
                Template updated successfully.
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
                      value={form.name || ''}
                      onChange={(event) =>
                        updateField('name', event.target.value)
                      }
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
                      value={form.category || 'radio'}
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
                      ref={subjectRef}
                      id="template-subject"
                      required
                      maxLength={500}
                      value={form.subject || ''}
                      onChange={(event) =>
                        updateField('subject', event.target.value)
                      }
                      onFocus={() => {
                        // Variable buttons insert into this field when focused.
                      }}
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
                      ref={messageRef}
                      id="template-message"
                      required
                      rows={14}
                      value={form.message || ''}
                      onChange={(event) =>
                        updateField('message', event.target.value)
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-3 font-mono text-sm leading-6 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <h3 className="text-base font-semibold text-slate-900">
                  Available variables
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Focus the subject or message field, then select a variable to
                  insert it at the cursor.
                </p>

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
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => insertVariable(variable)}
                            className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                          >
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
                  disabled={saving || !template || template.is_system}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Save size={16} />
                  )}
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </DashboardShell>
  );
}

export default function EditCampaignTemplatePage() {
  return (
    <Suspense
      fallback={
        <DashboardShell
          title="Edit Email Template"
          description="Update your reusable email template."
        >
          <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 size={28} className="animate-spin text-indigo-600" />
            <p className="text-sm">Loading template...</p>
          </div>
        </DashboardShell>
      }
    >
      <EditCampaignTemplateContent />
    </Suspense>
  );
}
