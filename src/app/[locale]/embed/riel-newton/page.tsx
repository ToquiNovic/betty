import React, { Suspense } from 'react';
import { RielNewtonEmbedView } from '@/components/projects/riel-newton/riel-newton-embed-view';

export const dynamic = 'force-dynamic';

export default function RielNewtonEmbedPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full bg-[#070b12] text-slate-300 flex items-center justify-center font-mono text-sm">
          Cargando modelo matemático del Riel de Newton...
        </div>
      }
    >
      <RielNewtonEmbedView />
    </Suspense>
  );
}
