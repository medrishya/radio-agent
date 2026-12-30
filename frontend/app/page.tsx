'use client';

import { RadioTower, ClipboardList, Users, AlertTriangle } from 'lucide-react';

import DashboardShell from '@/components/layout/dashboard-shell';
import StatCard from '@/components/dashboard/stat-card';
import RecentActivity from '@/components/dashboard/recent-activity';
import { useDashboardStats } from '@/hooks/use-dashboard-stats';

export default function DashboardPage() {
  const { stats, loading, error } = useDashboardStats();

  const statCards = [
    {
      title: 'Total Stations',
      value: stats.totalStations,
      description: 'Unique registered radio stations',
      icon: RadioTower,
    },
    {
      title: 'Research Jobs',
      value: stats.totalJobs,
      description: 'Total research jobs created',
      icon: ClipboardList,
    },
    {
      title: 'Successful Leads',
      value: stats.successfulLeads,
      description: 'Successful station discoveries across latest 10 jobs',
      icon: Users,
    },
    {
      title: 'Failed Research',
      value: stats.failedResearch,
      description: 'Currently recorded failed research attempts',
      icon: AlertTriangle,
    },
  ];

  return (
    <DashboardShell
      title="Overview"
      description="Monitor your radio research and lead generation activity."
    >
      <div className="space-y-6">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">Welcome back</h3>
          <p className="mt-1 text-sm text-slate-500">
            Here's an overview of your research workspace.
          </p>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            Unable to load dashboard statistics: {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {statCards.map((stat) => (
            <StatCard
              key={stat.title}
              {...stat}
              value={loading ? '—' : stat.value}
            />
          ))}
        </div>

        <RecentActivity />
      </div>
    </DashboardShell>
  );
}
