'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Loader2,
  AlertCircle,
  Eye,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';

import DashboardShell from '@/components/layout/dashboard-shell';
import {
  getEmailCampaignTemplate,
  previewEmailCampaignTemplate,
  type EmailCampaignTemplate,
  type EmailCampaignTemplatePreview,
} from '@/lib/email-campaign-template-api';

const SAMPLE_VALUES: Record<string, string> = {
  station_name: 'Example Radio',
  station_website: 'https://exampleradio.com',
  station_email: 'music@exampleradio.com',
  station_phone: '+1 555 123 4567',
  station_country: 'United States',
  station_city: 'New York',
  station_genres: 'Indie, Alternative, Pop',
  station_language: 'English',
  station_description: 'Independent radio supporting emerging artists.',
  station_contact_page_url: 'https://exampleradio.com/contact',
  contact_name: 'Alex',
  artist_name: 'Awdrisyaw',
  artist_website: 'https://awdrisyaw.com',
  music_link: 'https://open.spotify.com/artist/example',
  release_link: 'https://open.spotify.com/album/example',
  release_title: 'New Release',
  video_link: 'https://youtube.com/watch?v=example',
};

function CampaignTemplatePreviewContent() {
  const params = useParams<{ id: string }>();
  const templateId = params.id;

  const [template, setTemplate] = useState<EmailCampaignTemplate | null>(null);
  const [values, setValues] = useState<Record<string, string>>(SAMPLE_VALUES);
  const [preview, setPreview] = useState<EmailCampaignTemplatePreview | null>(
    null,
  );

  const [loading, setLoading] = useState(true);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTemplate = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const result = await getEmailCampaignTemplate(templateId);
      setTemplate(result);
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

  const handlePreview = async () => {
    if (!template) return;

    setPreviewing(true);
    setError(null);

    try {
      const result = await previewEmailCampaignTemplate(template.id, {
        values,
      });

      setPreview(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to generate the preview.',
      );
    } finally {
      setPreviewing(false);
    }
  };

  const updateValue = (variable: string, value: string) => {
    setValues((previous) => ({
      ...previous,
      [variable]: value,
    }));
  };

  return (
    <DashboardShell
      title="Template Preview"
      description="Preview your email template with sample station and artist information."
    >
      <div className="mx-auto max-w-6xl space-y-6">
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
          <div className="rounded-xl bg-red-50 p-5 text-sm text-red-700">
            <div className="flex items-center gap-2 font-medium">
              <AlertCircle size={18} />
              Unable to load template
            </div>
            <p className="mt-2">{error}</p>
          </div>
        ) : template ? (
          <>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">
                    {template.name}
                  </h3>
                  <p className="mt-1 text-sm text-slate-500">
                    {template.description || 'No description provided.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {template.is_system && (
                    <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700">
                      Built-in
                    </span>
                  )}

                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs capitalize text-slate-600">
                    {template.category.replace(/_/g, ' ')}
                  </span>

                  {!template.is_system && (
                    <Link
                      href={`/campaign-templates/${template.id}/edit`}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Edit template
                    </Link>
                  )}
                </div>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
                <div>
                  <h3 className="font-semibold text-slate-900">
                    Sample variables
                  </h3>
                  <p className="mt-1 text-sm text-slate-500">
                    Change these values to see how the email will look for
                    different stations and contacts.
                  </p>
                </div>

                {Object.keys(SAMPLE_VALUES).map((variable) => (
                  <div key={variable}>
                    <label
                      htmlFor={`variable-${variable}`}
                      className="mb-1.5 block text-sm font-medium text-slate-700"
                    >
                      {`{{${variable}}}`}
                    </label>

                    <input
                      id={`variable-${variable}`}
                      value={values[variable] ?? ''}
                      onChange={(event) =>
                        updateValue(variable, event.target.value)
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                    />
                  </div>
                ))}

                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-5">
                  <button
                    type="button"
                    onClick={() => setValues(SAMPLE_VALUES)}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
                  >
                    <RefreshCw size={15} />
                    Reset values
                  </button>

                  <button
                    type="button"
                    onClick={() => void handlePreview()}
                    disabled={previewing}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {previewing ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <Eye size={16} />
                    )}
                    {previewing ? 'Generating...' : 'Generate Preview'}
                  </button>
                </div>
              </div>

              <div className="space-y-5">
                {error && (
                  <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
                    <div className="flex items-center gap-2 font-medium">
                      <AlertCircle size={17} />
                      Preview failed
                    </div>
                    <p className="mt-1">{error}</p>
                  </div>
                )}

                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-5 py-4">
                    <Eye size={17} className="text-indigo-600" />
                    <h3 className="font-semibold text-slate-900">
                      Rendered email
                    </h3>
                  </div>

                  {preview ? (
                    <div className="space-y-5 p-5">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                          Subject
                        </p>
                        <p className="mt-2 text-sm font-medium text-slate-900">
                          {preview.subject}
                        </p>
                      </div>

                      <div className="border-t border-slate-100 pt-5">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                          Message
                        </p>
                        <pre className="mt-3 whitespace-pre-wrap break-words font-sans text-sm leading-7 text-slate-700">
                          {preview.message}
                        </pre>
                      </div>

                      <div className="border-t border-slate-100 pt-5">
                        {preview.complete ? (
                          <div className="flex items-center gap-2 text-sm font-medium text-emerald-700">
                            <CheckCircle2 size={17} />
                            All variables have values.
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <div className="flex items-center gap-2 text-sm font-medium text-amber-700">
                              <AlertTriangle size={17} />
                              Some variables are missing values.
                            </div>

                            <div className="flex flex-wrap gap-2">
                              {preview.missing_variables.map((variable) => (
                                <span
                                  key={variable}
                                  className="rounded-md bg-amber-50 px-2 py-1 font-mono text-xs text-amber-800"
                                >
                                  {`{{${variable}}}`}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="border-t border-slate-100 pt-5">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                          Variables detected
                        </p>

                        <div className="mt-3 flex flex-wrap gap-2">
                          {preview.variables.length > 0 ? (
                            preview.variables.map((variable) => (
                              <span
                                key={variable}
                                className="rounded-md bg-indigo-50 px-2 py-1 font-mono text-xs text-indigo-700"
                              >
                                {`{{${variable}}}`}
                              </span>
                            ))
                          ) : (
                            <span className="text-sm text-slate-400">
                              No variables used.
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex min-h-80 flex-col items-center justify-center px-6 text-center">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                        <Eye size={23} />
                      </div>
                      <p className="mt-4 font-medium text-slate-800">
                        No preview generated
                      </p>
                      <p className="mt-2 max-w-sm text-sm text-slate-500">
                        Enter sample values and generate a preview to see the
                        rendered email.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </DashboardShell>
  );
}

export default function CampaignTemplatePreviewPage() {
  return (
    <Suspense
      fallback={
        <DashboardShell
          title="Template Preview"
          description="Preview your email template with sample station and artist information."
        >
          <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 size={28} className="animate-spin text-indigo-600" />
            <p className="text-sm">Loading template...</p>
          </div>
        </DashboardShell>
      }
    >
      <CampaignTemplatePreviewContent />
    </Suspense>
  );
}
