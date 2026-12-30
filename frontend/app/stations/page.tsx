'use client';

import DashboardShell from '@/components/layout/dashboard-shell';
import StationsTable from '@/components/stations/stations-table';
import { useStations } from '@/hooks/use-stations';

export default function StationsPage() {
  const {
    stations,
    pagination,
    loading,
    error,
    refresh,
    setOffset,
    filters,
    updateFilters,
    clearFilters,
  } = useStations();

  return (
    <DashboardShell
      title="Stations"
      description="Browse and manage discovered radio stations."
    >
      <div className="space-y-6">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">
            Discovered Stations
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            View radio stations collected across your research jobs.
          </p>
        </div>

        <StationsTable
          stations={stations}
          pagination={pagination}
          loading={loading}
          error={error}
          refresh={refresh}
          setOffset={setOffset}
          filters={filters}
          updateFilters={updateFilters}
          clearFilters={clearFilters}
        />
      </div>
    </DashboardShell>
  );
}
