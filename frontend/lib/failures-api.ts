import { apiRequest } from '@/lib/api';

import type {
  ResearchFailure,
  ResearchFailureListResponse,
  ResearchFailureRetryResponse,
  FailureStatus,
} from '@/types/research';

interface GetFailuresParams {
  jobId?: string;
  status?: FailureStatus;
  limit?: number;
  offset?: number;
}

export async function getFailures(
  params: GetFailuresParams = {},
): Promise<ResearchFailureListResponse> {
  const searchParams = new URLSearchParams();

  if (params.jobId) {
    searchParams.set('job_id', params.jobId);
  }

  if (params.status) {
    searchParams.set('status_filter', params.status);
  }

  if (params.limit !== undefined) {
    searchParams.set('limit', String(params.limit));
  }

  if (params.offset !== undefined) {
    searchParams.set('offset', String(params.offset));
  }

  const query = searchParams.toString();

  return apiRequest<ResearchFailureListResponse>(
    `/failures${query ? `?${query}` : ''}`,
  );
}

export async function getFailure(failureId: string): Promise<ResearchFailure> {
  return apiRequest<ResearchFailure>(`/failures/${failureId}`);
}

export async function retryFailure(
  failureId: string,
): Promise<ResearchFailureRetryResponse> {
  return apiRequest<ResearchFailureRetryResponse>(
    `/failures/${failureId}/retry`,
    {
      method: 'POST',
    },
  );
}
