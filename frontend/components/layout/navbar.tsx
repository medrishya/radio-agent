'use client';

import { Bell, ChevronRight, Wifi, WifiOff, Loader2 } from 'lucide-react';
import { useApiHealth } from '@/hooks/use-api-health';

interface NavbarProps {
  title: string;
  description?: string;
}

export default function Navbar({ title, description }: NavbarProps) {
  const apiStatus = useApiHealth();

  const statusConfig = {
    checking: {
      label: 'Checking API',
      icon: Loader2,
      color: 'bg-amber-50 text-amber-700',
      iconClass: 'animate-spin',
    },
    connected: {
      label: 'API Connected',
      icon: Wifi,
      color: 'bg-emerald-50 text-emerald-700',
      iconClass: '',
    },
    disconnected: {
      label: 'API Disconnected',
      icon: WifiOff,
      color: 'bg-red-50 text-red-700',
      iconClass: '',
    },
  };

  const status = statusConfig[apiStatus];
  const StatusIcon = status.icon;

  return (
    <header className="flex h-20 items-center justify-between border-b border-slate-200 bg-white px-8">
      <div>
        <div className="mb-1 flex items-center gap-2 text-xs text-slate-400">
          <span>Workspace</span>
          <ChevronRight size={13} />
          <span className="font-medium text-slate-600">{title}</span>
        </div>

        <h2 className="text-xl font-bold text-slate-900">{title}</h2>

        {description && <p className="text-xs text-slate-500">{description}</p>}
      </div>

      <div className="flex items-center gap-5">
        <div
          className={`hidden items-center gap-2 rounded-full px-3 py-1.5 sm:flex ${status.color}`}
        >
          <StatusIcon size={15} className={status.iconClass} />
          <span className="text-xs font-medium">{status.label}</span>
        </div>

        <button
          type="button"
          aria-label="Notifications"
          className="relative rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
        >
          <Bell size={20} />
          <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-indigo-600 ring-2 ring-white" />
        </button>
      </div>
    </header>
  );
}
