import { projectPointOntoRoute } from "@/lib/geo";

// Estimate with the scooter's specification before departure; use the actual
// ride average once sufficient movement has been recorded.
export function estimateTripSeconds(distanceM: number, scooterSpeedKmh?: number | null,
  averageSpeedKmh = 0, elapsedSeconds = 0): number {
  const limit = scooterSpeedKmh && Number.isFinite(scooterSpeedKmh) && scooterSpeedKmh > 0
    ? scooterSpeedKmh : 15;
  const speed = elapsedSeconds >= 10 && Number.isFinite(averageSpeedKmh) && averageSpeedKmh > 0
    ? Math.min(averageSpeedKmh, limit) : limit;
  return Math.ceil(Math.max(0, Number.isFinite(distanceM) ? distanceM : 0) / (speed / 3.6));
}

// Measure from the nearest route segment, so rerouting does not subtract the
// distance ridden before the new route was calculated.
export function remainingRouteMeters(coords: [number, number][], position: { lat: number; lon: number }): number {
  return projectPointOntoRoute(position.lat, position.lon, coords)?.remainingMeters ?? 0;
}
