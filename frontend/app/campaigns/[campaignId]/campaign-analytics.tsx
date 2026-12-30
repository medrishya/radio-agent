'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  Mail,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  Users,
  X,
  XCircle,
} from 'lucide-react';

import CampaignRecipientPicker from '@/components/campaigns/recipient-picker';
import DashboardShell from '@/components/layout/dashboard-shell';
import StatCard from '@/components/dashboard/stat-card';
import {
  approveCampaign,
  getCampaign,
  getCampaignAnalytics,
  getCampaignRecipient,
  getCampaignRecipients,
  launchLiveCampaign,
  previewCampaign,
  retryCampaignRecipient,
  sendTestCampaignEmail,
  validateLiveCampaign,
  type CampaignAnalytics,
  type CampaignPreview,
  type CampaignRecipient,
  type EmailCampaign,
  type LiveCampaignValidation,
} from '@/lib/campaigns-api';

interface CampaignAnalyticsPageProps {
  campaignId: string;
}

type ActiveTab =
  | 'overview'
  | 'recipients'
  | 'setup'
  | 'email-preview'
  | 'test-email'
  | 'live-preview';

const RECIPIENT_PAGE_SIZE = 10;

const RECIPIENT_STATUSES = [
  'pending',
  'sending',
  'sent',
  'delivered',
  'delivery_delayed',
  'bounced',
  'complained',
  'suppressed',
  'retrying',
  'failed',
];

function getStatusStyles(status: string) {
  switch (status.toLowerCase()) {
    case 'delivered':
    case 'approved':
      return 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200';
    case 'sent':
      return 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200';
    case 'sending':
      return 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200';
    case 'pending':
      return 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200';
    case 'delivery_delayed':
      return 'bg-orange-50 text-orange-700 ring-1 ring-inset ring-orange-200';
    case 'bounced':
    case 'complained':
    case 'failed':
      return 'bg-red-50 text-red-700 ring-1 ring-inset ring-red-200';
    case 'suppressed':
      return 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200';
    case 'retrying':
      return 'bg-yellow-50 text-yellow-700 ring-1 ring-inset ring-yellow-200';
    default:
      return 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200';
  }
}

function formatStatus(status: string) {
  return status.replaceAll('_', ' ');
}

function formatDate(value: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString();
}

export default function CampaignAnalyticsPage({
  campaignId,
}: CampaignAnalyticsPageProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');

  const [analytics, setAnalytics] = useState<CampaignAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [campaign, setCampaign] = useState<EmailCampaign | null>(null);
  const [campaignLoading, setCampaignLoading] = useState(false);
  const [campaignError, setCampaignError] = useState<string | null>(null);

  const [launchLoading, setLaunchLoading] = useState(false);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [launchSuccess, setLaunchSuccess] = useState<string | null>(null);

  const [campaignPreview, setCampaignPreview] =
    useState<CampaignPreview | null>(null);
  const [liveValidation, setLiveValidation] =
    useState<LiveCampaignValidation | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [approvalLoading, setApprovalLoading] = useState(false);
  const [approvalError, setApprovalError] = useState<string | null>(null);
  const [approvalSuccess, setApprovalSuccess] = useState<string | null>(null);

  const [testEmail, setTestEmail] = useState('');
  const [testEmailLoading, setTestEmailLoading] = useState(false);
  const [testEmailError, setTestEmailError] = useState<string | null>(null);
  const [testEmailSuccess, setTestEmailSuccess] = useState<string | null>(null);

  const [retryLoading, setRetryLoading] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);
  const [retrySuccess, setRetrySuccess] = useState<string | null>(null);

  const [selectedRecipient, setSelectedRecipient] =
    useState<CampaignRecipient | null>(null);
  const [recipientDetailLoading, setRecipientDetailLoading] = useState(false);
  const [recipientDetailError, setRecipientDetailError] = useState<
    string | null
  >(null);

  const detailRequestId = useRef(0);

  const [recipients, setRecipients] = useState<CampaignRecipient[]>([]);
  const [recipientsLoading, setRecipientsLoading] = useState(true);
  const [recipientsError, setRecipientsError] = useState<string | null>(null);

  const [recipientPage, setRecipientPage] = useState(0);
  const [recipientTotal, setRecipientTotal] = useState(0);
  const [recipientHasNext, setRecipientHasNext] = useState(false);

  const [emailInput, setEmailInput] = useState('');
  const [statusInput, setStatusInput] = useState('');
  const [appliedEmail, setAppliedEmail] = useState('');
  const [appliedStatus, setAppliedStatus] = useState('');

  const loadCampaignDetails = useCallback(async () => {
    if (!campaignId) return;

    setCampaignLoading(true);
    setCampaignError(null);

    try {
      const response = await getCampaign(campaignId);
      setCampaign(response);
    } catch (err) {
      setCampaignError(
        err instanceof Error ? err.message : 'Unable to load campaign details.',
      );
      setCampaign(null);
    } finally {
      setCampaignLoading(false);
    }
  }, [campaignId]);

  const loadAnalytics = useCallback(async () => {
    if (!campaignId) return;

    setLoading(true);
    setError(null);

    try {
      const response = await getCampaignAnalytics(campaignId);
      setAnalytics(response);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load campaign analytics.',
      );
    } finally {
      setLoading(false);
    }
  }, [campaignId]);

  const loadRecipients = useCallback(async () => {
    if (!campaignId) return;

    setRecipientsLoading(true);
    setRecipientsError(null);

    try {
      const offset = recipientPage * RECIPIENT_PAGE_SIZE;
      const response = await getCampaignRecipients(
        campaignId,
        RECIPIENT_PAGE_SIZE,
        offset,
        appliedEmail,
        appliedStatus,
      );

      setRecipients(response.items);
      setRecipientTotal(response.pagination.total);
      setRecipientHasNext(response.pagination.has_next);
    } catch (err) {
      setRecipientsError(
        err instanceof Error
          ? err.message
          : 'Unable to load campaign recipients.',
      );
    } finally {
      setRecipientsLoading(false);
    }
  }, [campaignId, recipientPage, appliedEmail, appliedStatus]);

  const loadLivePreview = useCallback(async () => {
    if (!campaignId) return;

    setPreviewLoading(true);
    setPreviewError(null);
    setValidationError(null);
    setLiveValidation(null);

    try {
      const response = await previewCampaign(campaignId);
      setCampaignPreview(response);
    } catch (err) {
      setPreviewError(
        err instanceof Error ? err.message : 'Unable to load campaign preview.',
      );
      setCampaignPreview(null);
    }

    try {
      const response = await validateLiveCampaign(campaignId);
      setLiveValidation(response);
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Live campaign validation failed.',
      );
    } finally {
      setPreviewLoading(false);
    }
  }, [campaignId]);

  const canApproveLive = Boolean(
    campaignPreview &&
    liveValidation?.valid &&
    campaignPreview.ready_for_approval &&
    campaignPreview.suppressed_recipients === 0 &&
    campaignPreview.test_recipients === 0 &&
    campaignPreview.station_recipients > 0,
  );

  const handleSendTestEmail = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    const recipient = testEmail.trim();
    if (!recipient || testEmailLoading) return;

    const confirmed = window.confirm(
      `Send a test email for this campaign to ${recipient}?\n\nThis sends one real test email through Resend. It does not launch the campaign or email campaign recipients.`,
    );

    if (!confirmed) return;

    setTestEmailLoading(true);
    setTestEmailError(null);
    setTestEmailSuccess(null);

    try {
      const response = await sendTestCampaignEmail(campaignId, recipient);
      setTestEmailSuccess(
        `${response.message} Provider message ID: ${response.provider_message_id}`,
      );
    } catch (err) {
      setTestEmailError(
        err instanceof Error ? err.message : 'Unable to send the test email.',
      );
    } finally {
      setTestEmailLoading(false);
    }
  };

  const handleApproveLiveCampaign = async () => {
    if (!campaignPreview || !liveValidation || approvalLoading) return;

    if (!canApproveLive) {
      setApprovalError(
        'This campaign does not meet the requirements for live approval. Refresh the preview and resolve the issues first.',
      );
      return;
    }

    const confirmed = window.confirm(
      `Approve this campaign for LIVE sending?\n\n` +
        `Campaign: ${campaignPreview.campaign_name}\n` +
        `Subject: ${campaignPreview.subject}\n` +
        `Eligible station recipients: ${campaignPreview.eligible_recipients}\n\n` +
        `Approval does not send emails. You will have a separate launch confirmation before any emails are sent.`,
    );

    if (!confirmed) return;

    setApprovalLoading(true);
    setApprovalError(null);
    setApprovalSuccess(null);

    try {
      const response = await approveCampaign(campaignId, {
        mode: 'live',
        expected_recipient_count: campaignPreview.eligible_recipients,
      });

      setApprovalSuccess(
        `Campaign approved successfully for live sending. ${response.approved_recipient_count} recipients approved.`,
      );

      await Promise.all([loadAnalytics(), loadCampaignDetails()]);
      setActiveTab('setup');
    } catch (err) {
      setApprovalError(
        err instanceof Error ? err.message : 'Unable to approve live campaign.',
      );
    } finally {
      setApprovalLoading(false);
    }
  };

  const handleLaunchLiveCampaign = async () => {
    if (launchLoading || !campaign) return;

    setLaunchError(null);
    setLaunchSuccess(null);
    setLaunchLoading(true);

    try {
      const latestCampaign = await getCampaign(campaignId);
      setCampaign(latestCampaign);

      if (
        latestCampaign.status.toLowerCase() !== 'approved' ||
        latestCampaign.approval_mode !== 'live' ||
        !latestCampaign.approved_recipient_count ||
        latestCampaign.approved_recipient_count < 1
      ) {
        throw new Error(
          'This campaign is not approved for live sending. Refresh the campaign and verify its approval status.',
        );
      }

      const confirmed = window.confirm(
        `LAUNCH LIVE CAMPAIGN?\n\n` +
          `Campaign: ${latestCampaign.name}\n` +
          `Subject: ${latestCampaign.subject}\n` +
          `Approved recipients: ${latestCampaign.approved_recipient_count}\n\n` +
          `This will queue real emails for delivery through Resend. This action cannot be undone.`,
      );

      if (!confirmed) return;

      const response = await launchLiveCampaign(campaignId);

      setLaunchSuccess(
        response.message ||
          `Live campaign queued for ${response.approved_recipient_count} recipients.`,
      );

      await Promise.all([
        loadAnalytics(),
        loadCampaignDetails(),
        loadRecipients(),
      ]);
      setActiveTab('overview');
    } catch (err) {
      setLaunchError(
        err instanceof Error
          ? err.message
          : 'Unable to launch the live campaign.',
      );
    } finally {
      setLaunchLoading(false);
    }
  };

  const handleRecipientsAdded = useCallback(async () => {
    const filtersAlreadyClear =
      recipientPage === 0 && !appliedEmail && !appliedStatus;

    setRecipientPage(0);
    setEmailInput('');
    setStatusInput('');
    setAppliedEmail('');
    setAppliedStatus('');

    await Promise.all([loadAnalytics(), loadLivePreview()]);

    if (filtersAlreadyClear) {
      await loadRecipients();
    }
  }, [
    recipientPage,
    appliedEmail,
    appliedStatus,
    loadAnalytics,
    loadLivePreview,
    loadRecipients,
  ]);

  const loadRecipientDetails = async (recipientId: string) => {
    const requestId = ++detailRequestId.current;

    setSelectedRecipient(null);
    setRecipientDetailError(null);
    setRecipientDetailLoading(true);
    setRetryError(null);
    setRetrySuccess(null);

    try {
      const response = await getCampaignRecipient(campaignId, recipientId);
      if (requestId === detailRequestId.current) {
        setSelectedRecipient(response);
      }
    } catch (err) {
      if (requestId === detailRequestId.current) {
        setRecipientDetailError(
          err instanceof Error
            ? err.message
            : 'Unable to load recipient details.',
        );
      }
    } finally {
      if (requestId === detailRequestId.current) {
        setRecipientDetailLoading(false);
      }
    }
  };

  const handleRetryRecipient = async () => {
    if (!selectedRecipient || retryLoading) return;

    const confirmed = window.confirm(
      `Retry sending an email to ${selectedRecipient.recipient_email}?\n\nThis will send a real email through Resend.`,
    );

    if (!confirmed) return;

    setRetryLoading(true);
    setRetryError(null);
    setRetrySuccess(null);

    try {
      const response = await retryCampaignRecipient(
        campaignId,
        selectedRecipient.id,
      );

      setRetrySuccess(response.message);

      await Promise.all([
        loadAnalytics(),
        loadRecipients(),
        loadRecipientDetails(selectedRecipient.id),
      ]);
    } catch (err) {
      setRetryError(
        err instanceof Error ? err.message : 'Unable to queue recipient retry.',
      );
    } finally {
      setRetryLoading(false);
    }
  };

  function closeRecipientDetails() {
    detailRequestId.current += 1;
    setSelectedRecipient(null);
    setRecipientDetailError(null);
    setRecipientDetailLoading(false);
  }

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    void loadCampaignDetails();
  }, [loadCampaignDetails]);

  useEffect(() => {
    void loadRecipients();
  }, [loadRecipients]);

  useEffect(() => {
    if (analytics?.campaign_status.toLowerCase() === 'draft') {
      void loadLivePreview();
    }
  }, [analytics?.campaign_status, loadLivePreview]);

  useEffect(() => {
    if (
      !selectedRecipient &&
      !recipientDetailLoading &&
      !recipientDetailError
    ) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        closeRecipientDetails();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedRecipient, recipientDetailLoading, recipientDetailError]);

  function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRecipientPage(0);
    setAppliedEmail(emailInput.trim());
    setAppliedStatus(statusInput);
  }

  function handleClearFilters() {
    setEmailInput('');
    setStatusInput('');
    setRecipientPage(0);
    setAppliedEmail('');
    setAppliedStatus('');
  }

  function handleStatusCardClick(label: string) {
    const selectedStatus = label.toLowerCase().replaceAll(' ', '_');
    const nextStatus = appliedStatus === selectedStatus ? '' : selectedStatus;

    setStatusInput(nextStatus);
    setAppliedStatus(nextStatus);
    setRecipientPage(0);
    setActiveTab('recipients');
  }

  const hasActiveFilters = Boolean(appliedEmail || appliedStatus);
  const statusLower = analytics?.campaign_status.toLowerCase() ?? '';
  const isDraft = statusLower === 'draft';
  const isApprovedLive =
    campaign?.status.toLowerCase() === 'approved' &&
    campaign.approval_mode === 'live';
  const showSetupTab = isDraft || isApprovedLive;

  const statusItems = analytics
    ? [
        {
          label: 'Delivered',
          value: analytics.delivered,
          icon: CheckCircle2,
          color: 'text-emerald-600',
          background: 'bg-emerald-50',
        },
        {
          label: 'Sent',
          value: analytics.sent,
          icon: Send,
          color: 'text-blue-600',
          background: 'bg-blue-50',
        },
        {
          label: 'Pending',
          value: analytics.pending,
          icon: Clock,
          color: 'text-amber-600',
          background: 'bg-amber-50',
        },
        {
          label: 'Sending',
          value: analytics.sending,
          icon: Activity,
          color: 'text-indigo-600',
          background: 'bg-indigo-50',
        },
        {
          label: 'Delivery delayed',
          value: analytics.delivery_delayed,
          icon: Clock,
          color: 'text-orange-600',
          background: 'bg-orange-50',
        },
        {
          label: 'Bounced',
          value: analytics.bounced,
          icon: XCircle,
          color: 'text-red-600',
          background: 'bg-red-50',
        },
        {
          label: 'Complained',
          value: analytics.complained,
          icon: ShieldAlert,
          color: 'text-red-600',
          background: 'bg-red-50',
        },
        {
          label: 'Suppressed',
          value: analytics.suppressed,
          icon: ShieldAlert,
          color: 'text-slate-600',
          background: 'bg-slate-100',
        },
        {
          label: 'Retrying',
          value: analytics.retrying,
          icon: RefreshCw,
          color: 'text-amber-600',
          background: 'bg-amber-50',
        },
        {
          label: 'Failed',
          value: analytics.failed,
          icon: AlertCircle,
          color: 'text-red-600',
          background: 'bg-red-50',
        },
      ]
    : [];

  const recipientStart =
    recipientTotal === 0 ? 0 : recipientPage * RECIPIENT_PAGE_SIZE + 1;
  const recipientEnd = Math.min(
    (recipientPage + 1) * RECIPIENT_PAGE_SIZE,
    recipientTotal,
  );

  const showRecipientModal =
    recipientDetailLoading ||
    Boolean(recipientDetailError) ||
    Boolean(selectedRecipient);

  const lifecycleSteps = [
    { label: 'Recipients', done: recipientTotal > 0 },
    {
      label: 'Approved',
      done:
        statusLower === 'approved' ||
        statusLower === 'sent' ||
        statusLower === 'sending' ||
        statusLower === 'completed',
    },
    {
      label: 'Launched',
      done:
        statusLower === 'sent' ||
        statusLower === 'sending' ||
        statusLower === 'completed',
    },
  ];

  return (
    <DashboardShell
      title="Campaign Analytics"
      description="Monitor email delivery and campaign performance."
    >
      <div className="space-y-6">
        {loading ? (
          <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-slate-500">
            <RefreshCw size={28} className="animate-spin text-indigo-600" />
            <p className="text-sm">Loading campaign analytics...</p>
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-100 bg-red-50 p-6">
            <div className="flex items-center gap-2 text-red-700">
              <AlertCircle size={20} />
              <h3 className="font-semibold">Unable to load analytics</h3>
            </div>
            <p className="mt-2 text-sm text-red-600">{error}</p>
            <button
              type="button"
              onClick={() => void loadAnalytics()}
              className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
            >
              Retry
            </button>
          </div>
        ) : analytics ? (
          <>
            {/* Header + Lifecycle + Tabs */}
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <Link
                      href="/campaigns"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-800"
                    >
                      <ArrowLeft size={14} />
                      Back to campaigns
                    </Link>

                    <div className="flex flex-wrap items-center gap-3">
                      <h2 className="text-xl font-bold text-slate-900">
                        {analytics.campaign_name}
                      </h2>
                      <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold capitalize text-indigo-700 ring-1 ring-inset ring-indigo-200">
                        {analytics.campaign_status}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        void Promise.all([
                          loadAnalytics(),
                          loadCampaignDetails(),
                          loadRecipients(),
                        ])
                      }
                      disabled={loading || recipientsLoading}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                    >
                      <RefreshCw
                        size={15}
                        className={
                          loading || recipientsLoading ? 'animate-spin' : ''
                        }
                      />
                      Refresh
                    </button>

                    {isDraft && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('live-preview');
                          void handleApproveLiveCampaign();
                        }}
                        disabled={!canApproveLive || approvalLoading}
                        className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <CheckCircle2
                          size={15}
                          className={approvalLoading ? 'animate-spin' : ''}
                        />
                        {approvalLoading ? 'Approving...' : 'Approve Live'}
                      </button>
                    )}

                    {isApprovedLive && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('setup');
                          void handleLaunchLiveCampaign();
                        }}
                        disabled={
                          !campaign?.approved_recipient_count || launchLoading
                        }
                        className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Send
                          size={15}
                          className={launchLoading ? 'animate-spin' : ''}
                        />
                        {launchLoading ? 'Launching...' : 'Launch Live'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 text-xs">
                  {lifecycleSteps.map((step, idx) => (
                    <div key={step.label} className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium ${
                          step.done
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            step.done ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                        />
                        {step.label}
                      </span>
                      {idx < lifecycleSteps.length - 1 && (
                        <span className="text-slate-300">→</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div
                role="tablist"
                aria-label="Campaign analytics sections"
                className="flex gap-1 overflow-x-auto border-t border-slate-200 bg-slate-50 px-4 pt-2"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'overview'}
                  onClick={() => setActiveTab('overview')}
                  className={`inline-flex items-center gap-2 rounded-t-lg border-b-2 px-4 py-2.5 text-sm font-medium transition ${
                    activeTab === 'overview'
                      ? 'border-indigo-600 bg-white text-indigo-700'
                      : 'border-transparent text-slate-600 hover:bg-white/60 hover:text-slate-900'
                  }`}
                >
                  <BarChart3 size={16} />
                  Overview
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'recipients'}
                  onClick={() => setActiveTab('recipients')}
                  className={`inline-flex items-center gap-2 rounded-t-lg border-b-2 px-4 py-2.5 text-sm font-medium transition ${
                    activeTab === 'recipients'
                      ? 'border-indigo-600 bg-white text-indigo-700'
                      : 'border-transparent text-slate-600 hover:bg-white/60 hover:text-slate-900'
                  }`}
                >
                  <Users size={16} />
                  Recipients
                  <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-xs font-semibold text-slate-700">
                    {recipientTotal}
                  </span>
                </button>

                {showSetupTab && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'setup'}
                    onClick={() => setActiveTab('setup')}
                    className={`inline-flex items-center gap-2 rounded-t-lg border-b-2 px-4 py-2.5 text-sm font-medium transition ${
                      activeTab === 'setup'
                        ? 'border-indigo-600 bg-white text-indigo-700'
                        : 'border-transparent text-slate-600 hover:bg-white/60 hover:text-slate-900'
                    }`}
                  >
                    <SlidersHorizontal size={16} />
                    {isDraft ? 'Setup & Approval' : 'Live Launch'}
                  </button>
                )}

                {isDraft && (
                  <>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'email-preview'}
                      onClick={() => {
                        setActiveTab('email-preview');
                        if (!campaignPreview) void loadLivePreview();
                      }}
                      className={`inline-flex items-center gap-2 whitespace-nowrap rounded-t-lg border-b-2 px-4 py-2.5 text-sm font-medium transition ${
                        activeTab === 'email-preview'
                          ? 'border-indigo-600 bg-white text-indigo-700'
                          : 'border-transparent text-slate-600 hover:bg-white/60 hover:text-slate-900'
                      }`}
                    >
                      <Mail size={16} />
                      Personalized Email Preview
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'test-email'}
                      onClick={() => setActiveTab('test-email')}
                      className={`inline-flex items-center gap-2 whitespace-nowrap rounded-t-lg border-b-2 px-4 py-2.5 text-sm font-medium transition ${
                        activeTab === 'test-email'
                          ? 'border-indigo-600 bg-white text-indigo-700'
                          : 'border-transparent text-slate-600 hover:bg-white/60 hover:text-slate-900'
                      }`}
                    >
                      <Send size={16} />
                      Send Test Email
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'live-preview'}
                      onClick={() => {
                        setActiveTab('live-preview');
                        if (!campaignPreview || !liveValidation) {
                          void loadLivePreview();
                        }
                      }}
                      className={`inline-flex items-center gap-2 whitespace-nowrap rounded-t-lg border-b-2 px-4 py-2.5 text-sm font-medium transition ${
                        activeTab === 'live-preview'
                          ? 'border-indigo-600 bg-white text-indigo-700'
                          : 'border-transparent text-slate-600 hover:bg-white/60 hover:text-slate-900'
                      }`}
                    >
                      <Activity size={16} />
                      Live Campaign Preview
                    </button>
                  </>
                )}
              </div>
            </section>

            {/* Dismissible Feedback Banners */}
            {approvalSuccess && (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={18} />
                  <span>{approvalSuccess}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setApprovalSuccess(null)}
                  aria-label="Dismiss approval notice"
                  className="rounded p-1 text-emerald-700 hover:bg-emerald-100"
                >
                  <X size={15} />
                </button>
              </div>
            )}

            {launchSuccess && (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={18} />
                  <span>{launchSuccess}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setLaunchSuccess(null)}
                  aria-label="Dismiss launch notice"
                  className="rounded p-1 text-emerald-700 hover:bg-emerald-100"
                >
                  <X size={15} />
                </button>
              </div>
            )}

            {/* TAB 1: OVERVIEW */}
            {activeTab === 'overview' && (
              <div className="space-y-6">
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                  <StatCard
                    title="Total Recipients"
                    value={analytics.total_recipients}
                    description="Total recipients in this campaign."
                    icon={Mail}
                  />
                  <StatCard
                    title="Delivered"
                    value={analytics.delivered}
                    description="Emails confirmed as delivered by Resend."
                    icon={CheckCircle2}
                  />
                  <StatCard
                    title="Delivery Rate"
                    value={`${analytics.delivery_rate.toFixed(2)}%`}
                    description="Delivered recipients divided by all recipients."
                    icon={Send}
                  />
                  <StatCard
                    title="Failure Rate"
                    value={`${analytics.failure_rate.toFixed(2)}%`}
                    description="Bounced, complained, and failed recipients."
                    icon={AlertCircle}
                  />
                </div>

                <section className="rounded-xl border border-slate-200 bg-white p-6">
                  <h3 className="font-semibold text-slate-900">
                    Delivery Performance
                  </h3>
                  <div className="mt-5 grid gap-6 sm:grid-cols-2">
                    <div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium text-slate-600">
                          Delivery rate
                        </span>
                        <span className="font-semibold text-emerald-600">
                          {analytics.delivery_rate.toFixed(2)}%
                        </span>
                      </div>
                      <div
                        className="mt-2 h-3 overflow-hidden rounded-full bg-slate-100"
                        role="progressbar"
                        aria-label="Delivery rate"
                        aria-valuenow={analytics.delivery_rate}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all"
                          style={{
                            width: `${Math.min(100, Math.max(0, analytics.delivery_rate))}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium text-slate-600">
                          Failure rate
                        </span>
                        <span className="font-semibold text-red-600">
                          {analytics.failure_rate.toFixed(2)}%
                        </span>
                      </div>
                      <div
                        className="mt-2 h-3 overflow-hidden rounded-full bg-slate-100"
                        role="progressbar"
                        aria-label="Failure rate"
                        aria-valuenow={analytics.failure_rate}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className="h-full rounded-full bg-red-500 transition-all"
                          style={{
                            width: `${Math.min(100, Math.max(0, analytics.failure_rate))}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </section>

                <section>
                  <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-lg font-semibold text-slate-900">
                      Recipient Status Breakdown
                    </h3>
                    <p className="text-xs text-slate-500">
                      Click any status to view filtered recipients.
                    </p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                    {statusItems.map((item) => {
                      const Icon = item.icon;
                      const selectedStatus = item.label
                        .toLowerCase()
                        .replaceAll(' ', '_');
                      const isSelected = appliedStatus === selectedStatus;

                      return (
                        <button
                          key={item.label}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => handleStatusCardClick(item.label)}
                          className={`w-full rounded-xl border bg-white p-5 text-left transition hover:border-indigo-300 hover:shadow-sm ${
                            isSelected
                              ? 'border-indigo-400 ring-2 ring-indigo-100'
                              : 'border-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium text-slate-500">
                              {item.label}
                            </span>
                            <div
                              className={`rounded-lg p-2 ${item.background} ${item.color}`}
                            >
                              <Icon size={18} />
                            </div>
                          </div>
                          <p className="mt-3 text-2xl font-bold text-slate-900">
                            {item.value}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}

            {/* TAB 2: RECIPIENTS */}
            {activeTab === 'recipients' && (
              <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-6">
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900">
                      Campaign Recipients
                    </h3>
                    <p className="mt-1 text-sm text-slate-500">
                      Individual email delivery records.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void loadRecipients()}
                    disabled={recipientsLoading}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <RefreshCw
                      size={15}
                      className={recipientsLoading ? 'animate-spin' : ''}
                    />
                    Refresh recipients
                  </button>
                </div>

                <form
                  onSubmit={handleSearch}
                  className="grid gap-3 border-b border-slate-200 bg-slate-50 p-6 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_220px_auto_auto]"
                >
                  <div>
                    <label
                      htmlFor="recipient-email"
                      className="mb-1.5 block text-sm font-medium text-slate-700"
                    >
                      Recipient email
                    </label>
                    <div className="relative">
                      <Search
                        size={17}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                      <input
                        id="recipient-email"
                        type="text"
                        value={emailInput}
                        onChange={(event) => setEmailInput(event.target.value)}
                        placeholder="Search by email..."
                        className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="recipient-status"
                      className="mb-1.5 block text-sm font-medium text-slate-700"
                    >
                      Delivery status
                    </label>
                    <select
                      id="recipient-status"
                      value={statusInput}
                      onChange={(event) => setStatusInput(event.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                    >
                      <option value="">All statuses</option>
                      {RECIPIENT_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {formatStatus(status).replace(/\b\w/g, (char) =>
                            char.toUpperCase(),
                          )}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-end">
                    <button
                      type="submit"
                      disabled={recipientsLoading}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Filter size={16} />
                      Search
                    </button>
                  </div>

                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Clear filters
                    </button>
                  </div>
                </form>

                {hasActiveFilters && (
                  <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-6 py-3 text-sm text-slate-500">
                    <span>Active filters:</span>
                    {appliedEmail && (
                      <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700">
                        Email: {appliedEmail}
                      </span>
                    )}
                    {appliedStatus && (
                      <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium capitalize text-indigo-700">
                        Status: {formatStatus(appliedStatus)}
                      </span>
                    )}
                  </div>
                )}

                {recipientsLoading ? (
                  <div className="flex min-h-40 items-center justify-center gap-3 text-sm text-slate-500">
                    <RefreshCw
                      size={20}
                      className="animate-spin text-indigo-600"
                    />
                    Loading recipients...
                  </div>
                ) : recipientsError ? (
                  <div className="p-6">
                    <div className="flex items-center gap-2 text-red-700">
                      <AlertCircle size={18} />
                      <p className="text-sm font-medium">
                        Unable to load recipients
                      </p>
                    </div>
                    <p className="mt-2 text-sm text-red-600">
                      {recipientsError}
                    </p>
                    <button
                      type="button"
                      onClick={() => void loadRecipients()}
                      className="mt-3 rounded-lg bg-red-600 px-4 py-2 text-sm text-white hover:bg-red-700"
                    >
                      Retry
                    </button>
                  </div>
                ) : recipients.length === 0 ? (
                  <div className="flex min-h-40 flex-col items-center justify-center gap-2 text-slate-500">
                    <Mail size={28} />
                    <p className="text-sm">
                      {hasActiveFilters
                        ? 'No recipients match your filters.'
                        : 'No recipients found.'}
                    </p>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={handleClearFilters}
                        className="mt-1 text-sm font-medium text-indigo-600 hover:text-indigo-800"
                      >
                        Clear filters
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[850px] text-left text-sm">
                        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                          <tr>
                            <th className="px-6 py-4 font-semibold">
                              Recipient
                            </th>
                            <th className="px-6 py-4 font-semibold">Status</th>
                            <th className="px-6 py-4 font-semibold">Sent at</th>
                            <th className="px-6 py-4 font-semibold">
                              Last updated
                            </th>
                            <th className="px-6 py-4 font-semibold">Details</th>
                          </tr>
                        </thead>

                        <tbody className="divide-y divide-slate-100">
                          {recipients.map((recipient) => (
                            <tr
                              key={recipient.id}
                              className="hover:bg-slate-50"
                            >
                              <td className="px-6 py-4">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void loadRecipientDetails(recipient.id)
                                  }
                                  className="font-medium text-indigo-600 hover:text-indigo-800 hover:underline"
                                >
                                  {recipient.recipient_email}
                                </button>
                              </td>

                              <td className="px-6 py-4">
                                <span
                                  className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${getStatusStyles(recipient.status)}`}
                                >
                                  {formatStatus(recipient.status)}
                                </span>
                              </td>

                              <td className="whitespace-nowrap px-6 py-4 text-slate-600">
                                {formatDate(recipient.sent_at)}
                              </td>

                              <td className="whitespace-nowrap px-6 py-4 text-slate-600">
                                {formatDate(recipient.updated_at)}
                              </td>

                              <td className="max-w-xs px-6 py-4 text-slate-600">
                                {recipient.error_message ? (
                                  <span
                                    className="block truncate text-red-600"
                                    title={recipient.error_message}
                                  >
                                    {recipient.error_message}
                                  </span>
                                ) : (
                                  '—'
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-6 py-4">
                      <p className="text-sm text-slate-500">
                        Showing {recipientStart}–{recipientEnd} of{' '}
                        {recipientTotal} recipients
                      </p>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setRecipientPage((page) => Math.max(0, page - 1))
                          }
                          disabled={recipientPage === 0 || recipientsLoading}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <ChevronLeft size={16} />
                          Previous
                        </button>

                        <span className="px-2 text-sm text-slate-500">
                          Page {recipientPage + 1}
                        </span>

                        <button
                          type="button"
                          onClick={() => setRecipientPage((page) => page + 1)}
                          disabled={!recipientHasNext || recipientsLoading}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Next
                          <ChevronRight size={16} />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </section>
            )}

            {/* TAB 3: SETUP & LAUNCH */}
            {activeTab === 'setup' && showSetupTab && (
              <div className="space-y-6">
                {isDraft && (
                  <>
                    <CampaignRecipientPicker
                      campaignId={campaignId}
                      onRecipientsAdded={handleRecipientsAdded}
                    />
                  </>
                )}

                {isApprovedLive && campaign && (
                  <section className="rounded-xl border border-indigo-200 bg-white p-6">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <Send size={20} className="text-indigo-600" />
                          <h3 className="text-lg font-semibold text-slate-900">
                            Live Campaign Launch
                          </h3>
                        </div>
                        <p className="mt-2 text-sm text-slate-500">
                          This campaign has been approved for live sending.
                        </p>
                      </div>

                      <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700">
                        Approved for live
                      </span>
                    </div>

                    <div className="mt-6 grid gap-4 sm:grid-cols-2">
                      <div className="rounded-lg bg-slate-50 p-4">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                          Email subject
                        </p>
                        <p className="mt-2 font-medium text-slate-900">
                          {campaign.subject}
                        </p>
                      </div>

                      <div className="rounded-lg bg-slate-50 p-4">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                          Approved recipients
                        </p>
                        <p className="mt-2 text-2xl font-bold text-slate-900">
                          {campaign.approved_recipient_count ?? 0}
                        </p>
                      </div>
                    </div>

                    {campaignError && (
                      <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
                        <p className="text-sm text-red-700">{campaignError}</p>
                      </div>
                    )}

                    {launchError && (
                      <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
                        <div className="flex items-center gap-2 text-red-700">
                          <AlertCircle size={18} />
                          <p className="text-sm font-medium">{launchError}</p>
                        </div>
                      </div>
                    )}

                    <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          Ready to launch
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Launching queues real emails through Resend.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleLaunchLiveCampaign()}
                        disabled={
                          launchLoading ||
                          campaignLoading ||
                          !campaign.approved_recipient_count
                        }
                        className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {launchLoading ? (
                          <RefreshCw size={16} className="animate-spin" />
                        ) : (
                          <Send size={16} />
                        )}
                        {launchLoading
                          ? 'Launching...'
                          : 'Launch Live Campaign'}
                      </button>
                    </div>
                  </section>
                )}
              </div>
            )}
            {/* TAB: PERSONALIZED EMAIL PREVIEW */}
            {activeTab === 'email-preview' && isDraft && (
              <div className="space-y-6">
                <section className="rounded-xl border border-slate-200 bg-white p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-semibold text-slate-900">
                        Personalized Email Preview
                      </h3>
                      <p className="mt-1 text-sm text-slate-500">
                        Review the rendered subject and message before sending a
                        test or approving the campaign.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadLivePreview()}
                      disabled={previewLoading}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <RefreshCw
                        size={15}
                        className={previewLoading ? 'animate-spin' : ''}
                      />
                      Refresh preview
                    </button>
                  </div>

                  {previewLoading && !campaignPreview ? (
                    <div className="mt-5 flex min-h-28 items-center justify-center gap-3 text-sm text-slate-500">
                      <RefreshCw
                        size={20}
                        className="animate-spin text-indigo-600"
                      />
                      Loading personalized email preview...
                    </div>
                  ) : previewError ? (
                    <div className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4">
                      <p className="text-sm text-red-700">{previewError}</p>
                    </div>
                  ) : campaignPreview ? (
                    <div className="mt-5 rounded-xl border border-slate-200 bg-white p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-semibold text-slate-900">
                          Personalized Email Preview
                        </h4>

                        {campaignPreview.sample_render?.complete ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                            <CheckCircle2 size={15} />
                            All variables populated
                          </span>
                        ) : null}
                      </div>

                      <p className="mt-2 text-xs text-slate-500">
                        Sample recipient:{' '}
                        {campaignPreview.sample_render?.station_name ||
                          'Test recipient / no linked station'}
                      </p>

                      <div className="mt-5 border-t border-slate-100 pt-4">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                          Email subject
                        </p>
                        <p className="mt-2 break-words font-medium text-slate-900">
                          {campaignPreview.sample_render?.subject ??
                            campaignPreview.subject}
                        </p>
                      </div>

                      {campaignPreview.sample_render && (
                        <div className="mt-5 border-t border-slate-100 pt-4">
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                            Email message
                          </p>
                          <div className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-4 text-sm leading-6 text-slate-700">
                            {campaignPreview.sample_render.message}
                          </div>
                        </div>
                      )}

                      {(campaignPreview.sample_render?.missing_variables
                        .length ?? 0) > 0 && (
                        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4">
                          <div className="flex items-start gap-2 text-amber-800">
                            <AlertCircle
                              size={18}
                              className="mt-0.5 shrink-0"
                            />
                            <div>
                              <p className="text-sm font-medium">
                                Some template variables are missing
                              </p>
                              <p className="mt-1 text-sm">
                                {campaignPreview.sample_render?.missing_variables.join(
                                  ', ',
                                )}
                              </p>
                              <p className="mt-1 text-xs">
                                Add the missing values before launching the
                                campaign.
                              </p>
                            </div>
                          </div>
                        </div>
                      )}

                      <p className="mt-4 text-xs text-slate-500">
                        This is a sample for one eligible recipient. Each
                        station receives its own personalized values. The
                        unsubscribe link is appended automatically when the
                        email is sent.
                      </p>
                    </div>
                  ) : (
                    <p className="mt-5 text-sm text-slate-500">
                      The personalized preview is not available yet. Refresh to
                      try again.
                    </p>
                  )}
                </section>
              </div>
            )}

            {/* TAB: SEND TEST EMAIL */}
            {activeTab === 'test-email' && isDraft && (
              <div className="space-y-6">
                <section className="rounded-xl border border-slate-200 bg-white p-6">
                  <div className="flex items-start gap-3">
                    <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
                      <Mail size={20} />
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold text-slate-900">
                        Send Test Email
                      </h3>
                      <p className="mt-1 text-sm text-slate-500">
                        Send one real test email to an address you control. This
                        does not send to campaign recipients or launch the
                        campaign.
                      </p>
                    </div>
                  </div>

                  <form
                    onSubmit={handleSendTestEmail}
                    className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end"
                  >
                    <div className="flex-1">
                      <label
                        htmlFor="campaign-test-email"
                        className="mb-1.5 block text-sm font-medium text-slate-700"
                      >
                        Test recipient email
                      </label>
                      <input
                        id="campaign-test-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={testEmail}
                        onChange={(event) => {
                          setTestEmail(event.target.value);
                          setTestEmailError(null);
                          setTestEmailSuccess(null);
                        }}
                        placeholder="you@example.com"
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={testEmailLoading || !testEmail.trim()}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {testEmailLoading ? (
                        <RefreshCw size={16} className="animate-spin" />
                      ) : (
                        <Send size={16} />
                      )}
                      {testEmailLoading ? 'Sending test...' : 'Send Test Email'}
                    </button>
                  </form>

                  {testEmailError && (
                    <div
                      role="alert"
                      className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4"
                    >
                      <div className="flex items-center gap-2 text-red-700">
                        <AlertCircle size={18} />
                        <p className="text-sm">{testEmailError}</p>
                      </div>
                    </div>
                  )}

                  {testEmailSuccess && (
                    <div
                      role="status"
                      className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4"
                    >
                      <div className="flex items-start gap-2 text-emerald-700">
                        <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
                        <p className="break-all text-sm">{testEmailSuccess}</p>
                      </div>
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* TAB: LIVE CAMPAIGN PREVIEW */}
            {activeTab === 'live-preview' && isDraft && (
              <div className="space-y-6">
                <section className="rounded-xl border border-slate-200 bg-white p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h3 className="text-lg font-semibold text-slate-900">
                        Live Campaign Preview
                      </h3>
                      <p className="mt-1 text-sm text-slate-500">
                        Review recipient eligibility before approving this
                        campaign for live sending.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => void loadLivePreview()}
                      disabled={previewLoading}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <RefreshCw
                        size={15}
                        className={previewLoading ? 'animate-spin' : ''}
                      />
                      Refresh preview
                    </button>
                  </div>

                  {previewLoading && !campaignPreview ? (
                    <div className="flex min-h-32 items-center justify-center gap-3 text-sm text-slate-500">
                      <RefreshCw
                        size={20}
                        className="animate-spin text-indigo-600"
                      />
                      Loading campaign preview...
                    </div>
                  ) : previewError ? (
                    <div className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4">
                      <p className="text-sm text-red-700">{previewError}</p>
                    </div>
                  ) : campaignPreview ? (
                    <>
                      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <div className="rounded-xl border border-slate-200 p-4">
                          <p className="text-sm text-slate-500">
                            Total recipients
                          </p>
                          <p className="mt-2 text-2xl font-bold text-slate-900">
                            {campaignPreview.total_recipients}
                          </p>
                        </div>

                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                          <p className="text-sm text-emerald-700">
                            Eligible recipients
                          </p>
                          <p className="mt-2 text-2xl font-bold text-emerald-800">
                            {campaignPreview.eligible_recipients}
                          </p>
                        </div>

                        <div className="rounded-xl border border-red-200 bg-red-50 p-4">
                          <p className="text-sm text-red-700">
                            Suppressed recipients
                          </p>
                          <p className="mt-2 text-2xl font-bold text-red-800">
                            {campaignPreview.suppressed_recipients}
                          </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 p-4">
                          <p className="text-sm text-slate-500">
                            Station recipients
                          </p>
                          <p className="mt-2 text-2xl font-bold text-slate-900">
                            {campaignPreview.station_recipients}
                          </p>
                        </div>
                      </div>

                      <div className="mt-5 space-y-3">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-slate-600">
                            Test recipients
                          </span>
                          <span className="font-semibold text-slate-900">
                            {campaignPreview.test_recipients}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-sm">
                          <span className="text-slate-600">
                            Live validation
                          </span>
                          {liveValidation?.valid ? (
                            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                              <CheckCircle2 size={16} />
                              Passed
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 font-medium text-red-700">
                              <XCircle size={16} />
                              Not passed
                            </span>
                          )}
                        </div>
                      </div>

                      {validationError && (
                        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4">
                          <div className="flex items-start gap-2 text-amber-800">
                            <AlertCircle
                              size={18}
                              className="mt-0.5 shrink-0"
                            />
                            <p className="text-sm">{validationError}</p>
                          </div>
                        </div>
                      )}

                      {campaignPreview.suppressed_recipients > 0 && (
                        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
                          <div className="flex items-start gap-2 text-red-700">
                            <ShieldAlert
                              size={18}
                              className="mt-0.5 shrink-0"
                            />
                            <p className="text-sm">
                              This campaign contains globally suppressed
                              recipients. Resolve or remove them before
                              approval.
                            </p>
                          </div>
                        </div>
                      )}

                      {campaignPreview.test_recipients > 0 && (
                        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4">
                          <p className="text-sm text-amber-800">
                            Live campaigns cannot contain test recipients.
                            Remove the test recipients before approval.
                          </p>
                        </div>
                      )}

                      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5">
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {canApproveLive
                              ? 'Ready for live approval'
                              : 'Live approval unavailable'}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            Approval does not send emails. Launch requires a
                            separate confirmation.
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleApproveLiveCampaign()}
                          disabled={
                            previewLoading || approvalLoading || !canApproveLive
                          }
                          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {approvalLoading ? (
                            <RefreshCw size={16} className="animate-spin" />
                          ) : (
                            <CheckCircle2 size={16} />
                          )}
                          {approvalLoading
                            ? 'Approving...'
                            : 'Approve Live Campaign'}
                        </button>
                      </div>

                      {approvalError && (
                        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
                          <p className="text-sm text-red-700">
                            {approvalError}
                          </p>
                        </div>
                      )}
                    </>
                  ) : null}
                </section>
              </div>
            )}
          </>
        ) : null}
      </div>

      {showRecipientModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeRecipientDetails();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="recipient-modal-title"
            className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                  Campaign recipient
                </p>
                <h2
                  id="recipient-modal-title"
                  className="mt-1 text-xl font-bold text-slate-900"
                >
                  Recipient Details
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Delivery information and provider response.
                </p>
              </div>

              <button
                type="button"
                onClick={closeRecipientDetails}
                aria-label="Close recipient details"
                className="rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              >
                <X size={19} />
              </button>
            </div>

            {recipientDetailLoading ? (
              <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-slate-500">
                <RefreshCw size={28} className="animate-spin text-indigo-600" />
                <p className="text-sm">Loading recipient details...</p>
              </div>
            ) : recipientDetailError ? (
              <div className="p-6">
                <div className="rounded-xl border border-red-100 bg-red-50 p-5">
                  <div className="flex items-center gap-2 text-red-700">
                    <AlertCircle size={20} />
                    <h3 className="font-semibold">Unable to load recipient</h3>
                  </div>
                  <p className="mt-2 break-words text-sm text-red-600">
                    {recipientDetailError}
                  </p>
                </div>

                <div className="mt-5 flex justify-end">
                  <button
                    type="button"
                    onClick={closeRecipientDetails}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : selectedRecipient ? (
              <>
                <div className="space-y-6 p-6">
                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Recipient email
                    </p>
                    <p className="mt-2 break-all text-base font-semibold text-slate-900">
                      {selectedRecipient.recipient_email}
                    </p>
                    <div className="mt-3">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${getStatusStyles(selectedRecipient.status)}`}
                      >
                        {formatStatus(selectedRecipient.status)}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h3 className="mb-4 text-sm font-semibold text-slate-900">
                      Delivery information
                    </h3>

                    <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                          Recipient ID
                        </p>
                        <p className="mt-1 break-all text-sm text-slate-700">
                          {selectedRecipient.id}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                          Campaign ID
                        </p>
                        <p className="mt-1 break-all text-sm text-slate-700">
                          {selectedRecipient.campaign_id}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                          Station ID
                        </p>
                        <p className="mt-1 break-all text-sm text-slate-700">
                          {selectedRecipient.station_id || '—'}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                          Sent at
                        </p>
                        <p className="mt-1 text-sm text-slate-700">
                          {formatDate(selectedRecipient.sent_at)}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                          Created at
                        </p>
                        <p className="mt-1 text-sm text-slate-700">
                          {formatDate(selectedRecipient.created_at)}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                          Last updated
                        </p>
                        <p className="mt-1 text-sm text-slate-700">
                          {formatDate(selectedRecipient.updated_at)}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div>
                    <h3 className="mb-2 text-sm font-semibold text-slate-900">
                      Provider message ID
                    </h3>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <p className="break-all font-mono text-xs text-slate-600">
                        {selectedRecipient.provider_message_id || '—'}
                      </p>
                    </div>
                  </div>

                  <div>
                    <h3 className="mb-2 text-sm font-semibold text-slate-900">
                      Error details
                    </h3>
                    {selectedRecipient.error_message ? (
                      <div className="rounded-lg border border-red-100 bg-red-50 p-4">
                        <p className="break-words text-sm text-red-700">
                          {selectedRecipient.error_message}
                        </p>
                      </div>
                    ) : (
                      <p className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-500">
                        No error recorded.
                      </p>
                    )}
                  </div>

                  {retrySuccess && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                      <div className="flex items-center gap-2 text-emerald-700">
                        <CheckCircle2 size={18} />
                        <p className="text-sm font-medium">{retrySuccess}</p>
                      </div>
                    </div>
                  )}

                  {retryError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-4">
                      <div className="flex items-center gap-2 text-red-700">
                        <AlertCircle size={18} />
                        <p className="text-sm font-medium">{retryError}</p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
                  <div>
                    {selectedRecipient.status.toLowerCase() === 'failed' &&
                      !selectedRecipient.station_id && (
                        <button
                          type="button"
                          onClick={() => void handleRetryRecipient()}
                          disabled={retryLoading}
                          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <RefreshCw
                            size={16}
                            className={retryLoading ? 'animate-spin' : ''}
                          />
                          {retryLoading
                            ? 'Queueing retry...'
                            : 'Retry recipient'}
                        </button>
                      )}
                  </div>

                  <button
                    type="button"
                    onClick={closeRecipientDetails}
                    disabled={retryLoading}
                    className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-slate-700 disabled:opacity-50"
                  >
                    Close
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
