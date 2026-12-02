'use client';

import React, { useMemo } from 'react';
import { DashboardWidget, SensorData } from '@/types';
import { useSensorData } from '@/lib/api/sensors';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { format } from 'date-fns';
import { getNumericMetricValue } from '@/lib/sensor-metrics';

interface BarChartWidgetProps {
  widget: DashboardWidget;
  latestReading?: SensorData;
  liveHistory?: SensorData[];
}

export function BarChartWidget({ widget, latestReading, liveHistory = [] }: BarChartWidgetProps) {
  const metricKey = widget.config?.metricKey || 'value';
  const unit = widget.config?.unit || '';

  const hasPublicHistory = Array.isArray(widget.recentHistory);
  const { data: historicalData } = useSensorData(
    hasPublicHistory ? null : widget.sensorId,
    { limit: 15 }
  );

  const chartData = useMemo(() => {
    const base = hasPublicHistory ? widget.recentHistory! : historicalData;
    const all = [...base];
    for (const item of liveHistory) {
      if (!all.some((d) => d.id === item.id)) {
        all.push(item);
      }
    }
    if (latestReading && !all.some((d) => d.id === latestReading.id)) {
      all.unshift(latestReading);
    }

    return all
      .sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime())
      .slice(-12)
      .map((item) => {
        const val = getNumericMetricValue(item.payload, metricKey);
        return {
          time: format(new Date(item.recordedAt), 'HH:mm'),
          value: val,
        };
      })
      .filter((d) => d.value !== null);
  }, [hasPublicHistory, widget.recentHistory, historicalData, liveHistory, latestReading, metricKey]);

  return (
    <Card className="h-full flex flex-col justify-between border shadow-sm">
      <CardHeader className="p-3 pb-1">
        <div className="flex items-center justify-between">
          <CardTitle className="text-xs font-semibold truncate">{widget.title}</CardTitle>
          <span className="text-[10px] font-mono text-muted-foreground">{metricKey} {unit}</span>
        </div>
      </CardHeader>
      <CardContent className="p-3 pt-0 flex-1 min-h-[140px]">
        {chartData.length === 0 ? (
          <div className="h-full flex items-center justify-center text-center text-xs text-muted-foreground">
            Sin datos para {metricKey}
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.1} vertical={false} />
              <XAxis dataKey="time" fontSize={9} tickLine={false} axisLine={false} />
              <YAxis fontSize={9} tickLine={false} axisLine={false} domain={['auto', 'auto']} />
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    return (
                      <div className="rounded border bg-background p-1.5 shadow text-[10px]">
                        <span className="font-semibold">{payload[0].value} {unit}</span>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <Bar
                dataKey="value"
                fill="var(--primary)"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}
