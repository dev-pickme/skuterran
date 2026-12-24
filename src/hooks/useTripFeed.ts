"use client";

import { useEffect, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { cacheTrips, mergeLocalTrips, readCachedTrips, TRIPS_CHANGED_EVENT, TRIP_SYNCED_EVENT, type TripListEntry } from "@/lib/trip-outbox";
import type { Trip } from "@/types/database";

let nextChannelId = 0;

/** The same account-scoped, offline-aware feed powers Today and Activity. */
export function useTripFeed(isEn: boolean) {
  const [trips, setTrips] = useState<TripListEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  useEffect(() => {
    let disposed = false, owner = "local", generation = 0, fetching = false;
    const supabase = isSupabaseConfigured() ? createClient() : null;
    let channel: RealtimeChannel | null = null;
    let subscribedUserId: string | null = null;
    const updateLocal = () => {
      if (!disposed) setTrips(supabase && owner === "local" ? [] : mergeLocalTrips(owner, readCachedTrips(owner), navigator.onLine));
    };
    const refresh = async () => {
      updateLocal();
      if (!supabase || !navigator.onLine || owner === "local" || fetching) return;
      fetching = true;
      const request = generation, userId = owner;
      try {
        const { data, error } = await supabase.from("trips").select("*")
          .eq("user_id", userId).order("start_time", { ascending: false }).limit(200)
          .abortSignal(AbortSignal.timeout(12000));
        if (disposed || request !== generation) return;
        if (error) {
          setFetchError(isEn ? "Could not refresh trips. Saved trips are still available." : "Belum bisa memperbarui perjalanan. Data tersimpan tetap tersedia.");
        } else {
          cacheTrips(userId, (data ?? []) as Trip[]);
          setFetchError(null);
          updateLocal();
        }
      } catch {
        if (!disposed && request === generation) setFetchError(isEn ? "Offline — showing saved trips." : "Offline — menampilkan perjalanan tersimpan.");
      } finally { fetching = false; if (!disposed && request !== generation) void refresh(); }
    };
    const subscribeOwner = (userId?: string) => {
      if (disposed) return;
      const nextUserId = userId ?? null;
      if (subscribedUserId === nextUserId) return;
      if (channel && supabase) void supabase.removeChannel(channel);
      channel = null;
      subscribedUserId = nextUserId;
      if (!supabase || !nextUserId) return;
      channel = supabase
        .channel(`trip-feed-${nextUserId}-${++nextChannelId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "trips",
            filter: `user_id=eq.${nextUserId}`,
          },
          () => {
            void refresh();
          }
        )
        .subscribe();
    };
    const setOwner = (userId?: string) => {
      if (disposed) return;
      const nextOwner = userId ?? "local";
      if (owner !== nextOwner) generation++;
      owner = nextOwner;
      subscribeOwner(userId);
      if (!disposed) {
        setFetchError(null);
        updateLocal();
        setLoading(false);
        void refresh();
      }
    };
    if (supabase) {
      void supabase.auth.getSession().then(({ data }) => setOwner(data.session?.user.id)).catch(() => setOwner());
    } else setOwner();
    const subscription = supabase?.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => setOwner(session?.user.id), 0);
    }).data.subscription;
    const reload = () => { void refresh(); };
    window.addEventListener(TRIPS_CHANGED_EVENT, updateLocal);
    window.addEventListener(TRIP_SYNCED_EVENT, reload);
    window.addEventListener("storage", updateLocal);
    window.addEventListener("online", reload);
    window.addEventListener("offline", updateLocal);
    window.addEventListener("focus", reload);
    return () => {
      disposed = true;
      subscription?.unsubscribe();
      if (channel && supabase) void supabase.removeChannel(channel);
      window.removeEventListener(TRIPS_CHANGED_EVENT, updateLocal);
      window.removeEventListener(TRIP_SYNCED_EVENT, reload);
      window.removeEventListener("storage", updateLocal);
      window.removeEventListener("online", reload);
      window.removeEventListener("offline", updateLocal);
      window.removeEventListener("focus", reload);
    };
  }, [isEn]);
  return { trips, loading, fetchError };
}
