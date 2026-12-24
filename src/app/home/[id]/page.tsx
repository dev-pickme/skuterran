"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useParams, useSearchParams } from "next/navigation";
import { Share2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/trips/StatusBadge";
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
      <div className="h-[220px] w-full animate-pulse rounded-2xl border border-[#E6EAEF] bg-white" />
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
          setLocations(
            local.points.map((point) => ({
              trip_id: local.trip.id,
              latitude: point.latitude,
              longitude: point.longitude,
              speed_kmh: point.speedKmh,
              accuracy_m: point.accuracyM,
              recorded_at: point.recordedAt,
            }))
          );
          return;
        }
        const cached = readCachedTrips(owner).find((item) => item.id === params.id);
        if (cached) setTrip(cached);
        if (!supabase || !navigator.onLine) return;
        const [{ data: tripData }, { data: locData }] = await Promise.all([
          supabase.from("trips").select("*").eq("id", params.id).eq("user_id", owner).single(),
          supabase
            .from("trip_locations")
            .select("*")
            .eq("trip_id", params.id)
            .order("recorded_at", { ascending: true }),
        ]);
        if (cancelled) return;
        if (tripData) setTrip(tripData as Trip);
        if (locData) setLocations(locData as TripLocation[]);
      } catch {
        // Keep locally available summary visible when network is unavailable.
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void loadDetail();
    const refresh = () => {
      void loadDetail();
    };
    window.addEventListener(TRIP_SYNCED_EVENT, refresh);
    return () => {
      cancelled = true;
      window.removeEventListener(TRIP_SYNCED_EVENT, refresh);
    };
  }, [params?.id]);

  if (loading) {
    return (
      <AppShell hideMobileNav>
        <div className="space-y-4">
          <div className="h-10 w-44 animate-pulse rounded-xl border border-[#E6EAEF] bg-white" />
          <div className="h-56 animate-pulse rounded-2xl border border-[#E6EAEF] bg-white" />
          <div className="grid grid-cols-2 gap-2.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-[82px] animate-pulse rounded-2xl border border-[#E6EAEF] bg-white"
              />
            ))}
          </div>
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
            title={isEn ? "Trip Detail" : "Detail Perjalanan"}
          />
          <div className="rounded-2xl border border-[#E6EAEF] bg-white p-8 text-center text-sm text-[#768190] shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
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
      <main className="page-container pb-[max(20px,calc(env(safe-area-inset-bottom)+10px))] pt-[calc(env(safe-area-inset-top)+24px)]">
        <PageHeader
          backHref={backHref}
          backLabel={isEn ? "Back" : "Kembali"}
          title={isEn ? "Trip Detail" : "Detail Perjalanan"}
          right={
            <button
              type="button"
              onClick={() => setShowShare(true)}
              aria-label={isEn ? "Share activity image" : "Bagikan gambar aktivitas"}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#37BD6B]/12 px-3 text-xs font-bold text-[#248A4D] transition-colors hover:bg-[#37BD6B]/20"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>{isEn ? "Share" : "Bagikan"}</span>
            </button>
          }
        />

        <section className="mt-5 space-y-4">
          {/* Route Title & Timestamp Summary Card */}
          <div className="rounded-2xl border border-[#E6EAEF] bg-white p-4 shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <h2 className="truncate text-base font-bold text-[#1C1C1E]">
                  {trip.trip_type === "route"
                    ? trip.destination_name || "Route"
                    : "Free Drive"}
                </h2>
                <p className="text-xs text-[#768190]">
                  {new Date(trip.end_time || trip.start_time).toLocaleString(
                    isEn ? "en-US" : "id-ID",
                    {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    }
                  )}
                </p>
              </div>
              {isDraft ? (
                <span className="inline-flex shrink-0 items-center rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                  Draft
                </span>
              ) : (
                <StatusBadge status={trip.status} />
              )}
            </div>
          </div>

          {/* Route Map */}
          <div className="overflow-hidden rounded-2xl border border-[#E6EAEF] bg-white shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
            <TripRouteMap
              points={locations}
              startLat={trip.start_latitude}
              startLon={trip.start_longitude}
              endLat={trip.end_latitude}
              endLon={trip.end_longitude}
              heightClass="h-[220px]"
            />
          </div>

          {/* 2x2 Bento Stat Cards */}
          <div className="grid grid-cols-2 gap-2.5">
            {[
              {
                label: isEn ? "Distance" : "Jarak",
                value: d.value,
                unit: d.unitLabel,
                icon: "ccf366c63c7ee42b",
              },
              {
                label: isEn ? "Avg Speed" : "Rata-rata",
                value: avg.value,
                unit: avg.unitLabel,
                icon: "61bc22b254ef40f2",
              },
              {
                label: isEn ? "Total Time" : "Total Waktu",
                value: formatDuration(trip.total_duration_seconds),
                unit: "",
                icon: "54ba612519cb0f8a",
              },
              {
                label: isEn ? "Max Speed" : "Kecepatan Maks",
                value: max.value,
                unit: max.unitLabel,
                icon: "fc1ab02c5ea45ca0",
              },
            ].map((stat) => (
              <div
                key={stat.icon}
                className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#E6EAEF] bg-white p-3.5 shadow-[0_2px_10px_rgba(28,28,30,0.03)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-[11px] font-semibold text-[#768190]">
                    {stat.label}
                  </span>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#37BD6B]/12">
                    <span
                      aria-hidden="true"
                      className="h-[13px] w-[13px] bg-[#37BD6B]"
                      style={{
                        mask: `url('/figma/latest/${stat.icon}.svg') center / contain no-repeat`,
                        WebkitMask: `url('/figma/latest/${stat.icon}.svg') center / contain no-repeat`,
                      }}
                    />
                  </span>
                </div>
                <div className="mt-2.5 flex flex-wrap items-baseline gap-x-1">
                  <span className="text-[19px] font-bold leading-none tabular-nums text-[#1C1C1E]">
                    {stat.value}
                  </span>
                  {stat.unit && (
                    <span className="text-[11px] font-bold text-[#37BD6B]">
                      {stat.unit}
                    </span>
                  )}
                </div>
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
