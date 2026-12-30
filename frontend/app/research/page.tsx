import DashboardShell from '@/components/layout/dashboard-shell';
import ResearchForm from '@/components/research/research-form';

export default function ResearchPage() {
  return (
    <DashboardShell
      title="Research"
      description="Discover radio stations and generate new leads."
    >
      <div className="max-w-3xl space-y-6">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">
            Radio Station Discovery
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Use AI-powered research to find radio stations matching your target
            audience and music genres.
          </p>
        </div>

        <ResearchForm />
      </div>
    </DashboardShell>
  );
}
