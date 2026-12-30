import { apiRequest } from '@/lib/api';

import type {
  RadioStation,
  RadioStationListResponse,
  EmailVerificationStatus,
} from '@/types/research';

interface GetStationsParams {
  jobId?: string;
  search?: string;
  country?: string;
  city?: string;
  genre?: string;
  language?: string;
  has_email?: boolean;
  email_verification?: EmailVerificationStatus;
  has_website?: boolean;
  limit?: number;
  offset?: number;
}

export async function getStations(
  params: GetStationsParams = {},
): Promise<RadioStationListResponse> {
  const searchParams = new URLSearchParams();

  if (params.jobId) {
    searchParams.set('job_id', params.jobId);
  }

  if (params.search?.trim()) {
    searchParams.set('search', params.search.trim());
  }

  if (params.country?.trim()) {
    searchParams.set('country', params.country.trim());
  }

  if (params.city?.trim()) {
    searchParams.set('city', params.city.trim());
  }

  if (params.genre?.trim()) {
    searchParams.set('genre', params.genre.trim());
  }

  if (params.language?.trim()) {
    searchParams.set('language', params.language.trim());
  }

  if (params.has_email !== undefined) {
    searchParams.set('has_email', String(params.has_email));
  }

  if (params.email_verification) {
    searchParams.set('email_verification', params.email_verification);
  }

  if (params.has_website !== undefined) {
    searchParams.set('has_website', String(params.has_website));
  }

  if (params.limit !== undefined) {
    searchParams.set('limit', String(params.limit));
  }

  if (params.offset !== undefined) {
    searchParams.set('offset', String(params.offset));
  }

  const query = searchParams.toString();

  return apiRequest<RadioStationListResponse>(
    `/stations${query ? `?${query}` : ''}`,
  );
}

export async function getStation(stationId: string): Promise<RadioStation> {
  return apiRequest<RadioStation>(`/stations/${stationId}`);
}
