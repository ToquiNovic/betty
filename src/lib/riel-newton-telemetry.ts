export type RielExperimentState = 'idle' | 'running' | 'impact';
export type RielEmbedViewMode = 'math' | 'math_chart' | 'full';
export type RielOriginType = 'sensor' | 'metaverso';

export const RIEL_EMBED_VIEW_MODES: readonly RielEmbedViewMode[] = [
  'math',
  'math_chart',
  'full',
];

export const RIEL_DEFAULT_DISTANCE_M = 0.475;
export const RIEL_DEFAULT_MASS_KG = 0.03;

export interface NormalizedRielTelemetry {
  hasTelemetry: boolean;
  isReset: boolean;
  runId?: number;
  muesca?: number;
  servoAngle?: number;
  distanceMeters?: number;
  massKg?: number;
  transitTimeSeconds?: number;
  averageVelocity?: number;
  finalVelocity?: number;
  acceleration?: number;
  netForce?: number;
  kineticEnergy?: number;
  momentum?: number;
  inTransit?: boolean;
  impactConfirmed?: boolean;
  experimentState?: RielExperimentState;
  originType?: RielOriginType;
  checkpoint?: number;
  ballPositionMeters?: number;
}

function toFiniteNumber(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : undefined;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function toOptionalBoolean(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return undefined;
    return value !== 0;
  }
  if (typeof value === 'string') {
    const norm = value.trim().toLowerCase();
    if (norm === 'true' || norm === '1') return true;
    if (norm === 'false' || norm === '0') return false;
  }
  return undefined;
}

export function parseRielEmbedViewMode(value: unknown): RielEmbedViewMode | undefined {
  if (typeof value !== 'string') return undefined;
  const candidate = value.trim().toLowerCase() as RielEmbedViewMode;
  return RIEL_EMBED_VIEW_MODES.includes(candidate) ? candidate : undefined;
}

export function parseRielOriginType(value: unknown): RielOriginType | undefined {
  if (typeof value !== 'string') return undefined;
  const candidate = value.trim().toLowerCase();
  if (candidate === 'sensor' || candidate === 'metaverso') {
    return candidate;
  }
  return undefined;
}

function parseExperimentState(value: unknown): RielExperimentState | undefined {
  if (typeof value !== 'string') return undefined;
  const candidate = value.trim().toLowerCase();
  if (candidate === 'idle' || candidate === 'running' || candidate === 'impact') {
    return candidate;
  }
  return undefined;
}

/**
 * Normalizes telemetry packets arriving from ESP32 firmware, WebSerial/BLE,
 * or OpenSimulator LSL (`Activador_Servo_Menu` / `Bola_Movimiento_Fisico`).
 */
export function normalizeRielNewtonPayload(
  rawPayload: unknown,
  originType?: string | null,
  fallbackMassKg = RIEL_DEFAULT_MASS_KG,
  fallbackDistanceM = RIEL_DEFAULT_DISTANCE_M
): NormalizedRielTelemetry {
  const fallbackOrigin = parseRielOriginType(originType);

  if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
    return { hasTelemetry: false, isReset: false, originType: fallbackOrigin };
  }

  const outer = rawPayload as Record<string, unknown>;
  const rawMetrics = outer.metrics;
  const metrics =
    rawMetrics && typeof rawMetrics === 'object' && !Array.isArray(rawMetrics)
      ? (rawMetrics as Record<string, unknown>)
      : null;

  const src: Record<string, unknown> = metrics ? { ...metrics, ...outer } : outer;

  const eventName = typeof src.event === 'string' ? src.event.trim().toUpperCase() : '';
  const commandName = typeof src.command === 'string' ? src.command.trim().toUpperCase() : '';
  const isPing = toOptionalBoolean(src.ping) === true;

  const isReset = eventName === 'RESET' || commandName === 'RESET';
  const transitTimeSeconds =
    toFiniteNumber(src.transit_time_s) ??
    toFiniteNumber(src.t_total) ??
    toFiniteNumber(src.dt);
  const distanceMeters =
    toFiniteNumber(src.distance_m) ??
    toFiniteNumber(src.distance) ??
    fallbackDistanceM;
  const averageVelocity =
    toFiniteNumber(src.v_avg) ??
    (transitTimeSeconds && transitTimeSeconds > 0
      ? distanceMeters / transitTimeSeconds
      : undefined);
  const acceleration =
    toFiniteNumber(src.acceleration) ??
    toFiniteNumber(src.acc) ??
    (transitTimeSeconds && transitTimeSeconds > 0
      ? (2 * distanceMeters) / (transitTimeSeconds * transitTimeSeconds)
      : undefined);
  const finalVelocity =
    toFiniteNumber(src.v_final) ??
    (acceleration !== undefined && transitTimeSeconds !== undefined
      ? acceleration * transitTimeSeconds
      : averageVelocity !== undefined
      ? 2 * averageVelocity
      : undefined);
  const netForce = toFiniteNumber(src.net_force_N) ?? toFiniteNumber(src.force);

  const explicitMass = toFiniteNumber(src.mass_kg) ?? toFiniteNumber(src.cart_mass_kg);
  const inferredMass =
    explicitMass ??
    (netForce !== undefined &&
    acceleration !== undefined &&
    netForce > 0 &&
    acceleration > 0.001
      ? Number((netForce / acceleration).toFixed(4))
      : undefined);
  const massKg = inferredMass ?? fallbackMassKg;

  const kineticEnergy =
    toFiniteNumber(src.kinetic_energy_J) ??
    toFiniteNumber(src.ek) ??
    (finalVelocity !== undefined ? 0.5 * massKg * finalVelocity * finalVelocity : undefined);
  const momentum =
    toFiniteNumber(src.momentum_Ns) ??
    toFiniteNumber(src.momentum) ??
    toFiniteNumber(src.p) ??
    (finalVelocity !== undefined ? massKg * finalVelocity : undefined);

  const muesca = toFiniteNumber(src.muesca);
  const runId = toFiniteNumber(src.run_id);
  const servoAngle = toFiniteNumber(src.servo_angle);
  const inTransit = toOptionalBoolean(src.in_transit);
  const impactConfirmed = toOptionalBoolean(src.impact_confirmed);
  const checkpoint = toFiniteNumber(src.checkpoint);
  const ballPositionMeters = toFiniteNumber(src.ball_position_m);

  const explicitState = parseExperimentState(src.experiment_state);
  const experimentState: RielExperimentState | undefined =
    explicitState ??
    (isReset
      ? 'idle'
      : impactConfirmed === true
      ? 'impact'
      : inTransit === true
      ? 'running'
      : undefined);

  const hasTelemetry =
    !isPing &&
    (isReset ||
      transitTimeSeconds !== undefined ||
      averageVelocity !== undefined ||
      finalVelocity !== undefined ||
      acceleration !== undefined ||
      netForce !== undefined ||
      kineticEnergy !== undefined ||
      momentum !== undefined ||
      muesca !== undefined ||
      servoAngle !== undefined ||
      inTransit !== undefined ||
      impactConfirmed !== undefined);

  return {
    hasTelemetry,
    isReset,
    runId,
    muesca,
    servoAngle,
    distanceMeters,
    massKg: inferredMass,
    transitTimeSeconds,
    averageVelocity,
    finalVelocity,
    acceleration,
    netForce,
    kineticEnergy,
    momentum,
    inTransit,
    impactConfirmed,
    experimentState,
    originType: parseRielOriginType(src.origin_type) ?? fallbackOrigin,
    checkpoint,
    ballPositionMeters,
  };
}
