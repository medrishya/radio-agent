'use client';

import DashboardShell from '@/components/layout/dashboard-shell';
import FailuresTable from '@/components/failures/failures-table';
import { useFailures } from '@/hooks/use-failures';

export default function FailuresPage() {
  const {
    failures,
    pagination,
    loading,
    error,
    status,
    setStatus,
    setOffset,
    refresh,
  } = useFailures();

  return (
    <DashboardShell
      title="Failures"
      description="Review and retry unsuccessful station research attempts."
    >
      <div className="space-y-6">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">
            Research Failures
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Monitor failed stations, inspect errors, and retry eligible records.
          </p>
        </div>

        <FailuresTable
          failures={failures}
          pagination={pagination}
          loading={loading}
          error={error}
          status={status}
          setStatus={setStatus}
          setOffset={setOffset}
          refresh={refresh}
        />
      </div>
    </DashboardShell>
  );
}
