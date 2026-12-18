import type { NominatimPlace, OSRMRoute, RouteStep } from "@/types/database";
import { haversineDistanceMeters } from "@/lib/geo";

export const MAP_TILE_URL =
  process.env.NEXT_PUBLIC_MAP_TILE_URL ||
  "https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png";

export const MAP_TILE_ATTRIBUTION =
  process.env.NEXT_PUBLIC_MAP_TILE_ATTRIBUTION ||
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, Tiles style by <a href="https://www.hotosm.org/" target="_blank">Humanitarian OpenStreetMap Team</a>';

export const IS_STANDARD_OSM_TILES = MAP_TILE_URL.includes("openstreetmap.");

const NOMINATIM_BASE = (
  process.env.NEXT_PUBLIC_NOMINATIM_URL || "https://nominatim.openstreetmap.org"
).replace(/\/+$/, "");

const OSRM_BASE = (
  process.env.NEXT_PUBLIC_OSRM_URL || "https://router.project-osrm.org"
).replace(/\/+$/, "");

export async function searchDestination(
  query: string,
  signal?: AbortSignal,
  near?: { lat: number; lon: number } | null
): Promise<NominatimPlace[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  let url = `${NOMINATIM_BASE}/search?format=json&q=${encodeURIComponent(
    trimmed
  )}&limit=${near ? 10 : 6}&addressdetails=1`;

  if (near) {
    const delta = 0.35; // ~38 km bias around user's current position
    const left = (near.lon - delta).toFixed(5);
    const top = (near.lat + delta).toFixed(5);
    const right = (near.lon + delta).toFixed(5);
    const bottom = (near.lat - delta).toFixed(5);
    url += `&viewbox=${left},${top},${right},${bottom}`;
  }

  const res = await fetch(url, {
    signal,
    headers: {
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    throw new Error(`Geocoding error (${res.status})`);
  }

  const results = (await res.json()) as NominatimPlace[];
  if (!near || results.length <= 1) {
    return results.slice(0, 6);
  }

  return results
    .sort((a, b) => {
      const da = haversineDistanceMeters(
        near.lat,
        near.lon,
        parseFloat(a.lat),
        parseFloat(a.lon)
      );
      const db = haversineDistanceMeters(
        near.lat,
        near.lon,
        parseFloat(b.lat),
        parseFloat(b.lon)
      );
      return da - db;
    })
    .slice(0, 6);
}

interface OSRMApiResponse {
  code: string;
  routes?: Array<{
    distance: number;
    duration: number;
    geometry: {
      coordinates: [number, number][]; // [lon, lat]
    };
    legs?: Array<{
      steps?: Array<{
        distance: number;
        duration: number;
        name: string;
        maneuver?: {
          type?: string;
          modifier?: string;
        };
      }>;
    }>;
  }>;
}

function formatManeuver(type?: string, modifier?: string, name?: string): string {
  const road = name ? ` ke ${name}` : "";
  if (type === "depart") return `Mulai perjalanan${road}`;
  if (type === "arrive") return "Tiba di tujuan";
  if (type === "turn" || type === "end of road" || type === "fork") {
    if (modifier?.includes("left")) return `Belok kiri${road}`;
    if (modifier?.includes("right")) return `Belok kanan${road}`;
    if (modifier === "uturn") return `Putar balik${road}`;
  }
  if (type === "roundabout") return `Masuk bundaran${road}`;
  return name ? `Lurus mengikuti ${name}` : "Lanjutkan perjalanan";
}

export async function fetchRoute(
  startLat: number,
  startLon: number,
  endLat: number,
  endLon: number,
  signal?: AbortSignal
): Promise<OSRMRoute> {
  const url = `${OSRM_BASE}/route/v1/driving/${startLon},${startLat};${endLon},${endLat}?overview=full&geometries=geojson&steps=true`;

  const res = await fetch(url, {
    signal,
    headers: { Accept: "application/json" },
  });

  if (!res.ok) {
    throw new Error(`Routing error (${res.status})`);
  }

  const data = (await res.json()) as OSRMApiResponse;
  if (data.code !== "Ok" || !data.routes || data.routes.length === 0) {
    throw new Error("Rute tidak ditemukan untuk tujuan ini.");
  }

  const route = data.routes[0];
  // Convert GeoJSON [lon, lat] -> Leaflet [lat, lon]
  const coordinates: [number, number][] = route.geometry.coordinates.map(
    ([lon, lat]) => [lat, lon]
  );

  const steps: RouteStep[] = (route.legs?.[0]?.steps || []).map((s) => ({
    instruction: formatManeuver(s.maneuver?.type, s.maneuver?.modifier, s.name),
    distance_m: s.distance,
    duration_s: s.duration,
    name: s.name || "",
  }));

  return {
    coordinates,
    distanceMeters: route.distance,
    durationSeconds: route.duration,
    steps,
  };
}
