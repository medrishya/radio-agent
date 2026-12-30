import { apiRequest } from '@/lib/api';
import type {
  ResearchJob,
  ResearchJobCreate,
  PaginationMetadata,
} from '@/types/research';

export async function startResearch(
  data: ResearchJobCreate,
): Promise<ResearchJob> {
  return apiRequest<ResearchJob>('/research', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function getResearchJob(jobId: string): Promise<ResearchJob> {
  return apiRequest<ResearchJob>(`/research/${jobId}`);
}

export async function cancelResearch(jobId: string): Promise<ResearchJob> {
  return apiRequest<ResearchJob>(`/research/${jobId}/cancel`, {
    method: 'POST',
  });
}

export interface ResearchJobListResponse {
  items: ResearchJob[];
  pagination: PaginationMetadata;
}

export async function getResearchJobs(
  limit = 10,
  offset = 0,
): Promise<ResearchJobListResponse> {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });

  return apiRequest<ResearchJobListResponse>(`/research?${params.toString()}`);
}
