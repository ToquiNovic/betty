'use client';

import React from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Sparkles, Sigma, Atom, Scale, Flame, Gauge, Radio } from 'lucide-react';
import katex from 'katex';
import type { RielExperimentState, RielOriginType } from '@/lib/riel-newton-telemetry';

interface RielMathematicalModelCardProps {
  cartMassKg?: number;
  averageVelocity?: number;
  finalVelocity?: number;
  acceleration?: number;
  netForce?: number;
  transitTimeSeconds?: number;
  distanceMeters?: number;
  kineticEnergy?: number;
  momentum?: number;
  muesca?: number;
  experimentState?: RielExperimentState;
  originType?: RielOriginType;
  presentationMode?: boolean;
}

const ORIGIN_META: Record<'metaverso' | 'sensor' | 'auto', { label: string; badgeClass: string }> = {
  metaverso: {
    label: 'Gemelo Virtual OpenSim',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-400/40',
  },
  sensor: {
    label: 'Hardware Físico ESP32',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40',
  },
  auto: {
    label: 'Modelo Dinámico en Vivo',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-400/40',
  },
};

const STATE_META: Record<RielExperimentState, { label: string; badgeClass: string }> = {
  idle: {
    label: 'Estado: Reposo / En S1',
    badgeClass: 'text-slate-300 border-slate-500/40 bg-slate-500/10',
  },
  running: {
    label: 'Estado: Móvil en Tránsito',
    badgeClass: 'text-amber-300 border-amber-500/50 bg-amber-500/15',
  },
  impact: {
    label: 'Estado: Impacto Registrado',
    badgeClass: 'text-emerald-300 border-emerald-500/50 bg-emerald-500/15',
  },
};

function MathView({
  latex,
  className = '',
  presentationMode = false,
}: {
  latex: string;
  className?: string;
  presentationMode?: boolean;
}) {
  const html = React.useMemo(() => {
    try {
      return katex.renderToString(latex, {
        displayMode: true,
        throwOnError: false,
      });
    } catch {
      return latex;
    }
  }, [latex]);

  return (
    <div
      className={`overflow-x-auto py-1 text-center font-mono ${
        presentationMode
          ? 'text-slate-100 [&_.katex]:text-[1.12em] sm:[&_.katex]:text-[1.22em]'
          : ''
      } ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function MathematicalModelCard({
  cartMassKg = 0.03,
  averageVelocity,
  finalVelocity = 0,
  acceleration = 0,
  netForce = 0,
  transitTimeSeconds = 0,
  distanceMeters = 0.475,
  kineticEnergy,
  momentum,
  muesca,
  experimentState,
  originType,
  presentationMode = false,
}: RielMathematicalModelCardProps) {
  const hasMeasurement = finalVelocity > 0 || netForce > 0 || transitTimeSeconds > 0;

  const resolvedState: RielExperimentState =
    experimentState ?? (hasMeasurement ? 'impact' : 'idle');
  const stateMeta = STATE_META[resolvedState];

  const resolvedOrigin = originType ?? 'auto';
  const originMeta = ORIGIN_META[resolvedOrigin];

  const massGrams = (cartMassKg * 1000).toFixed(0);
  const vAvg =
    averageVelocity !== undefined
      ? averageVelocity
      : transitTimeSeconds > 0
      ? distanceMeters / transitTimeSeconds
      : finalVelocity > 0
      ? finalVelocity / 2
      : 0;
  const ek = kineticEnergy ?? 0.5 * cartMassKg * Math.pow(finalVelocity, 2);
  const p = momentum ?? cartMassKg * finalVelocity;
  const work = netForce * distanceMeters;
  const impulse = transitTimeSeconds > 0 ? netForce * transitTimeSeconds : p;

  const newtonLatex = `\\vec{F}_{\\text{neta}} = m \\cdot \\vec{a} = \\dfrac{d\\vec{p}}{dt}, \\quad a = \\dfrac{2d}{\\Delta t^2} = \\dfrac{v_f^2 - v_0^2}{2d}`;

  const evaluationLatex = hasMeasurement
    ? `m = ${massGrams}\\,\\text{g}, \\; \\Delta t = ${transitTimeSeconds.toFixed(3)}\\,\\text{s}, \\; a = ${acceleration.toFixed(3)}\\,\\text{m/s}^2 \\implies F_{\\text{neta}} = (${cartMassKg.toFixed(3)})(${acceleration.toFixed(3)}) = ${netForce.toFixed(4)}\\,\\text{N}`
    : `m = ${massGrams}\\,\\text{g}, \\quad d = ${(distanceMeters * 100).toFixed(1)}\\,\\text{cm} = ${distanceMeters.toFixed(3)}\\,\\text{m} \\quad (\\text{Listo para ensayo})`;

  const kinematicsLatex = `v_{\\text{prom}} = \\dfrac{d}{\\Delta t}, \\quad v_f = v_0 + a\\,\\Delta t, \\quad x(t) = \\dfrac{1}{2}a t^2`;
  const kinematicsEvalLatex = hasMeasurement
    ? `v_{\\text{prom}} = \\dfrac{${distanceMeters.toFixed(3)}}{${(transitTimeSeconds || 0.001).toFixed(3)}} = ${vAvg.toFixed(3)}\\,\\text{m/s}, \\quad v_f = ${finalVelocity.toFixed(3)}\\,\\text{m/s}`
    : `v_{\\text{prom}} = 0.000\\,\\text{m/s}, \\quad v_f = 0.000\\,\\text{m/s}`;

  const workEnergyLatex = `W_{\\text{neto}} = F_{\\text{neta}} \\cdot d = \\Delta E_k = \\dfrac{1}{2}m v_f^2 - \\dfrac{1}{2}m v_0^2`;
  const workEnergyEvalLatex = hasMeasurement
    ? `W = (${netForce.toFixed(4)})(${distanceMeters.toFixed(3)}) = ${work.toFixed(4)}\\,\\text{J} \\approx E_k = ${ek.toFixed(4)}\\,\\text{J}`
    : `W_{\\text{neto}} = 0.0000\\,\\text{J}, \\quad E_k = 0.0000\\,\\text{J}`;

  const impulseLatex = `J = \\int_0^{\\Delta t} F\\,dt = F_{\\text{neta}}\\,\\Delta t = \\Delta p = m(v_f - v_0)`;
  const impulseEvalLatex = hasMeasurement
    ? `J = (${netForce.toFixed(4)})(${transitTimeSeconds.toFixed(3)}) = ${impulse.toFixed(4)}\\,\\text{N}\\cdot\\text{s} \\mid p = ${p.toFixed(4)}\\,\\text{N}\\cdot\\text{s}`
    : `J = \\Delta p = 0.0000\\,\\text{N}\\cdot\\text{s}`;

  return (
    <Card
      className={
        presentationMode
          ? 'border border-slate-700/80 bg-slate-950/95 text-slate-100 shadow-2xl overflow-hidden'
          : 'border border-border/80 bg-card/80 backdrop-blur-xs shadow-sm overflow-hidden'
      }
    >
      <CardHeader
        className={`flex flex-row items-center justify-between gap-3 space-y-0 ${
          presentationMode
            ? 'px-5 py-3.5 border-b border-slate-800 bg-slate-900/70'
            : 'p-4 pb-2 border-b border-border/60'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`rounded-lg bg-purple-500/15 text-purple-400 shrink-0 ${
              presentationMode ? 'p-2' : 'p-1.5'
            }`}
          >
            <Atom className={presentationMode ? 'h-5 w-5' : 'h-4 w-4'} />
          </div>
          <div className="min-w-0">
            <CardTitle
              className={`font-bold tracking-tight truncate ${
                presentationMode ? 'text-base sm:text-lg text-slate-50' : 'text-sm text-foreground'
              }`}
            >
              Modelo Físico-Matemático: Dinámica Clásica &amp; Segunda Ley de Newton
            </CardTitle>
            <p
              className={`font-mono truncate ${
                presentationMode
                  ? 'text-xs text-slate-400'
                  : 'text-[11px] text-muted-foreground'
              }`}
            >
              Ecuaciones en tiempo real de fuerza neta, MRUA, trabajo mecánico, energía cinética e impulso
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
          {(presentationMode || originType !== undefined) && (
            <Badge
              variant="outline"
              className={`font-mono font-semibold ${
                presentationMode ? 'text-xs px-2.5 py-1' : 'text-[11px]'
              } ${originMeta.badgeClass}`}
            >
              <Radio className="h-3 w-3 mr-1" />
              {originMeta.label}
            </Badge>
          )}
          <Badge
            variant="outline"
            className={`font-mono bg-sky-500/10 text-sky-400 border-sky-500/30 ${
              presentationMode ? 'text-xs px-2.5 py-1' : 'text-[11px]'
            }`}
          >
            <Sparkles className="h-3 w-3 mr-1" />
            {muesca ? `Muesca ${muesca}/5` : 'Principia Mathematica'}
          </Badge>
        </div>
      </CardHeader>

      <CardContent
        className={
          presentationMode ? 'p-5 space-y-4 text-sm' : 'p-4 pt-3 space-y-4 text-xs'
        }
      >
        {/* Bloque 1: Ley Fundamental de la Dinámica */}
        <div
          className={`rounded-xl border border-purple-500/35 bg-purple-500/10 ${
            presentationMode ? 'p-4 space-y-2.5' : 'p-3.5 space-y-2'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`font-bold flex items-center gap-1.5 ${
                presentationMode ? 'text-sm text-purple-300' : 'text-xs text-purple-400'
              }`}
            >
              <Sigma className={presentationMode ? 'h-4 w-4' : 'h-3.5 w-3.5'} />
              Segunda Ley de Newton (F = m · a):
            </span>
            {presentationMode ? (
              <Badge variant="outline" className={`text-xs font-mono ${stateMeta.badgeClass}`}>
                {stateMeta.label}
              </Badge>
            ) : (
              <span className="text-[10px] font-mono text-muted-foreground">
                {stateMeta.label}
              </span>
            )}
          </div>

          <MathView latex={newtonLatex} presentationMode={presentationMode} />
          <MathView
            latex={evaluationLatex}
            presentationMode={presentationMode}
            className="text-amber-300"
          />

          {presentationMode && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
              <div className="rounded-lg border border-slate-700/80 bg-slate-900/85 px-3 py-2">
                <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                  Fuerza Neta (F)
                </div>
                <div className="text-xl font-black font-mono text-emerald-400">
                  {netForce.toFixed(4)} N
                </div>
                <div className="text-[11px] font-mono text-slate-400">
                  m = {massGrams} g ({cartMassKg.toFixed(3)} kg)
                </div>
              </div>

              <div className="rounded-lg border border-slate-700/80 bg-slate-900/85 px-3 py-2">
                <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                  Aceleración (a)
                </div>
                <div className="text-xl font-black font-mono text-amber-400">
                  {acceleration.toFixed(3)} m/s²
                </div>
                <div className="text-[11px] font-mono text-slate-400">
                  Δt = {transitTimeSeconds.toFixed(3)} s
                </div>
              </div>

              <div className="rounded-lg border border-slate-700/80 bg-slate-900/85 px-3 py-2">
                <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                  Velocidad Final (vf)
                </div>
                <div className="text-xl font-black font-mono text-sky-400">
                  {finalVelocity.toFixed(3)} m/s
                </div>
                <div className="text-[11px] font-mono text-slate-400">
                  v_avg = {vAvg.toFixed(3)} m/s
                </div>
              </div>

              <div className="rounded-lg border border-slate-700/80 bg-slate-900/85 px-3 py-2">
                <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                  Energía / Momento
                </div>
                <div className="text-xl font-black font-mono text-orange-400">
                  {ek.toFixed(4)} J
                </div>
                <div className="text-[11px] font-mono text-slate-400">
                  p = {p.toFixed(4)} N·s
                </div>
              </div>
            </div>
          )}

          <p
            className={`leading-relaxed ${
              presentationMode
                ? 'text-xs text-slate-300'
                : 'text-[11px] text-muted-foreground'
            }`}
          >
            La aceleración comunicada al móvil sobre el riel sin fricción es directamente proporcional a la fuerza neta del émbolo percutor (F_neta) e inversamente proporcional a la masa inercial (m).
          </p>
        </div>

        {/* Bloque 2: Cinemática MRUA + Trabajo-Energía + Impulso */}
        <div
          className={`grid grid-cols-1 gap-3 ${
            presentationMode ? 'md:grid-cols-3' : 'md:grid-cols-2'
          }`}
        >
          {/* Cinemática MRUA (en modo presentación aporta todas las ecuaciones del modelo) */}
          {presentationMode && (
            <div className="p-3.5 rounded-lg border border-slate-700/80 bg-slate-900/75 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-300 font-semibold">
                <span className="flex items-center gap-1.5">
                  <Gauge className="h-3.5 w-3.5 text-sky-400" />
                  <span>Cinemática MRUA</span>
                </span>
                <span className="font-mono text-sky-400 text-xs">
                  d = {(distanceMeters * 100).toFixed(1)} cm
                </span>
              </div>
              <MathView latex={kinematicsLatex} presentationMode />
              <MathView
                latex={kinematicsEvalLatex}
                presentationMode
                className="text-sky-300 [&_.katex]:text-[0.95em]"
              />
            </div>
          )}

          {/* Ecuación de Trabajo y Energía */}
          <div
            className={`rounded-lg border space-y-1.5 ${
              presentationMode
                ? 'p-3.5 border-slate-700/80 bg-slate-900/75'
                : 'p-3 border-border/70 bg-background/60'
            }`}
          >
            <div
              className={`flex items-center justify-between font-semibold ${
                presentationMode ? 'text-xs text-slate-300' : 'text-[11px] text-muted-foreground'
              }`}
            >
              <span className="flex items-center gap-1">
                <Flame className="h-3.5 w-3.5 text-orange-400" />
                <span>Teorema Trabajo - Energía Cinética</span>
              </span>
              <span className="font-mono text-orange-400 text-[10px]">
                {hasMeasurement ? `Ek = ${ek.toFixed(4)} J` : 'Ek = 0 J'}
              </span>
            </div>
            <MathView latex={workEnergyLatex} presentationMode={presentationMode} />
            <MathView
              latex={workEnergyEvalLatex}
              presentationMode={presentationMode}
              className="text-orange-300 [&_.katex]:text-[0.95em]"
            />
            {!presentationMode && (
              <p className="text-[10px] text-muted-foreground">
                El trabajo mecánico transferido por el resorte (W = F · d = {work.toFixed(4)} J) se transforma íntegramente en energía cinética de traslación.
              </p>
            )}
          </div>

          {/* Impulso y Cantidad de Movimiento */}
          <div
            className={`rounded-lg border space-y-1.5 ${
              presentationMode
                ? 'p-3.5 border-slate-700/80 bg-slate-900/75'
                : 'p-3 border-border/70 bg-background/60'
            }`}
          >
            <div
              className={`flex items-center justify-between font-semibold ${
                presentationMode ? 'text-xs text-slate-300' : 'text-[11px] text-muted-foreground'
              }`}
            >
              <span className="flex items-center gap-1">
                <Scale className="h-3.5 w-3.5 text-violet-400" />
                <span>Impulso y Momento Lineal</span>
              </span>
              <span className="font-mono text-violet-400 text-[10px]">
                {hasMeasurement ? `p = ${p.toFixed(4)} N·s` : 'p = 0 N·s'}
              </span>
            </div>
            <MathView latex={impulseLatex} presentationMode={presentationMode} />
            <MathView
              latex={impulseEvalLatex}
              presentationMode={presentationMode}
              className="text-violet-300 [&_.katex]:text-[0.95em]"
            />
            {!presentationMode && (
              <p className="text-[10px] text-muted-foreground">
                La integral temporal de la fuerza impulsora comunicada en el instante inicial equivale a la cantidad de movimiento total transferida al móvil.
              </p>
            )}
          </div>
        </div>

        {/* Descripción de Cinemática por Fotocompuertas */}
        <div
          className={`rounded-lg border leading-relaxed ${
            presentationMode
              ? 'p-3 border-sky-500/25 bg-sky-500/10 text-xs text-slate-300'
              : 'p-2.5 border-sky-500/20 bg-sky-500/5 text-[11px] text-muted-foreground'
          }`}
        >
          <strong className="text-sky-400 font-semibold">Adquisición por Fotocompuertas: </strong>
          Captura el paso en S1 (0 cm), S2 (2.4 cm), S3 (4.8 cm), S4 (7.2 cm) e impacto en meta a {(distanceMeters * 100).toFixed(1)} cm para evaluar en vivo F = m·a, ΔEk y Δp.
        </div>
      </CardContent>
    </Card>
  );
}
