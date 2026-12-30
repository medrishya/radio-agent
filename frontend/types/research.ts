export type ResearchStatus =
  | 'pending'
  | 'running'
  | 'cancelling'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface ResearchJob {
  id: string;
  query: string;
  status: ResearchStatus;
  total_stations: number;
  completed_stations: number;
  failed_stations: number;
  processed_stations: number;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
}

export interface ResearchJobCreate {
  query: string;
}

export type FailureStatus = 'failed' | 'retrying' | 'resolved';

export interface ResearchFailure {
  id: string;
  job_id: string;
  station_name: string | null;
  website: string | null;
  error_message: string;
  retry_count: number;
  status: FailureStatus;
  created_at: string;
  updated_at: string;
}

export type EmailVerificationStatus =
  | 'verified_same_domain'
  | 'verified_external_evidence'
  | 'unverified';

export interface EmailCandidateEvidence {
  email: string;
  source_url: string;
  snippet: string;
  same_domain: boolean;
  role_score: number;
  mx_valid: boolean | null;
}

export interface RadioStation {
  id: string;
  job_id: string;
  name: string;
  website: string | null;
  email: string | null;
  email_source_url: string | null;
  email_verification: EmailVerificationStatus | null;
  email_candidates: EmailCandidateEvidence[];
  phone: string | null;
  country: string | null;
  city: string | null;
  genres: string[];
  language: string | null;
  contact_page_url: string | null;
  description: string | null;
  source_url: string | null;
  confidence: number | null;
  created_at: string;
}

export interface PaginationMetadata {
  total: number;
  limit: number;
  offset: number;
  has_next: boolean;
}

export interface RadioStationListResponse {
  items: RadioStation[];
  pagination: PaginationMetadata;
}

export interface ResearchFailureListResponse {
  items: ResearchFailure[];
  pagination: PaginationMetadata;
}

export interface ResearchFailureRetryResponse {
  message: string;
  failure_id: string;
  station_name: string;
  status: 'retrying';
}

export interface ResearchProgressEvent {
  job_id: string;
  status: ResearchStatus;
  total_stations: number;
  processed_stations: number;
  completed_stations: number;
  failed_stations: number;
}

export interface ResearchEvent {
  id: string;
  sequence_id: number;
  job_id: string;
  level: string;
  station_name: string | null;
  message: string;
  created_at: string | null;
}

export interface ResearchStreamError {
  message: string;
}
