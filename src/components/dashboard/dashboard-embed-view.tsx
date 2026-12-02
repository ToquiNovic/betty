'use client';

import React from 'react';
import { Activity, AlertTriangle, Globe, LineChart, Wifi } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { WidgetRenderer } from '@/components/dashboard/widget-renderer';
import { usePublicDashboard } from '@/lib/api/dashboards';
import { useDashboardRealtime } from '@/hooks/use-dashboard-realtime';

interface DashboardEmbedViewProps {
  dashboardId: string;
}

export function DashboardEmbedView({ dashboardId }: DashboardEmbedViewProps) {
  const { dashboard, isLoading } = usePublicDashboard(dashboardId);
  const { getReadingForSensor, getHistoryForSensor, isConnected } =
    useDashboardRealtime(dashboardId);

  if (isLoading) {
    return (
      <div className="dark min-h-screen w-full bg-[#070b12] text-slate-100 p-4 space-y-4">
        <Skeleton className="h-14 w-full bg-slate-800/70" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Skeleton className="h-52 w-full bg-slate-800/70" />
          <Skeleton className="h-52 w-full bg-slate-800/70" />
          <Skeleton className="h-52 w-full bg-slate-800/70" />
        </div>
      </div>
    );
  }

  if (!dashboard) {
    return (
      <div className="dark min-h-screen w-full bg-[#070b12] text-slate-100 flex items-center justify-center p-6">
        <Card className="max-w-lg w-full border border-rose-500/40 bg-slate-950/90 text-slate-100">
          <CardContent className="p-6 space-y-3 text-center">
            <AlertTriangle className="h-10 w-10 text-rose-400 mx-auto" />
            <h1 className="text-lg font-bold">Dashboard no encontrado o privado</h1>
            <p className="text-sm text-slate-300">
              Para mostrar un dashboard dentro del metaverso (MOAP), primero debes marcarlo como Público en Betty / Botuto.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const widgets = dashboard.widgets || [];

  return (
    <div className="dark min-h-screen w-full bg-[#070b12] text-slate-100 p-3 sm:p-4 flex flex-col gap-3">
      <header className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-4 py-2.5 shadow-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-1.5 rounded-lg bg-sky-500/15 text-sky-400 shrink-0">
            <Activity className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-50 truncate">
              {dashboard.name}
            </h1>
            <p className="text-[11px] font-mono text-slate-400 truncate">
              {dashboard.description || 'Dashboard Botuto / Betty en Tiempo Real'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Badge
            variant="outline"
            className="text-xs font-mono border-sky-500/40 bg-sky-500/10 text-sky-300"
          >
            <Globe className="h-3 w-3 mr-1" />
            Público
          </Badge>
          <Badge
            variant="outline"
            className={`text-xs font-mono ${
              isConnected
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
            }`}
          >
            <Wifi className="h-3 w-3 mr-1" />
            {isConnected ? 'En vivo (WS)' : 'Reconectando...'}
          </Badge>
        </div>
      </header>

      {widgets.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 p-8 text-center text-slate-400 gap-2">
          <LineChart className="h-8 w-8 opacity-50" />
          <p className="text-sm font-semibold text-slate-200">Sin widgets configurados</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 auto-rows-[230px]">
          {widgets.map((widget) => {
            const isWide = widget.widgetType === 'line_chart' || widget.widgetType === 'table';
            return (
              <div
                key={widget.id}
                className={isWide ? 'md:col-span-2 lg:col-span-2' : ''}
              >
                <WidgetRenderer
                  widget={widget}
                  latestReading={getReadingForSensor(widget.sensorId)}
                  liveHistory={getHistoryForSensor(widget.sensorId)}
                  isEditMode={false}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
