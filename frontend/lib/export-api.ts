const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

if (!API_BASE_URL) {
  throw new Error('NEXT_PUBLIC_API_BASE_URL is not configured.');
}

export type ExportType = 'leads' | 'failures';

export interface ExportFilters {
  country?: string;
  startDate?: string;
  endDate?: string;
}

export async function downloadExport(
  type: ExportType,
  jobId?: string,
  filters: ExportFilters = {},
): Promise<void> {
  const searchParams = new URLSearchParams();

  if (jobId) {
    searchParams.set('job_id', jobId);
  }

  if (filters.country) {
    searchParams.set('country', filters.country);
  }

  if (filters.startDate) {
    searchParams.set('start_date', filters.startDate);
  }

  if (filters.endDate) {
    searchParams.set('end_date', filters.endDate);
  }

  const query = searchParams.toString();

  const response = await fetch(
    `${API_BASE_URL}/export/${type}${query ? `?${query}` : ''}`,
  );

  if (!response.ok) {
    let message = `Export failed (${response.status}).`;

    try {
      const data = await response.json();
      if (data.detail) {
        message = data.detail;
      }
    } catch {
      // Keep the default error message.
    }

    throw new Error(message);
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = type === 'leads' ? 'radio_leads.csv' : 'radio_failures.csv';

  document.body.appendChild(link);
  link.click();
  link.remove();

  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
