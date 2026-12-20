import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type { TrackedPoint } from "@/hooks/useGpsTracker";
import type { Trip } from "@/types/database";

const PREFIX = "skuterran_pending_trip_";
export interface PendingTrip { trip: Trip; points: TrackedPoint[] }

export function queueCompletedTrip(entry: PendingTrip) {
  localStorage.setItem(PREFIX + entry.trip.id, JSON.stringify(entry));
}

export async function uploadCompletedTrip(entry: PendingTrip): Promise<boolean> {
  if (!isSupabaseConfigured() || !navigator.onLine) return false;
  try {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    // Never upload another account's local route into the current account.
    if (!user || user.id !== entry.trip.user_id) return false;
    const { error } = await supabase.from("trips").upsert(entry.trip, { onConflict: "id" });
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
    localStorage.removeItem(PREFIX + entry.trip.id);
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
