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

/**
 * Approximate minimum distance in meters from a point to a polyline of [lat, lon] vertices.
 */
export function distanceToRouteMeters(
  lat: number,
  lon: number,
  routeCoords: [number, number][]
): number {
  if (routeCoords.length === 0) return Infinity;
  let minDist = Infinity;
  // Sample every vertex (or step if very dense) for fast off-route check
  const step = routeCoords.length > 400 ? 3 : 1;
  for (let i = 0; i < routeCoords.length; i += step) {
    const [rLat, rLon] = routeCoords[i];
    const d = haversineDistanceMeters(lat, lon, rLat, rLon);
    if (d < minDist) minDist = d;
  }
  return minDist;
}
