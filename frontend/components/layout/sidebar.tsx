'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  Radio,
  LayoutDashboard,
  Search,
  RadioTower,
  AlertCircle,
  Download,
  Settings,
  Mail,
  FileText,
} from 'lucide-react';

const navigation = [
  { label: 'Overview', href: '/', icon: LayoutDashboard },
  { label: 'Campaigns', href: '/campaigns', icon: Mail },
  { label: 'Campaign Templates', href: '/campaign-templates', icon: FileText },
  { label: 'Research', href: '/research', icon: Search },
  { label: 'Stations', href: '/stations', icon: RadioTower },
  { label: 'Failures', href: '/failures', icon: AlertCircle },
  { label: 'Exports', href: '/exports', icon: Download },
];

function SidebarContent() {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === '/') {
      return pathname === '/';
    }

    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const settingsActive = isActive('/settings');

  return (
    <aside className="flex h-screen w-64 flex-col border-r border-slate-200 bg-white">
      {/* Brand */}
      <div className="flex h-20 items-center gap-3 border-b border-slate-100 px-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
          <Radio size={22} />
        </div>

        <div>
          <h1 className="text-sm font-bold text-slate-900">Radio Research</h1>
          <p className="text-xs text-slate-500">Intelligence platform</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-4 py-6">
        <p className="mb-4 px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Workspace
        </p>

        {navigation.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                active
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-600 hover:bg-indigo-50 hover:text-indigo-700'
              }`}
            >
              <Icon
                size={19}
                className={
                  active
                    ? 'text-indigo-600'
                    : 'text-slate-500 group-hover:text-indigo-600'
                }
              />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Bottom navigation */}
      <div className="border-t border-slate-100 p-4">
        <Link
          href="/settings"
          aria-current={settingsActive ? 'page' : undefined}
          className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
            settingsActive
              ? 'bg-indigo-50 font-medium text-indigo-700'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Settings size={19} />
          Settings
        </Link>

        <div className="mt-4 flex items-center gap-3 rounded-lg bg-slate-50 p-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700">
            RR
          </div>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900">
              Research Admin
            </p>
            <p className="text-xs text-slate-500">Administrator</p>
          </div>

          <Activity size={17} className="text-emerald-500" />
        </div>
      </div>
    </aside>
  );
}

function SidebarFallback() {
  return (
    <aside
      aria-hidden="true"
      className="flex h-screen w-64 flex-col border-r border-slate-200 bg-white"
    >
      <div className="h-20 border-b border-slate-100 px-6" />
      <div className="flex-1 space-y-2 px-4 py-6">
        {navigation.map((item) => (
          <div key={item.href} className="h-10 rounded-lg bg-slate-100/70" />
        ))}
      </div>
    </aside>
  );
}

export default function Sidebar() {
  return (
    <Suspense fallback={<SidebarFallback />}>
      <SidebarContent />
    </Suspense>
  );
}
