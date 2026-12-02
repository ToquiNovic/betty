'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { format } from 'date-fns';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Clock,
  Columns2,
  Database,
  Layers,
  LineChart as LineChartIcon,
  Table2,
  Wifi,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { OriginBadge } from '@/components/sensors/sensor-status-badge';
import { useSensorRealtime } from '@/hooks/use-sensor-realtime';
import { fetchPublicLatestSensorState } from '@/lib/api/sensors';
import { ApiError } from '@/lib/fetcher';
import {
  formatPayloadCompact,
  formatPayloadJson,
  getPayloadKeyCount,
} from '@/lib/sensor-history-pagination';
import {
  extractNumericMetricKeys,
  getNumericMetricValue,
} from '@/lib/sensor-metrics';
import type { SensorData } from '@/types';

const DEFAULT_HISTORY_LIMIT = 100;
const MAX_LIVE_POINTS = 120;

type SensorEmbedLayout = 'split' | 'chart' | 'history';

function parseLayoutParam(raw: string | null): SensorEmbedLayout | null {
  const val = raw?.trim().toLowerCase();
  if (val === 'split' || val === 'chart' || val === 'history') {
    return val;
  }
  return null;
}

function formatReadableError(raw: string | null): string | null {
  if (!raw) return null;
  if (raw === 'sensors.access_denied') {
    return "Acceso denegado: activa 'Acceso público sin token' en Botuto o agrega ?token=<EMBED_TOKEN> en la URL.";
  }
  if (raw === 'sensors.not_found') {
    return 'Sensor no encontrado en la plataforma Betty / Botuto.';
  }
  return raw;
}

interface SensorEmbedViewProps {
  sensorIdProp?: string;
}

export function SensorEmbedView({ sensorIdProp }: SensorEmbedViewProps) {
  const searchParams = useSearchParams();

  const sensorId = useMemo(
    () =>
      (sensorIdProp || searchParams.get('sensorId') || searchParams.get('id') || '').trim(),
    [sensorIdProp, searchParams]
  );

  const embedToken = useMemo(
    () =>
      searchParams.get('token')?.trim() ||
      searchParams.get('embedToken')?.trim() ||
      undefined,
    [searchParams]
  );

  const explicitMetric = useMemo(
    () => searchParams.get('metric')?.trim() || undefined,
    [searchParams]
  );

  const explicitLayout = useMemo(
    () => parseLayoutParam(searchParams.get('view')),
    [searchParams]
  );

  const historyLimit = useMemo(() => {
    const raw = Number(searchParams.get('limit'));
    if (Number.isFinite(raw) && raw >= 10 && raw <= MAX_LIVE_POINTS) {
      return Math.trunc(raw);
    }
    return DEFAULT_HISTORY_LIMIT;
  }, [searchParams]);

  const [sensorName, setSensorName] = useState<string>('');
  const [readings, setReadings] = useState<SensorData[]>([]);
  const [userSelectedKey, setUserSelectedKey] = useState<string | null>(null);
  const [userLayout, setUserLayout] = useState<SensorEmbedLayout | null>(null);
  const [expandedRowIds, setExpandedRowIds] = useState<Set<number>>(() => new Set());
  const [isHydrating, setIsHydrating] = useState<boolean>(Boolean(sensorId));
  const [hydrationError, setHydrationError] = useState<string | null>(null);

  const activeLayout: SensorEmbedLayout = userLayout ?? explicitLayout ?? 'split';

  useEffect(() => {
    if (!sensorId) return;

    let cancelled = false;

    const hydrate = async () => {
      try {
        const res = await fetchPublicLatestSensorState(sensorId, {
          token: embedToken,
          historyLimit,
        });
        if (cancelled) return;

        setSensorName(res.name || '');

        const initialList = [...(res.history || [])];
        if (
          res.latestReading &&
          !initialList.some((item) => item.id === res.latestReading?.id)
        ) {
          initialList.push(res.latestReading);
        }

        initialList.sort(
          (a, b) =>
            new Date(a.recordedAt || a.receivedAt).getTime() -
            new Date(b.recordedAt || b.receivedAt).getTime()
        );

        setReadings(initialList.slice(-MAX_LIVE_POINTS));
        setHydrationError(null);
      } catch (err: unknown) {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          setHydrationError(
            "Acceso denegado: activa 'Acceso público sin token' en Botuto o agrega ?token=<EMBED_TOKEN> en la URL."
          );
        } else if (err instanceof ApiError && err.status === 404) {
          setHydrationError('Sensor no encontrado en la plataforma Betty / Botuto.');
        } else {
          setHydrationError(
            err instanceof Error
              ? err.message
              : 'No se pudo cargar el historial del sensor.'
          );
        }
      } finally {
        if (!cancelled) {
          setIsHydrating(false);
        }
      }
    };

    void hydrate();

    return () => {
      cancelled = true;
    };
  }, [sensorId, embedToken, historyLimit]);

  const handleRealtimeData = useCallback((packet: SensorData) => {
    setReadings((prev) => {
      if (prev.some((d) => d.id === packet.id)) return prev;
      const next = [...prev, packet].sort(
        (a, b) =>
          new Date(a.recordedAt || a.receivedAt).getTime() -
          new Date(b.recordedAt || b.receivedAt).getTime()
      );
      return next.slice(-MAX_LIVE_POINTS);
    });
  }, []);

  const { isConnected: isWebSocketConnected, subscriptionError } = useSensorRealtime(
    sensorId || null,
    {
      embedToken,
      onData: handleRealtimeData,
    }
  );

  const availableKeys = useMemo(() => extractNumericMetricKeys(readings), [readings]);

  const selectedKey =
    userSelectedKey && availableKeys.includes(userSelectedKey)
      ? userSelectedKey
      : explicitMetric && availableKeys.includes(explicitMetric)
      ? explicitMetric
      : availableKeys[0] || explicitMetric || 'value';

  const chartData = useMemo(() => {
    return readings
      .map((item) => {
        const val = getNumericMetricValue(item.payload, selectedKey);
        const dt = new Date(item.recordedAt || item.receivedAt);
        return {
          time: Number.isNaN(dt.getTime()) ? '--:--:--' : format(dt, 'HH:mm:ss'),
          fullTime: Number.isNaN(dt.getTime())
            ? ''
            : format(dt, 'yyyy-MM-dd HH:mm:ss'),
          value: val,
          originType: item.originType,
        };
      })
      .filter(
        (
          d
        ): d is {
          time: string;
          fullTime: string;
          value: number;
          originType: SensorData['originType'];
        } => d.value !== null
      );
  }, [readings, selectedKey]);

  const historyDesc = useMemo(() => [...readings].reverse(), [readings]);

  const stats = useMemo(() => {
    if (chartData.length === 0) {
      return null;
    }
    let min = chartData[0].value;
    let max = chartData[0].value;
    let sum = 0;
    for (const pt of chartData) {
      if (pt.value < min) min = pt.value;
      if (pt.value > max) max = pt.value;
      sum += pt.value;
    }
    const latest = chartData[chartData.length - 1];
    return {
      current: latest.value,
      min,
      max,
      avg: sum / chartData.length,
      lastTime: latest.time,
      lastOrigin: latest.originType,
      count: chartData.length,
    };
  }, [chartData]);

  const toggleRowExpanded = useCallback((rowId: number) => {
    setExpandedRowIds((prev) => {
      const next = new Set(prev);
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      return next;
    });
  }, []);

  const formatNum = (n: number) =>
    Number.isInteger(n) ? String(n) : n.toFixed(4).replace(/\.?0+$/, '');

  const formatTimestamp = (value: string) => {
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return value;
    return format(dt, 'yyyy-MM-dd HH:mm:ss');
  };

  if (!sensorId) {
    return (
      <div className="dark min-h-screen w-full bg-[#070b12] text-slate-100 flex items-center justify-center p-6">
        <Card className="max-w-lg w-full border border-rose-500/40 bg-slate-950/90 text-slate-100">
          <CardContent className="p-6 space-y-3 text-center">
            <AlertTriangle className="h-10 w-10 text-rose-400 mx-auto" />
            <h1 className="text-lg font-bold">Parámetro sensorId requerido</h1>
            <p className="text-sm text-slate-300">
              Proporciona el UUID del sensor y un token de visualización válido o marca el sensor como público para MOAP.
            </p>
            <code className="block rounded-md bg-slate-900 border border-slate-800 px-3 py-2 text-xs font-mono text-amber-300">
              /es/embed/sensor/&lt;UUID&gt;?metric=mu_s&amp;view=split
            </code>
          </CardContent>
        </Card>
      </div>
    );
  }

  const activeError = formatReadableError(hydrationError || subscriptionError);
  const showChart = activeLayout === 'split' || activeLayout === 'chart';
  const showHistory = activeLayout === 'split' || activeLayout === 'history';

  return (
    <div className="dark h-screen w-full bg-[#070b12] text-slate-100 p-3 sm:p-4 flex flex-col gap-3 overflow-hidden">
      {/* Header compacto optimizado para MOAP 1280x720 en Firestorm */}
      <header className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-4 py-2 shadow-md shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-1.5 rounded-lg bg-amber-500/15 text-amber-400 shrink-0">
            <Activity className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-50 truncate">
              {sensorName ? `Telemetría · ${sensorName}` : 'Telemetría de Sensor en Vivo'}
            </h1>
            <p className="text-[11px] font-mono text-slate-400 truncate">
              Botuto / Betty PaaS · {sensorId}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Selector de vista (Dividida / Gráfica / Histórico) */}
          <div className="inline-flex items-center rounded-lg border border-slate-800 bg-slate-950/90 p-0.5">
            <Button
              type="button"
              size="xs"
              variant={activeLayout === 'split' ? 'secondary' : 'ghost'}
              className="h-6 px-2 text-[11px] font-mono gap-1"
              onClick={() => setUserLayout('split')}
            >
              <Columns2 className="h-3 w-3" />
              Dividida
            </Button>
            <Button
              type="button"
              size="xs"
              variant={activeLayout === 'chart' ? 'secondary' : 'ghost'}
              className="h-6 px-2 text-[11px] font-mono gap-1"
              onClick={() => setUserLayout('chart')}
            >
              <LineChartIcon className="h-3 w-3" />
              Gráfica
            </Button>
            <Button
              type="button"
              size="xs"
              variant={activeLayout === 'history' ? 'secondary' : 'ghost'}
              className="h-6 px-2 text-[11px] font-mono gap-1"
              onClick={() => setUserLayout('history')}
            >
              <Table2 className="h-3 w-3" />
              Histórico
            </Button>
          </div>

          {availableKeys.length > 0 && (
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-mono text-slate-400">Métrica:</span>
              <Select
                value={selectedKey}
                onValueChange={(val) => {
                  if (val) setUserSelectedKey(val);
                }}
              >
                <SelectTrigger className="h-7 w-28 text-xs font-mono border-slate-700 bg-slate-950 text-amber-300">
                  <SelectValue placeholder="Métrica" />
                </SelectTrigger>
                <SelectContent>
                  {availableKeys.map((key) => (
                    <SelectItem key={key} value={key} className="text-xs font-mono">
                      {key}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {stats && (
            <Badge
              variant="outline"
              className="text-xs font-mono border-sky-500/40 bg-sky-500/10 text-sky-300"
            >
              <Layers className="h-3 w-3 mr-1" />
              {stats.lastOrigin === 'metaverso' ? 'Metaverso' : 'Sensor Físico'}
            </Badge>
          )}

          <Badge
            variant="outline"
            className={`text-xs font-mono ${
              isWebSocketConnected
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
            }`}
          >
            <Wifi className="h-3 w-3 mr-1" />
            {isHydrating
              ? 'Sincronizando...'
              : isWebSocketConnected
              ? 'En vivo (WS)'
              : 'Reconectando...'}
          </Badge>
        </div>
      </header>

      {activeError && (
        <div className="rounded-xl border border-rose-500/50 bg-rose-950/70 px-4 py-2 text-xs sm:text-sm text-rose-200 flex items-center gap-2 shrink-0">
          <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
          <span>{activeError}</span>
        </div>
      )}

      {/* Área principal: Split (7 cols gráfica + 5 cols histórico) o vista completa */}
      <div
        className={`flex-1 min-h-0 grid gap-3 ${
          activeLayout === 'split'
            ? 'grid-cols-1 lg:grid-cols-12'
            : 'grid-cols-1'
        }`}
      >
        {showChart && (
          <div
            className={`${
              activeLayout === 'split' ? 'lg:col-span-7' : ''
            } min-h-0 flex flex-col gap-2.5`}
          >
            {/* Tira de KPIs de la métrica activa */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
              <Card className="border border-slate-800 bg-slate-900/85 text-slate-100">
                <CardContent className="p-2.5 space-y-0.5">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase">
                    <span className="truncate">Actual ({selectedKey})</span>
                    <Activity className="h-3 w-3 text-amber-400 shrink-0" />
                  </div>
                  <div className="text-xl font-black font-mono text-amber-400">
                    {stats ? formatNum(stats.current) : '--'}
                  </div>
                </CardContent>
              </Card>

              <Card className="border border-slate-800 bg-slate-900/85 text-slate-100">
                <CardContent className="p-2.5 space-y-0.5">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase">
                    <span>Mínimo</span>
                    <ArrowDownRight className="h-3 w-3 text-sky-400 shrink-0" />
                  </div>
                  <div className="text-xl font-black font-mono text-sky-400">
                    {stats ? formatNum(stats.min) : '--'}
                  </div>
                </CardContent>
              </Card>

              <Card className="border border-slate-800 bg-slate-900/85 text-slate-100">
                <CardContent className="p-2.5 space-y-0.5">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase">
                    <span>Máximo</span>
                    <ArrowUpRight className="h-3 w-3 text-emerald-400 shrink-0" />
                  </div>
                  <div className="text-xl font-black font-mono text-emerald-400">
                    {stats ? formatNum(stats.max) : '--'}
                  </div>
                </CardContent>
              </Card>

              <Card className="border border-slate-800 bg-slate-900/85 text-slate-100">
                <CardContent className="p-2.5 space-y-0.5">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase">
                    <span>Promedio</span>
                    <Clock className="h-3 w-3 text-purple-400 shrink-0" />
                  </div>
                  <div className="text-lg font-black font-mono text-purple-300 truncate">
                    {stats ? formatNum(stats.avg) : '--'}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400 truncate">
                    {stats ? `${stats.lastTime} · ${stats.count} pts` : 'Sin datos'}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Gráfica principal en tiempo real */}
            <Card className="flex-1 min-h-0 border border-slate-800 bg-slate-900/85 text-slate-100 flex flex-col">
              <CardContent className="flex-1 min-h-0 p-3">
                {chartData.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 gap-2 border border-dashed border-slate-800 rounded-lg">
                    <Activity className="h-8 w-8 opacity-50" />
                    <p className="text-sm font-semibold text-slate-200">
                      {isHydrating
                        ? 'Cargando lecturas iniciales...'
                        : 'Sin lecturas numéricas para graficar'}
                    </p>
                    <p className="text-xs font-mono text-slate-400">
                      Publica al tópico MQTT o webhook para ver la curva en tiempo real.
                    </p>
                  </div>
                ) : (
                  <div className="h-full w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={chartData}
                        margin={{ top: 10, right: 14, left: -14, bottom: 2 }}
                      >
                        <defs>
                          <linearGradient id="embedChartFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                        <XAxis
                          dataKey="time"
                          stroke="#64748b"
                          fontSize={10}
                          tickLine={false}
                          axisLine={false}
                          tickMargin={6}
                          minTickGap={24}
                        />
                        <YAxis
                          stroke="#64748b"
                          fontSize={10}
                          tickLine={false}
                          axisLine={false}
                          tickMargin={6}
                          domain={['auto', 'auto']}
                        />
                        <Tooltip
                          content={({ active, payload }) => {
                            if (active && payload && payload.length) {
                              const p = payload[0].payload as {
                                fullTime: string;
                                time: string;
                                value: number;
                                originType: string;
                              };
                              return (
                                <div className="rounded-lg border border-slate-700 bg-slate-950/95 px-3 py-2 shadow-xl text-xs font-mono space-y-1">
                                  <p className="font-bold text-amber-400">
                                    {selectedKey}: {formatNum(p.value)}
                                  </p>
                                  <p className="text-[11px] text-slate-300">
                                    Hora: {p.fullTime || p.time}
                                  </p>
                                  <p className="text-[11px] text-slate-400">
                                    Origen: {p.originType}
                                  </p>
                                </div>
                              );
                            }
                            return null;
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="value"
                          stroke="#f59e0b"
                          strokeWidth={2.5}
                          fillOpacity={1}
                          fill="url(#embedChartFill)"
                          dot={{ r: 2.5, fill: '#fbbf24', stroke: '#070b12', strokeWidth: 1 }}
                          activeDot={{ r: 5, fill: '#fbbf24' }}
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {showHistory && (
          <Card
            className={`${
              activeLayout === 'split' ? 'lg:col-span-5' : ''
            } min-h-0 border border-slate-800 bg-slate-900/85 text-slate-100 flex flex-col overflow-hidden`}
          >
            <CardHeader className="px-4 py-2.5 border-b border-slate-800 shrink-0 flex flex-row items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Database className="h-4 w-4 text-sky-400 shrink-0" />
                <CardTitle className="text-xs sm:text-sm font-bold text-slate-100 truncate">
                  Histórico de Telemetría (En Vivo)
                </CardTitle>
              </div>
              <Badge
                variant="outline"
                className="text-[11px] font-mono border-slate-700 bg-slate-950 text-slate-300 shrink-0"
              >
                {historyDesc.length} registros
              </Badge>
            </CardHeader>

            <CardContent className="flex-1 min-h-0 p-0 overflow-y-auto">
              {historyDesc.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center p-6 text-center text-slate-400 text-xs font-mono">
                  {isHydrating ? 'Cargando histórico...' : 'Sin registros históricos disponibles.'}
                </div>
              ) : (
                <div className="divide-y divide-slate-800/80">
                  {historyDesc.map((row) => {
                    const isExpanded = expandedRowIds.has(row.id);
                    const metricVal = getNumericMetricValue(row.payload, selectedKey);
                    const keyCount = getPayloadKeyCount(row.payload);
                    return (
                      <div key={row.id} className="hover:bg-slate-800/40 transition-colors">
                        <button
                          type="button"
                          onClick={() => toggleRowExpanded(row.id)}
                          className="w-full text-left px-3 py-2 flex items-center gap-2 text-xs"
                        >
                          <span className="text-slate-500 shrink-0">
                            {isExpanded ? (
                              <ChevronDown className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5" />
                            )}
                          </span>

                          <span className="font-mono text-[11px] text-slate-400 shrink-0 w-16">
                            #{row.id}
                          </span>

                          <div className="shrink-0">
                            <OriginBadge origin={row.originType} />
                          </div>

                          <div className="flex-1 min-w-0 font-mono text-[11px] text-slate-300 truncate">
                            {metricVal !== null && (
                              <span className="text-amber-400 font-bold mr-2">
                                {selectedKey}={formatNum(metricVal)}
                              </span>
                            )}
                            <span className="text-slate-400">
                              {formatPayloadCompact(row.payload)}
                            </span>
                          </div>

                          <div className="flex flex-col items-end shrink-0">
                            <span className="font-mono text-[10px] text-slate-300">
                              {formatTimestamp(row.recordedAt || row.receivedAt).slice(11)}
                            </span>
                            <span className="font-mono text-[9px] text-slate-500">
                              {keyCount} claves
                            </span>
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="px-3 pb-2.5 pt-0.5">
                            <pre className="rounded-md border border-slate-800 bg-slate-950/90 p-2 text-[11px] font-mono text-slate-200 overflow-x-auto max-h-40">
                              {formatPayloadJson(row.payload)}
                            </pre>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
