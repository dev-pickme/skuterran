import { haversineDistanceMeters } from "@/lib/geo";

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
  if (coords.length < 2) return 0;
  const scale = Math.cos(position.lat * Math.PI / 180);
  let nearest = Infinity;
  let remaining = 0;
  let tail = 0;
  for (let i = coords.length - 2; i >= 0; i--) {
    const [aLat, aLon] = coords[i];
    const [bLat, bLon] = coords[i + 1];
    const dx = (bLon - aLon) * scale, dy = bLat - aLat;
    const lengthSq = dx * dx + dy * dy;
    const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1,
      ((position.lon - aLon) * scale * dx + (position.lat - aLat) * dy) / lengthSq));
    const lat = aLat + t * (bLat - aLat), lon = aLon + t * (bLon - aLon);
    const offset = haversineDistanceMeters(position.lat, position.lon, lat, lon);
    if (offset < nearest) {
      nearest = offset;
      remaining = offset + haversineDistanceMeters(lat, lon, bLat, bLon) + tail;
    }
    tail += haversineDistanceMeters(aLat, aLon, bLat, bLon);
  }
  return remaining;
}
