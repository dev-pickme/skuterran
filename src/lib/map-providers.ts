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

interface OSRMApiRoute {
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
        location?: [number, number]; // [lon, lat]
      };
    }>;
  }>;
}

interface OSRMApiResponse {
  code: string;
  routes?: OSRMApiRoute[];
}

export function formatRouteManeuver(
  type?: string,
  modifier?: string,
  name?: string,
  isEn = true
): string {
  const street = name?.trim() || "";
  if (isEn) {
    const onto = street ? ` onto ${street}` : "";
    if (type === "depart") return street ? `Head out on ${street}` : "Start ride";
    if (type === "arrive") return "Arrive at destination";
    if (type === "roundabout" || type === "rotary") {
      return `Enter roundabout${onto}`;
    }
    if (modifier === "uturn") return `Make a U-turn${onto}`;
    if (type === "turn" || type === "end of road" || type === "fork" || type === "on ramp" || type === "off ramp" || type === "merge") {
      if (modifier === "sharp left") return `Sharp left${onto}`;
      if (modifier === "slight left") return `Keep left${onto}`;
      if (modifier?.includes("left")) return `Turn left${onto}`;
      if (modifier === "sharp right") return `Sharp right${onto}`;
      if (modifier === "slight right") return `Keep right${onto}`;
      if (modifier?.includes("right")) return `Turn right${onto}`;
    }
    return street ? `Continue on ${street}` : "Continue straight";
  }

  const road = street ? ` ke ${street}` : "";
  if (type === "depart") return `Mulai perjalanan${road}`;
  if (type === "arrive") return "Tiba di tujuan";
  if (type === "roundabout" || type === "rotary") return `Masuk bundaran${road}`;
  if (modifier === "uturn") return `Putar balik${road}`;
  if (type === "turn" || type === "end of road" || type === "fork") {
    if (modifier?.includes("left")) return `Belok kiri${road}`;
    if (modifier?.includes("right")) return `Belok kanan${road}`;
  }
  return street ? `Lurus mengikuti ${street}` : "Lanjutkan perjalanan";
}

function mapOsrmRoute(raw: OSRMApiRoute, isEn: boolean): OSRMRoute {
  const coordinates: [number, number][] = raw.geometry.coordinates.map(
    ([lon, lat]) => [lat, lon]
  );

  const steps: RouteStep[] = (raw.legs?.[0]?.steps || []).map((s) => ({
    instruction: formatRouteManeuver(
      s.maneuver?.type,
      s.maneuver?.modifier,
      s.name,
      isEn
    ),
    distance_m: s.distance,
    duration_s: s.duration,
    name: s.name || "",
    type: s.maneuver?.type,
    modifier: s.maneuver?.modifier,
    location:
      Array.isArray(s.maneuver?.location) && s.maneuver.location.length >= 2
        ? [s.maneuver.location[1], s.maneuver.location[0]]
        : undefined,
  }));

  return {
    coordinates,
    distanceMeters: raw.distance,
    durationSeconds: raw.duration,
    steps,
  };
}

export async function fetchRoute(
  startLat: number,
  startLon: number,
  endLat: number,
  endLon: number,
  signal?: AbortSignal,
  options?: { alternatives?: boolean; isEn?: boolean }
): Promise<OSRMRoute> {
  const withAlternatives = options?.alternatives !== false;
  const isEn = options?.isEn ?? true;
  const url = `${OSRM_BASE}/route/v1/driving/${startLon},${startLat};${endLon},${endLat}?overview=full&geometries=geojson&steps=true&alternatives=${
    withAlternatives ? "true" : "false"
  }`;

  const res = await fetch(url, {
    signal,
    headers: { Accept: "application/json" },
  });

  if (!res.ok) {
    throw new Error(`Routing error (${res.status})`);
  }

  const data = (await res.json()) as OSRMApiResponse;
  if (data.code !== "Ok" || !data.routes || data.routes.length === 0) {
    throw new Error(
      isEn ? "No route found for this destination." : "Rute tidak ditemukan untuk tujuan ini."
    );
  }

  const primary = mapOsrmRoute(data.routes[0], isEn);
  const alternatives = data.routes
    .slice(1, 3)
    .map((alt) => mapOsrmRoute(alt, isEn));

  return {
    ...primary,
    alternatives,
  };
}

export async function reverseGeocodeDestination(
  lat: number,
  lon: number,
  signal?: AbortSignal
): Promise<string> {
  const fallback = `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
  try {
    const url = `${NOMINATIM_BASE}/reverse?format=json&lat=${lat}&lon=${lon}&zoom=18`;
    const res = await fetch(url, {
      signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return fallback;
    const data = (await res.json()) as {
      name?: string;
      display_name?: string;
      address?: {
        road?: string;
        pedestrian?: string;
        amenity?: string;
        suburb?: string;
        neighbourhood?: string;
      };
    };
    const shortName =
      data.name?.trim() ||
      data.address?.amenity?.trim() ||
      data.address?.road?.trim() ||
      data.address?.pedestrian?.trim() ||
      data.address?.neighbourhood?.trim() ||
      data.address?.suburb?.trim() ||
      data.display_name?.split(",")[0]?.trim();
    return shortName || fallback;
  } catch {
    return fallback;
  }
}
