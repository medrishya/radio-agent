'use client';

import { useEffect, useState } from 'react';

import type { ResearchEvent, ResearchProgressEvent } from '@/types/research';

interface UseResearchEventsResult {
  progress: ResearchProgressEvent | null;
  events: ResearchEvent[];
  connected: boolean;
  error: string | null;
}

export function useResearchEvents(
  jobId: string | null,
): UseResearchEventsResult {
  const [progress, setProgress] = useState<ResearchProgressEvent | null>(null);
  const [events, setEvents] = useState<ResearchEvent[]>([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!jobId) {
      setProgress(null);
      setEvents([]);
      setConnected(false);
      setError(null);
      return;
    }

    const apiUrl = process.env.NEXT_PUBLIC_API_BASE_URL;

    if (!apiUrl) {
      setError('API base URL is not configured.');
      return;
    }

    let active = true;

    const source = new EventSource(`${apiUrl}/research/${jobId}/events`);

    source.onopen = () => {
      if (!active) return;
      setConnected(true);
      setError(null);
    };

    source.addEventListener('progress', (event: MessageEvent) => {
      if (!active) return;

      try {
        const data = JSON.parse(event.data) as ResearchProgressEvent;
        setProgress(data);

        if (['completed', 'failed', 'cancelled'].includes(data.status)) {
          source.close();
          setConnected(false);
        }
      } catch {
        setError('Unable to parse research progress event.');
      }
    });

    source.addEventListener('research_event', (event: MessageEvent) => {
      if (!active) return;

      try {
        const data = JSON.parse(event.data) as ResearchEvent;

        setEvents((previous) => {
          if (previous.some((item) => item.sequence_id === data.sequence_id)) {
            return previous;
          }

          return [...previous, data].slice(-100);
        });
      } catch {
        setError('Unable to parse research event.');
      }
    });

    source.addEventListener('error', (event: Event) => {
      if (!active) return;

      if (event instanceof MessageEvent && event.data) {
        try {
          const data = JSON.parse(event.data) as { message?: string };
          setError(data.message || 'Research stream encountered an error.');
        } catch {
          setError('Research stream encountered an error.');
        }

        source.close();
        setConnected(false);
        return;
      }

      // Native EventSource errors can be temporary.
      // Leave the connection open so the browser can reconnect.
      if (source.readyState === EventSource.CLOSED) {
        setConnected(false);
        setError('Research event stream disconnected.');
      }
    });

    return () => {
      active = false;
      source.close();
    };
  }, [jobId]);

  return {
    progress,
    events,
    connected,
    error,
  };
}
