import { Suspense } from 'react';
import CampaignAnalyticsPage from './campaign-analytics';

interface PageProps {
  params: Promise<{
    campaignId: string;
  }>;
}

async function CampaignContent({
  params,
}: {
  params: Promise<{ campaignId: string }>;
}) {
  const { campaignId } = await params;

  return <CampaignAnalyticsPage campaignId={campaignId} />;
}

export default function Page({ params }: PageProps) {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-slate-500">
          Loading campaign analytics...
        </div>
      }
    >
      <CampaignContent params={params} />
    </Suspense>
  );
}
