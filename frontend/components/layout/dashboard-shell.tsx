'use client';

import { Suspense } from 'react';
import Sidebar from '@/components/layout/sidebar';
import Navbar from '@/components/layout/navbar';

interface DashboardShellProps {
  title: string;
  description: string;
  children: React.ReactNode;
}

export default function DashboardShell({
  title,
  description,
  children,
}: DashboardShellProps) {
  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      {/* Fixed sidebar */}
      <div className="hidden h-screen shrink-0 md:block">
        <Suspense
          fallback={
            <aside
              aria-hidden="true"
              className="h-screen w-64 border-r border-slate-200 bg-white"
            />
          }
        >
          <Sidebar />
        </Suspense>
      </div>

      {/* Main window */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Navbar title="Radio research" />

        <main className="flex-1 overflow-y-auto overscroll-contain p-6">
          <div className="mx-auto max-w-7xl">
            <div className="mb-6">
              <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
              <p className="mt-1 text-sm text-slate-500">{description}</p>
            </div>

            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
