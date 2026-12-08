import { Suspense } from 'react';
import { MatchDetailClient } from '@/components/MatchDetailClient';

async function MatchDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <MatchDetailClient matchId={decodeURIComponent(id)} />;
}

export default function MatchDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#090d14] p-6">
          <div className="mx-auto max-w-6xl space-y-4">
            <div className="h-12 animate-pulse rounded-xl bg-[#111824]" />
            <div className="h-64 animate-pulse rounded-2xl bg-[#111824]" />
          </div>
        </div>
      }
    >
      <MatchDetailLoader params={params} />
    </Suspense>
  );
}
