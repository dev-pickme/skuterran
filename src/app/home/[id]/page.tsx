"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { ShareRouteModal } from "@/components/trips/ShareRouteModal";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { readLocalTrip, readCachedTrips, TRIP_SYNCED_EVENT } from "@/lib/trip-outbox";
import { useUserSettings } from "@/hooks/useUserSettings";
import { formatDistance, formatDuration, formatSpeed } from "@/lib/geo";
import type { Trip, TripLocation } from "@/types/database";

const TripRouteMap = dynamic(
  () => import("@/components/map/TripRouteMap"),
  {
    ssr: false,
    loading: () => (
      <div className="h-[200px] w-full animate-pulse rounded-2xl border border-[#282E38] bg-[#15191F]" />
    ),
  }
);

export default function TripDetailPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const backHref = searchParams.get("from") === "activity" ? "/history" : "/home";
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";
  const [trip, setTrip] = useState<Trip | null>(null);
  const [locations, setLocations] = useState<TripLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDraft, setIsDraft] = useState(false);
  const [showShare, setShowShare] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const loadDetail = async () => {
      if (!params?.id) return;
      try {
        const supabase = isSupabaseConfigured() ? createClient() : null;
        const session = supabase ? (await supabase.auth.getSession()).data.session : null;
        const owner = session?.user.id ?? "local";
        const local = readLocalTrip(owner, params.id);
        if (cancelled) return;
        setIsDraft(Boolean(local && (local.trip.status === "completed" || !navigator.onLine)));
        if (local) {
          setTrip(local.trip);
          setLocations(local.points.map(point => ({ trip_id: local.trip.id, latitude: point.latitude, longitude: point.longitude, speed_kmh: point.speedKmh, accuracy_m: point.accuracyM, recorded_at: point.recordedAt })));
          return;
        }
        const cached = readCachedTrips(owner).find(item => item.id === params.id);
        if (cached) setTrip(cached);
        if (!supabase || !navigator.onLine) return;
        const [{ data: tripData }, { data: locData }] = await Promise.all([
          supabase.from("trips").select("*").eq("id", params.id).eq("user_id", owner).single(),
          supabase.from("trip_locations").select("*").eq("trip_id", params.id).order("recorded_at", { ascending: true }),
        ]);
        if (cancelled) return;
        if (tripData) setTrip(tripData as Trip);
        if (locData) setLocations(locData as TripLocation[]);
      } catch {
        // Keep a locally available summary visible when the network is unavailable.
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void loadDetail();
    const refresh = () => { void loadDetail(); };
    window.addEventListener(TRIP_SYNCED_EVENT, refresh);
    return () => { cancelled = true; window.removeEventListener(TRIP_SYNCED_EVENT, refresh); };
  }, [params?.id]);

  if (loading) {
    return (
      <AppShell hideMobileNav>
        <div className="space-y-4">
          <div className="h-8 w-40 animate-pulse rounded-xl bg-[#15191F]" />
          <div className="h-80 animate-pulse rounded-2xl bg-[#15191F]" />
        </div>
      </AppShell>
    );
  }

  if (!trip) {
    return (
      <AppShell hideMobileNav>
        <div className="space-y-4">
          <PageHeader
            backHref={backHref}
            backLabel={isEn ? "Back" : "Kembali"}
            title="Trip Summary"
          />
          <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-8 text-center text-sm text-[#929AA5]">
            {isEn ? "Trip data not found." : "Data perjalanan tidak ditemukan."}
          </div>
        </div>
      </AppShell>
    );
  }

  const d = formatDistance(trip.total_distance_m, settings.distance_unit);
  const avg = formatSpeed(trip.average_speed_kmh, settings.speed_unit);
  const max = formatSpeed(trip.max_speed_kmh, settings.speed_unit);
  return (
    <AppShell fullBleed hideMobileNav>
      <main className="mx-auto w-full max-w-[402px] px-6 pb-12 pt-[calc(env(safe-area-inset-top)+44px)]">
        <header className="flex h-[50px] items-center gap-[10px]">
          <Link href={backHref} aria-label={isEn ? "Back" : "Kembali"} className="flex h-11 w-11 shrink-0 items-center justify-center"><img src="/figma/latest/00d0d0ec710ad4fb.svg" alt="" width="44" height="44" /></Link>
          <h1 className="min-w-0 flex-1 truncate text-[19px] font-bold text-[#FEFFFF]">Trip Summary</h1>
          <button type="button" onClick={() => setShowShare(true)} className="flex h-10 w-10 shrink-0 items-center justify-center text-[#B6FF29]" aria-label={isEn ? "Share route PNG" : "Bagikan rute PNG"} title={isEn ? "Share route PNG" : "Bagikan rute PNG"}>
            <img src="/figma/latest/191666e0d365b199.svg" alt="" width="20" height="20" />
          </button>
        </header>

        <section className="mt-8 space-y-6">
          <div className="space-y-2">
            <h2 className="text-base font-bold text-[#FEFFFF]">{trip.trip_type === "route" ? (trip.destination_name || "Route") : "Free Drive"}</h2>
            <p className="text-xs text-[#FEFFFF]/70">{isDraft ? (isEn ? "Draft · waiting to sync · " : "Draft · menunggu sinkronisasi · ") : trip.status === "completed" ? (isEn ? "Trip completed " : "Perjalanan selesai ") : (isEn ? "Ride in progress " : "Perjalanan berlangsung ")}{new Date(trip.end_time || trip.start_time).toLocaleString(isEn ? "en-US" : "id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
          </div>

          <TripRouteMap points={locations} startLat={trip.start_latitude} startLon={trip.start_longitude} endLat={trip.end_latitude} endLon={trip.end_longitude} heightClass="h-[200px]" />

          <div className="grid grid-cols-2 gap-3">
            {[
              { label: isEn ? "Distance" : "Jarak", value: d.value, unit: d.unitLabel, icon: "ccf366c63c7ee42b" },
              { label: isEn ? "Avg Speed" : "Rata-rata", value: avg.value, unit: avg.unitLabel, icon: "61bc22b254ef40f2" },
              { label: isEn ? "Total Time" : "Total Waktu", value: formatDuration(trip.total_duration_seconds), unit: "", icon: "54ba612519cb0f8a" },
              { label: isEn ? "Max Speed" : "Kecepatan Maks", value: max.value, unit: max.unitLabel, icon: "fc1ab02c5ea45ca0" },
            ].map((stat) => (
              <div key={stat.icon} className="flex min-h-[72px] flex-col gap-[10px] rounded-xl border border-[#282E38] bg-[#14181E] p-3">
                <div className="flex items-center justify-between text-xs text-[#FEFFFF]/70"><span>{stat.label}</span><img src={`/figma/latest/${stat.icon}.svg`} alt="" width="12" height="12" /></div>
                <div className="flex items-center flex-wrap gap-x-1 gap-y-1 leading-none"><span className="text-xl font-bold text-[#FEFFFF]">{stat.value}</span>{stat.unit && <span className="text-xs text-[#B6FF29]/70">{stat.unit}</span>}</div>
              </div>
            ))}
          </div>
        </section>
      </main>

      {showShare && (
        <ShareRouteModal
          trip={trip}
          initialPoints={locations}
          onClose={() => setShowShare(false)}
        />
      )}
    </AppShell>
  );
}
