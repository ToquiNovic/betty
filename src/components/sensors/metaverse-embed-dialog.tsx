'use client';

import React, { useMemo, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { createSensorEmbedToken } from '@/lib/api/sensors';
import { toast } from '@/lib/toast';
import { Check, Copy, Globe, KeyRound, Loader2, MonitorPlay } from 'lucide-react';

interface MetaverseEmbedDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'sensor' | 'dashboard';
  targetId: string;
  targetName: string;
  availableMetrics?: string[];
  initialPublicEmbed?: boolean;
  onSensorUpdated?: () => void;
}

export function MetaverseEmbedDialog({
  open,
  onOpenChange,
  mode,
  targetId,
  targetName,
  availableMetrics = [],
  initialPublicEmbed = false,
  onSensorUpdated,
}: MetaverseEmbedDialogProps) {
  const [selectedMetric, setSelectedMetric] = useState<string>(
    availableMetrics[0] || ''
  );
  const [expiresIn, setExpiresIn] = useState<string>('90d');
  const [publicEmbed, setPublicEmbed] = useState<boolean>(initialPublicEmbed);
  const [embedToken, setEmbedToken] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const effectiveMetric = useMemo(() => {
    if (selectedMetric && availableMetrics.includes(selectedMetric)) {
      return selectedMetric;
    }
    return availableMetrics[0] || selectedMetric || '';
  }, [selectedMetric, availableMetrics]);

  const origin =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://botuto.laboratorio3d.online';

  const moapUrl = useMemo(() => {
    if (mode === 'dashboard') {
      return `${origin}/es/embed/dashboard/${targetId}`;
    }

    const params = new URLSearchParams();
    if (effectiveMetric) {
      params.set('metric', effectiveMetric);
    }
    if (!publicEmbed && embedToken) {
      params.set('token', embedToken);
    }
    const qs = params.toString();
    return `${origin}/es/embed/sensor/${targetId}${qs ? `?${qs}` : ''}`;
  }, [mode, origin, targetId, effectiveMetric, publicEmbed, embedToken]);

  const primDescription = useMemo(() => {
    if (mode === 'dashboard') {
      return `url:${origin};dashboard:${targetId}`;
    }
    const parts = [`url:${origin}`, `sensor:${targetId}`];
    if (effectiveMetric) parts.push(`metric:${effectiveMetric}`);
    return parts.join(';');
  }, [mode, origin, targetId, effectiveMetric]);

  const notecardConfig = useMemo(() => {
    if (mode === 'dashboard') {
      return [
        `url:${origin}`,
        `dashboard:${targetId}`,
        `face:-1`,
      ].join('\n');
    }
    const lines = [`url:${origin}`, `sensor:${targetId}`];
    if (effectiveMetric) lines.push(`metric:${effectiveMetric}`);
    if (!publicEmbed && embedToken) lines.push(`token:${embedToken}`);
    lines.push('face:-1');
    return lines.join('\n');
  }, [mode, origin, targetId, effectiveMetric, publicEmbed, embedToken]);

  const handleGenerateAccess = async (nextPublic?: boolean) => {
    if (mode !== 'sensor') return;
    const usePublic = nextPublic !== undefined ? nextPublic : publicEmbed;

    setIsGenerating(true);
    try {
      const res = await createSensorEmbedToken(targetId, {
        expiresIn,
        publicEmbed: usePublic,
      });
      setEmbedToken(res.embedToken);
      setPublicEmbed(res.publicEmbed);
      onSensorUpdated?.();
      toast.success(
        res.publicEmbed
          ? 'Sensor habilitado para pantallas públicas del Metaverso'
          : 'Token MOAP de solo lectura generado'
      );
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'No se pudo generar el acceso MOAP'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopy = (label: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedKey(label);
    toast.success(`${label} copiado al portapapeles`);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const primDescTooLong = primDescription.length > 127;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-amber-500/15 text-amber-500">
              <MonitorPlay className="h-4 w-4" />
            </div>
            <div>
              <DialogTitle className="text-base">
                Proyectar en Metaverso (MOAP OpenSim)
              </DialogTitle>
              <DialogDescription className="text-xs">
                Configura {targetName} para mostrar gráficas en tiempo real dentro de Firestorm Viewer.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {mode === 'sensor' && (
            <div className="rounded-lg border bg-muted/30 p-3 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Métrica inicial</Label>
                  {availableMetrics.length > 0 ? (
                    <Select
                      value={effectiveMetric}
                      onValueChange={(v) => {
                        if (v) setSelectedMetric(v);
                      }}
                    >
                      <SelectTrigger className="h-8 text-xs font-mono">
                        <SelectValue placeholder="Seleccionar métrica" />
                      </SelectTrigger>
                      <SelectContent>
                        {availableMetrics.map((m) => (
                          <SelectItem key={m} value={m} className="text-xs font-mono">
                            {m}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      value={selectedMetric}
                      onChange={(e) => setSelectedMetric(e.target.value)}
                      placeholder="ej: v_avg"
                      className="h-8 text-xs font-mono"
                    />
                  )}
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Expiración del token</Label>
                  <Select
                    value={expiresIn}
                    onValueChange={(v) => {
                      if (v) setExpiresIn(v);
                    }}
                  >
                    <SelectTrigger className="h-8 text-xs font-mono">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="30d" className="text-xs font-mono">30 días</SelectItem>
                      <SelectItem value="90d" className="text-xs font-mono">90 días</SelectItem>
                      <SelectItem value="365d" className="text-xs font-mono">365 días</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <Switch
                    id="public-embed-switch"
                    checked={publicEmbed}
                    onCheckedChange={(checked) => {
                      setPublicEmbed(checked);
                      void handleGenerateAccess(checked);
                    }}
                    disabled={isGenerating}
                  />
                  <Label htmlFor="public-embed-switch" className="text-xs cursor-pointer flex items-center gap-1.5">
                    <Globe className="h-3.5 w-3.5 text-emerald-500" />
                    Acceso público sin token (URL corta)
                  </Label>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-7 text-xs gap-1.5"
                  onClick={() => void handleGenerateAccess()}
                  disabled={isGenerating}
                >
                  {isGenerating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <KeyRound className="h-3.5 w-3.5" />
                  )}
                  {embedToken ? 'Renovar Token' : 'Generar Acceso'}
                </Button>
              </div>
            </div>
          )}

          {/* 1. URL directa MOAP */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold">
                1. URL directa para Media-on-a-Prim (1280×720)
              </Label>
              <Badge variant="outline" className="text-[10px] font-mono">
                {moapUrl.length} / 1024 bytes
              </Badge>
            </div>
            <div className="flex gap-2">
              <Input
                readOnly
                value={moapUrl}
                className="h-8 text-xs font-mono"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 shrink-0 gap-1 text-xs"
                onClick={() => handleCopy('URL MOAP', moapUrl)}
              >
                {copiedKey === 'URL MOAP' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                Copiar
              </Button>
            </div>
          </div>

          {/* 2. Descripción del Prim */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold">
                2. Descripción del Prim (para script <code className="font-mono">UA3D_BettyChartsScreen.lsl</code>)
              </Label>
              <Badge
                variant="outline"
                className={`text-[10px] font-mono ${
                  primDescTooLong ? 'text-amber-500 border-amber-500/40' : ''
                }`}
              >
                {primDescription.length} / 127 bytes
              </Badge>
            </div>
            <div className="flex gap-2">
              <Input
                readOnly
                value={primDescription}
                className="h-8 text-xs font-mono"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 shrink-0 gap-1 text-xs"
                onClick={() => handleCopy('Descripción del Prim', primDescription)}
              >
                {copiedKey === 'Descripción del Prim' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                Copiar
              </Button>
            </div>
          </div>

          {/* 3. Notecard para token privado o config completa */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold">
                3. Notecard <code className="font-mono">UA3D_BettyCharts.cfg</code> (opcional si usas token privado)
              </Label>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-6 text-[11px] gap-1"
                onClick={() => handleCopy('Notecard', notecardConfig)}
              >
                {copiedKey === 'Notecard' ? (
                  <Check className="h-3 w-3 text-emerald-500" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                Copiar Notecard
              </Button>
            </div>
            <pre className="rounded-md border bg-muted/40 p-2.5 text-[11px] font-mono whitespace-pre-wrap break-all">
              {notecardConfig}
            </pre>
          </div>

          {mode === 'sensor' && !publicEmbed && !embedToken && (
            <Alert>
              <AlertDescription className="text-xs">
                Activa <strong>Acceso público sin token</strong> (recomendado para pantallas rápidas con la Descripción del Prim) o presiona <strong>Generar Acceso</strong> y guarda el token en la notecard <code className="font-mono">UA3D_BettyCharts.cfg</code>.
              </AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
