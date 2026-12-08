import { Suspense } from 'react';
import { DashboardClient } from '@/components/DashboardClient';

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#090d14] p-6">
          <div className="mx-auto max-w-7xl space-y-4">
            <div className="h-14 animate-pulse rounded-xl bg-[#111824]" />
            <div className="h-36 animate-pulse rounded-2xl bg-[#111824]" />
          </div>
        </div>
      }
    >
      <DashboardClient />
    </Suspense>
  );
}
