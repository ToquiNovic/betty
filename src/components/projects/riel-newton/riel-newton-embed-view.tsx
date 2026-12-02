'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Activity, AlertTriangle, Cpu, Gauge, Target, Wifi } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { MathematicalModelCard } from './mathematical-model-card';
import { RealtimeTelemetryChart, type RielTelemetryPoint } from './realtime-telemetry-chart';
import { useSensorRealtime } from '@/hooks/use-sensor-realtime';
import { fetchPublicLatestSensorState } from '@/lib/api/sensors';
import { ApiError } from '@/lib/fetcher';
import {
  normalizeRielNewtonPayload,
  parseRielEmbedViewMode,
  RIEL_DEFAULT_DISTANCE_M,
  RIEL_DEFAULT_MASS_KG,
  type RielEmbedViewMode,
  type RielExperimentState,
  type RielOriginType,
} from '@/lib/riel-newton-telemetry';
import type { SensorData } from '@/types';

const DEFAULT_SENSOR_ID = '89ebffa8-30e2-4bc3-9fc7-50b628304bcf';
const MAX_HISTORY_POINTS = 60;

interface RielEmbedState {
  sensorName: string;
  cartMassKg: number;
  distanceMeters: number;
  muesca: number;
  servoAngle: number;
  transitTimeSeconds: number;
  averageVelocity: number;
  finalVelocity: number;
  acceleration: number;
  netForce: number;
  kineticEnergy: number;
  momentum: number;
  experimentState: RielExperimentState;
  originType?: RielOriginType;
  viewMode: RielEmbedViewMode;
  history: RielTelemetryPoint[];
}

function createInitialHistory(): RielTelemetryPoint[] {
  return Array.from({ length: 20 }, (_, i) => ({
    timeMs: i * 25,
    velocity: 0,
    acceleration: 0,
    position: 0,
    force: 0,
    timestamp: i,
  }));
}

const VIEW_LABELS: Record<RielEmbedViewMode, string> = {
  math: 'Modelo Matemático en Vivo',
  math_chart: 'Fórmulas + Gráfica',
  full: 'Panel Completo',
};

export function RielNewtonEmbedView() {
  const searchParams = useSearchParams();

  const sensorId = useMemo(
    () =>
      searchParams.get('sensorId')?.trim() ||
      searchParams.get('sensor')?.trim() ||
      DEFAULT_SENSOR_ID,
    [searchParams]
  );

  const embedToken = useMemo(
    () =>
      searchParams.get('token')?.trim() ||
      searchParams.get('embedToken')?.trim() ||
      undefined,
    [searchParams]
  );

  const explicitView = useMemo(
    () => parseRielEmbedViewMode(searchParams.get('view')),
    [searchParams]
  );

  const [state, setState] = useState<RielEmbedState>(() => ({
    sensorName: 'Riel de Newton',
    cartMassKg: RIEL_DEFAULT_MASS_KG,
    distanceMeters: RIEL_DEFAULT_DISTANCE_M,
    muesca: 1,
    servoAngle: 0,
    transitTimeSeconds: 0,
    averageVelocity: 0,
    finalVelocity: 0,
    acceleration: 0,
    netForce: 0,
    kineticEnergy: 0,
    momentum: 0,
    experimentState: 'idle',
    originType: undefined,
    viewMode: explicitView ?? 'math',
    history: createInitialHistory(),
  }));

  const [isHydrating, setIsHydrating] = useState<boolean>(Boolean(sensorId));
  const [hydrationError, setHydrationError] = useState<string | null>(null);

  useEffect(() => {
    if (!sensorId) return;

    let cancelled = false;

    const hydrate = async () => {
      try {
        const res = await fetchPublicLatestSensorState(sensorId, {
          token: embedToken,
          historyLimit: MAX_HISTORY_POINTS,
        });
        if (cancelled) return;

        const sortedHistory = [...(res.history || [])].sort((a, b) => {
          const ta = new Date(a.recordedAt || a.receivedAt).getTime();
          const tb = new Date(b.recordedAt || b.receivedAt).getTime();
          return ta - tb;
        });

        const hydratedPoints: RielTelemetryPoint[] = [];
        for (const entry of sortedHistory) {
          const norm = normalizeRielNewtonPayload(
            entry.payload,
            entry.originType,
            RIEL_DEFAULT_MASS_KG,
            RIEL_DEFAULT_DISTANCE_M
          );
          if (
            norm.hasTelemetry &&
            !norm.isReset &&
            (norm.finalVelocity !== undefined || norm.averageVelocity !== undefined)
          ) {
            hydratedPoints.push({
              timeMs: (norm.transitTimeSeconds ?? 0) * 1000,
              velocity: norm.finalVelocity ?? norm.averageVelocity ?? 0,
              acceleration: norm.acceleration ?? 0,
              position: norm.distanceMeters ?? RIEL_DEFAULT_DISTANCE_M,
              force: norm.netForce ?? 0,
              timestamp: new Date(entry.recordedAt || entry.receivedAt).getTime() || hydratedPoints.length,
            });
          }
        }

        const latestNorm = normalizeRielNewtonPayload(
          res.latestReading?.payload,
          res.latestReading?.originType,
          RIEL_DEFAULT_MASS_KG,
          RIEL_DEFAULT_DISTANCE_M
        );

        setState((prev) => {
          if (!latestNorm.hasTelemetry) {
            return {
              ...prev,
              sensorName: res.name || prev.sensorName,
              viewMode: explicitView ?? prev.viewMode,
              history: hydratedPoints.length > 0 ? hydratedPoints.slice(-MAX_HISTORY_POINTS) : prev.history,
            };
          }

          if (latestNorm.isReset) {
            return {
              ...prev,
              sensorName: res.name || prev.sensorName,
              muesca: latestNorm.muesca ?? 1,
              servoAngle: latestNorm.servoAngle ?? 0,
              transitTimeSeconds: 0,
              averageVelocity: 0,
              finalVelocity: 0,
              acceleration: 0,
              netForce: 0,
              kineticEnergy: 0,
              momentum: 0,
              experimentState: 'idle',
              originType: latestNorm.originType ?? prev.originType,
              viewMode: explicitView ?? prev.viewMode,
              history: hydratedPoints.length > 0 ? hydratedPoints.slice(-MAX_HISTORY_POINTS) : prev.history,
            };
          }

          return {
            ...prev,
            sensorName: res.name || prev.sensorName,
            cartMassKg: latestNorm.massKg ?? prev.cartMassKg,
            distanceMeters: latestNorm.distanceMeters ?? prev.distanceMeters,
            muesca: latestNorm.muesca ?? prev.muesca,
            servoAngle: latestNorm.servoAngle ?? prev.servoAngle,
            transitTimeSeconds: latestNorm.transitTimeSeconds ?? prev.transitTimeSeconds,
            averageVelocity: latestNorm.averageVelocity ?? prev.averageVelocity,
            finalVelocity: latestNorm.finalVelocity ?? prev.finalVelocity,
            acceleration: latestNorm.acceleration ?? prev.acceleration,
            netForce: latestNorm.netForce ?? prev.netForce,
            kineticEnergy: latestNorm.kineticEnergy ?? prev.kineticEnergy,
            momentum: latestNorm.momentum ?? prev.momentum,
            experimentState: latestNorm.experimentState ?? prev.experimentState,
            originType: latestNorm.originType ?? prev.originType,
            viewMode: explicitView ?? prev.viewMode,
            history: hydratedPoints.length > 0 ? hydratedPoints.slice(-MAX_HISTORY_POINTS) : prev.history,
          };
        });
        setHydrationError(null);
      } catch (err: unknown) {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          setHydrationError(
            'Acceso denegado: token de pantalla inválido, expirado o sensor no público.'
          );
        } else if (err instanceof ApiError && err.status === 404) {
          setHydrationError('Sensor Riel de Newton no encontrado en Botuto / Betty IoT.');
        } else {
          setHydrationError(
            err instanceof Error
              ? err.message
              : 'No se pudo cargar el estado inicial del gemelo digital.'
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
  }, [sensorId, embedToken, explicitView]);

  const handleRealtimeData = useCallback((packet: SensorData) => {
    setState((prev) => {
      const norm = normalizeRielNewtonPayload(
        packet.payload,
        packet.originType,
        prev.cartMassKg,
        prev.distanceMeters
      );
      if (!norm.hasTelemetry) return prev;

      if (norm.isReset) {
        return {
          ...prev,
          muesca: norm.muesca ?? 1,
          servoAngle: norm.servoAngle ?? 0,
          transitTimeSeconds: 0,
          averageVelocity: 0,
          finalVelocity: 0,
          acceleration: 0,
          netForce: 0,
          kineticEnergy: 0,
          momentum: 0,
          experimentState: 'idle',
          originType: norm.originType ?? prev.originType,
        };
      }

      const nextVelocity = norm.finalVelocity ?? norm.averageVelocity ?? prev.finalVelocity;
      const nextAcc = norm.acceleration ?? prev.acceleration;
      const nextForce = norm.netForce ?? prev.netForce;
      const nextDt = norm.transitTimeSeconds ?? prev.transitTimeSeconds;

      const shouldAppendPoint =
        norm.finalVelocity !== undefined ||
        norm.averageVelocity !== undefined ||
        norm.netForce !== undefined;

      const ts = new Date(packet.recordedAt || packet.receivedAt).getTime() || Date.now();
      const nextHistory = shouldAppendPoint
        ? [
            ...prev.history.slice(-(MAX_HISTORY_POINTS - 1)),
            {
              timeMs: nextDt * 1000,
              velocity: nextVelocity,
              acceleration: nextAcc,
              position: norm.distanceMeters ?? prev.distanceMeters,
              force: nextForce,
              timestamp: ts,
            },
          ]
        : prev.history;

      return {
        ...prev,
        cartMassKg: norm.massKg ?? prev.cartMassKg,
        distanceMeters: norm.distanceMeters ?? prev.distanceMeters,
        muesca: norm.muesca ?? prev.muesca,
        servoAngle: norm.servoAngle ?? prev.servoAngle,
        transitTimeSeconds: nextDt,
        averageVelocity: norm.averageVelocity ?? prev.averageVelocity,
        finalVelocity: nextVelocity,
        acceleration: nextAcc,
        netForce: nextForce,
        kineticEnergy: norm.kineticEnergy ?? prev.kineticEnergy,
        momentum: norm.momentum ?? prev.momentum,
        experimentState: norm.experimentState ?? prev.experimentState,
        originType: norm.originType ?? prev.originType,
        history: nextHistory,
      };
    });
  }, []);

  const { isConnected, subscriptionError } = useSensorRealtime(sensorId || null, {
    embedToken,
    onData: handleRealtimeData,
  });

  const activeError = hydrationError || subscriptionError;

  return (
    <div className="min-h-screen w-full bg-[#070b12] text-slate-100 p-3 sm:p-5 flex flex-col gap-3">
      {/* Cabecera compacta MOAP */}
      <header className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-800 bg-slate-900/90 px-4 py-2.5 shadow-lg">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-lg bg-sky-500/15 text-sky-400 shrink-0">
            <Activity className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-white truncate">
              {state.sensorName || 'Riel de Newton'} — Réplica Matemática en Tiempo Real
            </h1>
            <p className="text-[11px] font-mono text-slate-400 truncate">
              Botuto / Betty PaaS · Muesca {state.muesca}/5 · m = {(state.cartMassKg * 1000).toFixed(0)} g · d = {(state.distanceMeters * 100).toFixed(1)} cm
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className="text-xs font-mono border-sky-500/40 bg-sky-500/15 text-sky-300"
          >
            {VIEW_LABELS[state.viewMode]}
          </Badge>

          <Badge
            variant="outline"
            className={`text-xs font-mono ${
              isConnected
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
            }`}
          >
            <Wifi className="h-3 w-3 mr-1" />
            {isConnected ? 'En vivo (WS)' : isHydrating ? 'Cargando...' : 'Reconectando'}
          </Badge>
        </div>
      </header>

      {activeError && (
        <div className="rounded-xl border border-rose-500/50 bg-rose-950/70 px-4 py-2.5 text-xs sm:text-sm text-rose-200 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
          <span>{activeError}</span>
        </div>
      )}

      {state.viewMode === 'math' ? (
        <div className="flex-1 flex flex-col justify-center">
          <MathematicalModelCard
            presentationMode
            cartMassKg={state.cartMassKg}
            averageVelocity={state.averageVelocity}
            finalVelocity={state.finalVelocity}
            acceleration={state.acceleration}
            netForce={state.netForce}
            transitTimeSeconds={state.transitTimeSeconds}
            distanceMeters={state.distanceMeters}
            kineticEnergy={state.kineticEnergy}
            momentum={state.momentum}
            muesca={state.muesca}
            experimentState={state.experimentState}
            originType={state.originType}
          />
        </div>
      ) : (
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
          <div className="lg:col-span-7 flex flex-col">
            <MathematicalModelCard
              presentationMode
              cartMassKg={state.cartMassKg}
              averageVelocity={state.averageVelocity}
              finalVelocity={state.finalVelocity}
              acceleration={state.acceleration}
              netForce={state.netForce}
              transitTimeSeconds={state.transitTimeSeconds}
              distanceMeters={state.distanceMeters}
              kineticEnergy={state.kineticEnergy}
              momentum={state.momentum}
              muesca={state.muesca}
              experimentState={state.experimentState}
              originType={state.originType}
            />
          </div>

          <div className="lg:col-span-5 flex flex-col gap-3">
            <RealtimeTelemetryChart dataHistory={state.history} />

            {state.viewMode === 'full' && (
              <div className="grid grid-cols-2 gap-2.5">
                <Card className="border border-slate-800 bg-slate-900/85 text-slate-100">
                  <CardContent className="p-3 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 uppercase">
                      <span>Velocidad Final</span>
                      <Gauge className="h-3.5 w-3.5 text-sky-400" />
                    </div>
                    <div className="text-2xl font-black font-mono text-sky-400">
                      {state.finalVelocity.toFixed(3)} m/s
                    </div>
                  </CardContent>
                </Card>

                <Card className="border border-slate-800 bg-slate-900/85 text-slate-100">
                  <CardContent className="p-3 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 uppercase">
                      <span>Fuerza Neta</span>
                      <Cpu className="h-3.5 w-3.5 text-emerald-400" />
                    </div>
                    <div className="text-2xl font-black font-mono text-emerald-400">
                      {state.netForce.toFixed(4)} N
                    </div>
                  </CardContent>
                </Card>

                <Card className="border border-slate-800 bg-slate-900/85 text-slate-100">
                  <CardContent className="p-3 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 uppercase">
                      <span>Energía Cinética</span>
                      <Target className="h-3.5 w-3.5 text-orange-400" />
                    </div>
                    <div className="text-2xl font-black font-mono text-orange-400">
                      {state.kineticEnergy.toFixed(4)} J
                    </div>
                  </CardContent>
                </Card>

                <Card className="border border-slate-800 bg-slate-900/85 text-slate-100">
                  <CardContent className="p-3 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 uppercase">
                      <span>Servo Compuerta</span>
                      <Activity className="h-3.5 w-3.5 text-purple-400" />
                    </div>
                    <div className="text-2xl font-black font-mono text-purple-400">
                      {state.servoAngle.toFixed(0)}°
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
