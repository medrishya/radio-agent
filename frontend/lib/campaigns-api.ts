import { apiRequest } from './api';

export interface CampaignAnalytics {
  campaign_id: string;
  campaign_name: string;
  campaign_status: string;

  total_recipients: number;
  pending: number;
  sending: number;
  sent: number;
  delivered: number;
  delivery_delayed: number;
  bounced: number;
  complained: number;
  suppressed: number;
  retrying: number;
  failed: number;

  delivery_rate: number;
  failure_rate: number;
}

export interface EmailCampaign {
  id: string;
  name: string;
  subject: string;
  message: string;
  template_variables: Record<string, string>;
  status: string;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  completed_at: string | null;
  approved_at: string | null;
  approval_mode: string | null;
  approved_recipient_count: number | null;
}

export interface CreateCampaignRequest {
  name: string;
  subject: string;
  message: string;
  template_variables?: Record<string, string>;
}

export interface CampaignListResponse {
  items: EmailCampaign[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
    has_next: boolean;
  };
}

export async function createCampaign(
  data: CreateCampaignRequest,
): Promise<EmailCampaign> {
  return apiRequest<EmailCampaign>('/email-campaigns', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function getCampaigns(
  limit = 20,
  offset = 0,
): Promise<CampaignListResponse> {
  return apiRequest<CampaignListResponse>(
    `/email-campaigns?limit=${limit}&offset=${offset}`,
  );
}

export async function getCampaignAnalytics(
  campaignId: string,
): Promise<CampaignAnalytics> {
  return apiRequest<CampaignAnalytics>(
    `/email-campaigns/${campaignId}/analytics`,
  );
}

export async function getCampaign(campaignId: string): Promise<EmailCampaign> {
  return apiRequest<EmailCampaign>(`/email-campaigns/${campaignId}`);
}

export interface CampaignRecipient {
  id: string;
  campaign_id: string;
  station_id: string | null;
  recipient_email: string;
  status: string;
  provider_message_id: string | null;
  error_message: string | null;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CampaignRecipientsResponse {
  items: CampaignRecipient[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
    has_next: boolean;
  };
}

export async function getCampaignRecipients(
  campaignId: string,
  limit = 10,
  offset = 0,
  email?: string,
  recipientStatus?: string,
): Promise<CampaignRecipientsResponse> {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });

  if (email?.trim()) {
    params.set('email', email.trim());
  }

  if (recipientStatus) {
    params.set('status', recipientStatus);
  }

  return apiRequest<CampaignRecipientsResponse>(
    `/email-campaigns/${campaignId}/recipients?${params.toString()}`,
  );
}

export async function getCampaignRecipient(
  campaignId: string,
  recipientId: string,
): Promise<CampaignRecipient> {
  return apiRequest<CampaignRecipient>(
    `/email-campaigns/${campaignId}/recipients/${recipientId}`,
  );
}

export interface RetryCampaignRecipientResponse {
  queued: boolean;
  campaign_id: string;
  recipient_id: string;
  status: string;
  message: string;
  task_id: string;
}

export async function retryCampaignRecipient(
  campaignId: string,
  recipientId: string,
): Promise<RetryCampaignRecipientResponse> {
  return apiRequest<RetryCampaignRecipientResponse>(
    `/email-campaigns/${campaignId}/recipients/${recipientId}/retry`,
    {
      method: 'POST',
    },
  );
}

export interface AddCampaignRecipientsRequest {
  station_ids: string[];
}

export interface AddCampaignRecipientsResponse {
  added: number;
  skipped: number;
}

export async function addCampaignRecipients(
  campaignId: string,
  stationIds: string[],
): Promise<AddCampaignRecipientsResponse> {
  return apiRequest<AddCampaignRecipientsResponse>(
    `/email-campaigns/${campaignId}/recipients`,
    {
      method: 'POST',
      body: JSON.stringify({
        station_ids: stationIds,
      }),
    },
  );
}

// -----------------------------------------------------------------------------
// Live campaign preview and validation
// -----------------------------------------------------------------------------

export interface LiveCampaignValidation {
  valid: boolean;
  eligible_recipients: number;
  station_recipients: number;
  [key: string]: unknown;
}

export interface CampaignPreview {
  campaign_id?: string;
  campaign_name: string;
  subject: string;
  total_recipients: number;
  eligible_recipients: number;
  suppressed_recipients: number;
  station_recipients: number;
  test_recipients: number;
  ready_for_approval: boolean;

  sample_render?: {
    station_name: string | null;
    subject: string;
    message: string;
    variables: string[];
    missing_variables: string[];
    complete: boolean;
  };
}

export async function validateLiveCampaign(
  campaignId: string,
): Promise<LiveCampaignValidation> {
  return apiRequest<LiveCampaignValidation>(
    `/email-campaigns/${campaignId}/validate-live`,
  );
}

export async function previewCampaign(
  campaignId: string,
): Promise<CampaignPreview> {
  return apiRequest<CampaignPreview>(`/email-campaigns/${campaignId}/preview`);
}

// -----------------------------------------------------------------------------
// Campaign approval
// -----------------------------------------------------------------------------

export interface ApproveCampaignRequest {
  mode: 'test_only' | 'live';
  expected_recipient_count: number;
}

export interface ApproveCampaignResponse {
  campaign_id: string;
  status: string;
  approval_mode: string;
  approved_recipient_count: number;
  approved_at?: string | null;
}

export async function approveCampaign(
  campaignId: string,
  data: ApproveCampaignRequest,
): Promise<ApproveCampaignResponse> {
  return apiRequest<ApproveCampaignResponse>(
    `/email-campaigns/${campaignId}/approve`,
    {
      method: 'POST',
      body: JSON.stringify(data),
    },
  );
}

// -----------------------------------------------------------------------------
// Live campaign launch
// -----------------------------------------------------------------------------

export interface LaunchLiveCampaignResponse {
  campaign_id: string;
  status: string;
  approval_mode: string;
  approved_recipient_count: number;
  queued: boolean;
  task_id: string;
  message: string;
}

export async function launchLiveCampaign(
  campaignId: string,
): Promise<LaunchLiveCampaignResponse> {
  return apiRequest<LaunchLiveCampaignResponse>(
    `/email-campaigns/${campaignId}/launch-live`,
    {
      method: 'POST',
    },
  );
}

export interface SendTestEmailResponse {
  message: string;
  provider_message_id: string;
}

export async function sendTestCampaignEmail(
  campaignId: string,
  recipient: string,
): Promise<SendTestEmailResponse> {
  return apiRequest<SendTestEmailResponse>(
    `/email-campaigns/${campaignId}/test`,
    {
      method: 'POST',
      body: JSON.stringify({
        recipient: recipient.trim(),
      }),
    },
  );
}
