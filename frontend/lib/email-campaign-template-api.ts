import { apiRequest } from './api';

export interface EmailCampaignTemplate {
  id: string;
  name: string;
  category: string;
  description: string | null;
  subject: string;
  message: string;
  is_system: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface EmailCampaignTemplateList {
  items: EmailCampaignTemplate[];
  total: number;
}

export interface EmailCampaignTemplateCreate {
  name: string;
  category: string;
  description?: string | null;
  subject: string;
  message: string;
}

export interface EmailCampaignTemplateUpdate {
  name?: string;
  category?: string;
  description?: string | null;
  subject?: string;
  message?: string;
  is_active?: boolean;
}

export interface EmailCampaignTemplatePreview {
  subject: string;
  message: string;
  variables: string[];
  missing_variables: string[];
  complete: boolean;
}

export interface EmailCampaignTemplatePreviewRequest {
  values: Record<string, string>;
}

const BASE_ENDPOINT = '/email-campaign-templates';

export function getEmailCampaignTemplates(
  category?: string,
  includeInactive = false,
): Promise<EmailCampaignTemplateList> {
  const params = new URLSearchParams();

  if (category) {
    params.set('category', category);
  }

  if (includeInactive) {
    params.set('include_inactive', 'true');
  }

  const query = params.toString();

  return apiRequest<EmailCampaignTemplateList>(
    `${BASE_ENDPOINT}${query ? `?${query}` : ''}`,
  );
}

export function getEmailCampaignTemplate(
  templateId: string,
): Promise<EmailCampaignTemplate> {
  return apiRequest<EmailCampaignTemplate>(`${BASE_ENDPOINT}/${templateId}`);
}

export function createEmailCampaignTemplate(
  data: EmailCampaignTemplateCreate,
): Promise<EmailCampaignTemplate> {
  return apiRequest<EmailCampaignTemplate>(BASE_ENDPOINT, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function updateEmailCampaignTemplate(
  templateId: string,
  data: EmailCampaignTemplateUpdate,
): Promise<EmailCampaignTemplate> {
  return apiRequest<EmailCampaignTemplate>(`${BASE_ENDPOINT}/${templateId}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export function deactivateEmailCampaignTemplate(
  templateId: string,
): Promise<EmailCampaignTemplate> {
  return apiRequest<EmailCampaignTemplate>(`${BASE_ENDPOINT}/${templateId}`, {
    method: 'DELETE',
  });
}

export function previewEmailCampaignTemplate(
  templateId: string,
  data: EmailCampaignTemplatePreviewRequest,
): Promise<EmailCampaignTemplatePreview> {
  return apiRequest<EmailCampaignTemplatePreview>(
    `${BASE_ENDPOINT}/${templateId}/preview`,
    {
      method: 'POST',
      body: JSON.stringify(data),
    },
  );
}
