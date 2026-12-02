import React, { Suspense } from 'react';
import { SensorEmbedView } from '@/components/sensors/sensor-embed-view';

export const dynamic = 'force-dynamic';

interface SensorEmbedByIdPageProps {
  params: Promise<{ id: string }>;
}

export default async function SensorEmbedByIdPage({ params }: SensorEmbedByIdPageProps) {
  const { id } = await params;
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full bg-[#070b12] text-slate-300 flex items-center justify-center font-mono text-sm">
          Cargando gráfica de sensor en tiempo real...
        </div>
      }
    >
      <SensorEmbedView sensorIdProp={id} />
    </Suspense>
  );
}
