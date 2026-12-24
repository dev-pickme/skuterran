import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { computeElapsedActiveSeconds } from "@/lib/geo";
import type { TrackedPoint } from "@/hooks/useGpsTracker";
import type { Trip } from "@/types/database";

const PREFIX = "skuterran_pending_trip_";
export const TRIPS_CHANGED_EVENT = "skuterran:trips-changed";
export const TRIP_SYNCED_EVENT = "skuterran:trip-synced";
export const ACTIVE_TRIP_KEY = "skuterran_active_trip_v1";
const CACHE_PREFIX = "skuterran_trip_cache_";
export interface PendingTrip { trip: Trip; points: TrackedPoint[] }
export type TripListEntry = Trip & { isDraft?: boolean };

export function notifyTripsChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(TRIPS_CHANGED_EVENT));
}

export function readPendingTrips(userId: string): PendingTrip[] {
  const entries: PendingTrip[] = [];
  try {
    for (const key of Object.keys(localStorage).filter(key => key.startsWith(PREFIX))) {
      try {
        const entry = JSON.parse(localStorage.getItem(key) || "null") as PendingTrip | null;
        if (entry?.trip?.user_id === userId && Array.isArray(entry.points)) entries.push(entry);
      } catch { /* A damaged entry must not hide the remaining drafts. */ }
    }
  } catch { /* Storage may be unavailable. */ }
  return entries;
}

export function readCachedTrips(userId: string): Trip[] {
  try {
    const trips = JSON.parse(localStorage.getItem(CACHE_PREFIX + userId) || "[]");
    return Array.isArray(trips) ? trips.filter(trip => trip.user_id === userId) : [];
  } catch { return []; }
}

export function cacheTrips(userId: string, trips: Trip[]) {
  try {
    localStorage.setItem(CACHE_PREFIX + userId, JSON.stringify(trips.filter(trip => trip.user_id === userId).slice(0, 200)));
  } catch { /* Optional history cache must never block the durable outbox. */ }
}

export function readActiveTrip(userId: string): PendingTrip | null {
  try {
    const state = JSON.parse(localStorage.getItem(ACTIVE_TRIP_KEY) || "null");
    if (!state?.tripId || (state.userId ?? "local") !== userId || !["active", "paused"].includes(state.status)) return null;
    const points: TrackedPoint[] = state.points || [];
    const first = points[0], last = points[points.length - 1];
    const accumulatedMs =
      typeof state.accumulatedActiveMs === "number"
        ? state.accumulatedActiveMs
        : (Number(state.activeDurationSeconds) || 0) * 1000;
    const segmentStartedAtMs =
      typeof state.activeSegmentStartedAtMs === "number"
        ? state.activeSegmentStartedAtMs
        : null;
    const elapsedSeconds = computeElapsedActiveSeconds(
      accumulatedMs,
      segmentStartedAtMs,
      state.status === "active"
    );
    return { points, trip: {
      id: state.tripId, user_id: userId, trip_type: state.tripType, status: state.status,
      start_time: state.startTime, end_time: null, created_at: state.startTime,
      destination_name: state.destinationName, total_distance_m: state.totalDistanceM,
      total_duration_seconds: elapsedSeconds, max_speed_kmh: state.maxSpeedKmh,
      average_speed_kmh: elapsedSeconds > 0 ? state.totalDistanceM / elapsedSeconds * 3.6 : 0,
      start_latitude: first?.latitude ?? null, start_longitude: first?.longitude ?? null,
      end_latitude: last?.latitude ?? null, end_longitude: last?.longitude ?? null,
    } };
  } catch { return null; }
}

export function mergeLocalTrips(userId: string, remote: Trip[], online: boolean): TripListEntry[] {
  const merged = new Map<string, TripListEntry>(remote.filter(trip => trip.user_id === userId).map(trip => [trip.id, trip]));
  const active = readActiveTrip(userId);
  if (active) merged.set(active.trip.id, { ...active.trip, isDraft: !online });
  for (const entry of readPendingTrips(userId)) {
    merged.set(entry.trip.id, { ...entry.trip, isDraft: true });
  }
  return [...merged.values()].sort((a, b) => Date.parse(b.start_time) - Date.parse(a.start_time));
}

export function queueCompletedTrip(entry: PendingTrip) {
  localStorage.setItem(PREFIX + entry.trip.id, JSON.stringify(entry));
  notifyTripsChanged();
}

export function readLocalTrip(userId: string, tripId: string): PendingTrip | null {
  const pending = readPendingTrips(userId).find(entry => entry.trip.id === tripId);
  if (pending) return pending;
  const active = readActiveTrip(userId);
  return active?.trip.id === tripId ? active : null;
}

const uploads = new Map<string, Promise<boolean>>();
export function uploadCompletedTrip(entry: PendingTrip): Promise<boolean> {
  const existing = uploads.get(entry.trip.id);
  if (existing) return existing;
  const pending = uploadEntry(entry).finally(() => uploads.delete(entry.trip.id));
  uploads.set(entry.trip.id, pending);
  return pending;
}

async function uploadEntry(entry: PendingTrip): Promise<boolean> {
  if (!isSupabaseConfigured() || !navigator.onLine) return false;
  try {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    // Never upload another account's local route into the current account.
    if (!user || user.id !== entry.trip.user_id) return false;
    // Keep an unfinished cloud row until every route point has been acknowledged.
    const { error } = await supabase.from("trips").upsert({ ...entry.trip, status: "interrupted" }, { onConflict: "id" });
    if (error) return false;
    for (let offset = 0; offset < entry.points.length; offset += 250) {
      const batch = entry.points.slice(offset, offset + 250).map((point) => ({
        trip_id: entry.trip.id,
        client_point_id: point.clientPointId,
        latitude: point.latitude,
        longitude: point.longitude,
        speed_kmh: point.speedKmh,
        accuracy_m: point.accuracyM,
        recorded_at: point.recordedAt,
      }));
      const { error: pointError } = await supabase.from("trip_locations")
        .upsert(batch, { onConflict: "client_point_id", ignoreDuplicates: true });
      if (pointError) return false;
    }
    const completed = { ...entry.trip, status: "completed" as const };
    const { error: completionError } = await supabase.from("trips").upsert(completed, { onConflict: "id" });
    if (completionError) return false;
    cacheTrips(completed.user_id, [completed, ...readCachedTrips(completed.user_id).filter(trip => trip.id !== completed.id)]);
    localStorage.removeItem(PREFIX + entry.trip.id);
    notifyTripsChanged();
    if (typeof window !== "undefined") window.dispatchEvent(new Event(TRIP_SYNCED_EVENT));
    return true;
  } catch {
    return false;
  }
}

let flushing = false;
export async function flushTripOutbox() {
  if (flushing || !navigator.onLine) return;
  flushing = true;
  try {
    const keys = Object.keys(localStorage).filter((key) => key.startsWith(PREFIX));
    for (const key of keys) {
      try {
        const raw = localStorage.getItem(key);
        if (raw) await uploadCompletedTrip(JSON.parse(raw) as PendingTrip);
      } catch { /* Leave unreadable entries available for recovery. */ }
    }
  } finally {
    flushing = false;
  }
}
