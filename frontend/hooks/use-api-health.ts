'use client';

import { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';

type ApiStatus = 'checking' | 'connected' | 'disconnected';

export function useApiHealth() {
  const [status, setStatus] = useState<ApiStatus>('checking');

  useEffect(() => {
    let active = true;

    async function checkHealth() {
      try {
        const result = await apiRequest<{ status: string }>('/health');

        if (active) {
          setStatus(result.status === 'healthy' ? 'connected' : 'disconnected');
        }
      } catch {
        if (active) {
          setStatus('disconnected');
        }
      }
    }

    checkHealth();

    const interval = setInterval(checkHealth, 30000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  return status;
}
