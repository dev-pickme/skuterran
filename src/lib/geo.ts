import type { DistanceUnit, SpeedUnit } from "@/types/database";

const EARTH_RADIUS_M = 6371000;
const METERS_PER_MILE = 1609.344;
const KM_TO_MILES = 0.621371;

export function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Haversine formula: returns distance in meters between two WGS84 coordinates.
 */
export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

export interface GpsSample {
  latitude: number;
  longitude: number;
  accuracyM: number;
  speedMs: number | null;
  timestamp: number;
}

/**
 * Filters GPS noise:
 * 1. Rejects points with accuracy worse than threshold (default 45m for high, 80m for balanced).
 * 2. Rejects unrealistic speed jumps (> 100 km/h for an e-scooter).
 * 3. Ignores tiny stationary drift (< 2.5m) when accuracy is mediocre.
 */
export function evaluateGpsSample(
  next: GpsSample,
  prev: GpsSample | null,
  maxAccuracyM = 45
): { accepted: boolean; deltaMeters: number; speedKmh: number } {
  if (next.accuracyM > maxAccuracyM) {
    return { accepted: false, deltaMeters: 0, speedKmh: 0 };
  }

  if (!prev) {
    const deviceSpeedKmh =
      next.speedMs !== null && next.speedMs >= 0 ? next.speedMs * 3.6 : 0;
    return {
      accepted: true,
      deltaMeters: 0,
      speedKmh: deviceSpeedKmh <= 100 ? deviceSpeedKmh : 0,
    };
  }

  // Reject stale / out-of-order cached fixes delivered when waking from lock screen
  if (next.timestamp <= prev.timestamp) {
    return { accepted: false, deltaMeters: 0, speedKmh: 0 };
  }

  const dtSeconds = Math.max((next.timestamp - prev.timestamp) / 1000, 0.5);
  const distM = haversineDistanceMeters(
    prev.latitude,
    prev.longitude,
    next.latitude,
    next.longitude
  );

  const impliedSpeedKmh = (distM / dtSeconds) * 3.6;

  // Reject GPS teleportation spikes
  if (impliedSpeedKmh > 100) {
    return { accepted: false, deltaMeters: 0, speedKmh: 0 };
  }

  // Ignore micro-jitter when stationary
  const minMovementM = Math.max(2.5, Math.min(next.accuracyM * 0.25, 6));
  if (distM < minMovementM) {
    const deviceSpeedKmh =
      next.speedMs !== null && next.speedMs >= 0 ? next.speedMs * 3.6 : 0;
    return {
      accepted: false,
      deltaMeters: 0,
      speedKmh: deviceSpeedKmh < 2 ? 0 : Math.min(deviceSpeedKmh, 100),
    };
  }

  const speedKmh =
    next.speedMs !== null && next.speedMs >= 0
      ? Math.min(next.speedMs * 3.6, 100)
      : impliedSpeedKmh;

  return { accepted: true, deltaMeters: distM, speedKmh };
}

export function calculateAverageSpeedKmh(
  distanceMeters: number,
  durationSeconds: number
): number {
  if (durationSeconds <= 0 || distanceMeters <= 0) return 0;
  return (distanceMeters / 1000) / (durationSeconds / 3600);
}

/**
 * Computes wall-clock active duration in whole seconds, keeping timing accurate
 * even when timers pause during screen lock or background suspension.
 */
export function computeElapsedActiveSeconds(
  accumulatedMs: number,
  segmentStartedAtMs: number | null,
  isActive: boolean,
  nowMs = Date.now()
): number {
  const segmentMs =
    isActive && segmentStartedAtMs !== null
      ? Math.max(0, nowMs - segmentStartedAtMs)
      : 0;
  return Math.max(0, Math.floor((Math.max(0, accumulatedMs) + segmentMs) / 1000));
}

export function formatDistance(
  meters: number,
  unit: DistanceUnit = "km"
): { value: string; unitLabel: string } {
  if (unit === "miles") {
    const miles = meters / METERS_PER_MILE;
    return { value: miles.toFixed(2), unitLabel: "MI" };
  }
  const km = meters / 1000;
  return { value: km.toFixed(2), unitLabel: "KM" };
}

export function formatSpeed(
  kmh: number,
  unit: SpeedUnit = "kmh"
): { value: string; unitLabel: string } {
  if (unit === "mph") {
    const mph = kmh * KM_TO_MILES;
    return { value: mph.toFixed(1), unitLabel: "MPH" };
  }
  return { value: kmh.toFixed(1), unitLabel: "KM/H" };
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(
      2,
      "0"
    )}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatEtaTime(remainingSeconds: number): string {
  const eta = new Date(Date.now() + Math.max(0, remainingSeconds) * 1000);
  return eta.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export interface RouteProjection {
  distanceToRouteM: number;
  remainingMeters: number;
  segmentIndex: number;
  snappedLat: number;
  snappedLon: number;
}

/**
 * Initial compass bearing in degrees [0, 360) from coordinate 1 to coordinate 2.
 */
export function bearingDegrees(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const phi1 = toRadians(lat1);
  const phi2 = toRadians(lat2);
  const dLambda = toRadians(lon2 - lon1);
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/**
 * Smallest signed angular delta [-180, 180] from angle A to angle B.
 */
export function shortestAngleDelta(fromDeg: number, toDeg: number): number {
  return ((((toDeg - fromDeg) % 360) + 540) % 360) - 180;
}

/**
 * Projects a WGS84 point onto the nearest segment of a [lat, lon] polyline,
 * returning exact perpendicular off-route distance, remaining distance along
 * the polyline from the snapped point, and the snapped coordinates.
 */
export function projectPointOntoRoute(
  lat: number,
  lon: number,
  routeCoords: [number, number][]
): RouteProjection | null {
  if (routeCoords.length === 0) return null;
  if (routeCoords.length === 1) {
    const [rLat, rLon] = routeCoords[0];
    return {
      distanceToRouteM: haversineDistanceMeters(lat, lon, rLat, rLon),
      remainingMeters: 0,
      segmentIndex: 0,
      snappedLat: rLat,
      snappedLon: rLon,
    };
  }

  const scale = Math.max(0.01, Math.cos(toRadians(lat)));
  let nearestOffset = Infinity;
  let bestRemaining = 0;
  let bestSegmentIndex = 0;
  let bestSnappedLat = routeCoords[0][0];
  let bestSnappedLon = routeCoords[0][1];
  let tailMeters = 0;

  for (let i = routeCoords.length - 2; i >= 0; i--) {
    const [aLat, aLon] = routeCoords[i];
    const [bLat, bLon] = routeCoords[i + 1];
    const dx = (bLon - aLon) * scale;
    const dy = bLat - aLat;
    const lenSq = dx * dx + dy * dy;
    const t =
      lenSq === 0
        ? 0
        : Math.max(
            0,
            Math.min(1, ((lon - aLon) * scale * dx + (lat - aLat) * dy) / lenSq)
          );
    const projLat = aLat + t * (bLat - aLat);
    const projLon = aLon + t * (bLon - aLon);
    const offset = haversineDistanceMeters(lat, lon, projLat, projLon);

    if (offset < nearestOffset) {
      nearestOffset = offset;
      bestSegmentIndex = i;
      bestSnappedLat = projLat;
      bestSnappedLon = projLon;
      bestRemaining =
        offset + haversineDistanceMeters(projLat, projLon, bLat, bLon) + tailMeters;
    }
    tailMeters += haversineDistanceMeters(aLat, aLon, bLat, bLon);
  }

  return {
    distanceToRouteM: nearestOffset,
    remainingMeters: bestRemaining,
    segmentIndex: bestSegmentIndex,
    snappedLat: bestSnappedLat,
    snappedLon: bestSnappedLon,
  };
}

/**
 * Exact minimum distance in meters from a point to any segment of a [lat, lon] route polyline.
 */
export function distanceToRouteMeters(
  lat: number,
  lon: number,
  routeCoords: [number, number][]
): number {
  const projection = projectPointOntoRoute(lat, lon, routeCoords);
  return projection ? projection.distanceToRouteM : Infinity;
}
