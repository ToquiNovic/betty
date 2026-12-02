import React, { Suspense } from 'react';
import { DashboardEmbedView } from '@/components/dashboard/dashboard-embed-view';

export const dynamic = 'force-dynamic';

interface DashboardEmbedPageProps {
  params: Promise<{ id: string }>;
}

export default async function DashboardEmbedPage({ params }: DashboardEmbedPageProps) {
  const { id } = await params;
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full bg-[#070b12] text-slate-300 flex items-center justify-center font-mono text-sm">
          Cargando dashboard en tiempo real...
        </div>
      }
    >
      <DashboardEmbedView dashboardId={id} />
    </Suspense>
  );
}
