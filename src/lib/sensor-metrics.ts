import type { SensorData } from '@/types';

const IGNORED_META_KEYS = new Set(['timestamp', 'received_at', 'recorded_at']);

/**
 * Extracts finite numeric metric keys from a telemetry payload,
 * checking both top-level fields and nested `payload.metrics`.
 */
export function extractNumericMetricKeys(readings: SensorData[]): string[] {
  const keys = new Set<string>();

  for (const item of readings) {
    if (!item.payload || typeof item.payload !== 'object') continue;
    const payload = item.payload as Record<string, unknown>;

    for (const [k, v] of Object.entries(payload)) {
      if (!IGNORED_META_KEYS.has(k) && typeof v === 'number' && Number.isFinite(v)) {
        keys.add(k);
      }
    }

    const nested = payload.metrics;
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
      for (const [k, v] of Object.entries(nested as Record<string, unknown>)) {
        if (!IGNORED_META_KEYS.has(k) && typeof v === 'number' && Number.isFinite(v)) {
          keys.add(k);
        }
      }
    }
  }

  return Array.from(keys);
}

/**
 * Resolves a numeric metric value from top-level `payload` or `payload.metrics`.
 */
export function getNumericMetricValue(
  payload: Record<string, unknown> | null | undefined,
  metricKey: string
): number | null {
  if (!payload || typeof payload !== 'object') return null;

  const direct = payload[metricKey];
  if (typeof direct === 'number' && Number.isFinite(direct)) {
    return direct;
  }

  const nested = payload.metrics;
  if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
    const nestedVal = (nested as Record<string, unknown>)[metricKey];
    if (typeof nestedVal === 'number' && Number.isFinite(nestedVal)) {
      return nestedVal;
    }
  }

  return null;
}
