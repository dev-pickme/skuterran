"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { MapPin, Clock, Gauge, Zap, Route, Share2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { ShareRouteModal } from "@/components/trips/ShareRouteModal";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useUserSettings } from "@/hooks/useUserSettings";
import { formatDistance, formatDuration, formatSpeed } from "@/lib/geo";
import type { Trip, TripLocation } from "@/types/database";

const TripRouteMap = dynamic(
  () => import("@/components/map/TripRouteMap"),
  {
    ssr: false,
    loading: () => (
      <div className="h-72 sm:h-96 w-full animate-pulse rounded-2xl border border-[#282E38] bg-[#15191F]" />
    ),
  }
);

export default function TripDetailPage() {
  const params = useParams<{ id: string }>();
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";
  const [trip, setTrip] = useState<Trip | null>(null);
  const [locations, setLocations] = useState<TripLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [showShare, setShowShare] = useState(false);

  useEffect(() => {
    const loadDetail = async () => {
      if (!isSupabaseConfigured() || !params?.id) {
        setLoading(false);
        return;
      }
      try {
        const supabase = createClient();
        const [{ data: tripData }, { data: locData }] = await Promise.all([
          supabase.from("trips").select("*").eq("id", params.id).single(),
          supabase
            .from("trip_locations")
            .select("*")
            .eq("trip_id", params.id)
            .order("recorded_at", { ascending: true }),
        ]);
        if (tripData) setTrip(tripData as Trip);
        if (locData) setLocations(locData as TripLocation[]);
      } finally {
        setLoading(false);
      }
    };
    void loadDetail();
  }, [params?.id]);

  if (loading) {
    return (
      <AppShell>
        <div className="space-y-4">
          <div className="h-8 w-40 animate-pulse rounded-xl bg-[#15191F]" />
          <div className="h-80 animate-pulse rounded-2xl bg-[#15191F]" />
        </div>
      </AppShell>
    );
  }

  if (!trip) {
    return (
      <AppShell>
        <div className="space-y-4">
          <PageHeader
            backHref="/home"
            backLabel={isEn ? "Back" : "Kembali"}
            title={isEn ? "Trip Details" : "Detail Perjalanan"}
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
  const tripTitle =
    trip.trip_type === "route" && trip.destination_name
      ? trip.destination_name
      : "Free Drive";

  return (
    <AppShell>
      <div className="space-y-5">
        <PageHeader
          backHref="/home"
          backLabel={isEn ? "Back" : "Kembali"}
          title={tripTitle}
          subtitle={isEn ? "Trip Details" : "Detail Perjalanan"}
          right={
            <div className="flex items-center gap-2 shrink-0">
              <span className="rounded-full border border-[#282E38] bg-[#15191F] px-3 py-1 text-xs font-medium text-[#B8F36B]">
                {trip.trip_type === "route" ? "Route" : "Free Drive"}
              </span>
              <button
                type="button"
                onClick={() => setShowShare(true)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#282E38] bg-[#15191F] text-[#B8F36B] transition-colors hover:border-[#B8F36B]"
                aria-label={isEn ? "Share route PNG" : "Bagikan rute PNG"}
                title={isEn ? "Share route PNG" : "Bagikan rute PNG"}
              >
                <Share2 className="h-4 w-4" />
              </button>
            </div>
          }
        />

        <p className="text-xs text-[#929AA5]">
          {new Date(trip.start_time).toLocaleString(isEn ? "en-US" : "id-ID")}
          {trip.end_time
            ? ` — ${new Date(trip.end_time).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}`
            : ""}
        </p>

        <TripRouteMap
          points={locations}
          startLat={trip.start_latitude}
          startLon={trip.start_longitude}
          endLat={trip.end_latitude}
          endLon={trip.end_longitude}
        />

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-4">
            <div className="flex items-center gap-2 text-xs text-[#929AA5]">
              <Route className="h-4 w-4 text-[#B8F36B]" />
              <span>{isEn ? "Distance" : "Total Jarak"}</span>
            </div>
            <p className="mt-2 text-xl font-bold tabular-nums text-[#F5F7FA]">
              {d.value} <span className="text-xs text-[#B8F36B]">{d.unitLabel}</span>
            </p>
          </div>

          <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-4">
            <div className="flex items-center gap-2 text-xs text-[#929AA5]">
              <Clock className="h-4 w-4 text-[#929AA5]" />
              <span>{isEn ? "Time" : "Waktu Tempuh"}</span>
            </div>
            <p className="mt-2 text-xl font-bold tabular-nums text-[#F5F7FA]">
              {formatDuration(trip.total_duration_seconds)}
            </p>
          </div>

          <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-4">
            <div className="flex items-center gap-2 text-xs text-[#929AA5]">
              <Gauge className="h-4 w-4 text-[#929AA5]" />
              <span>{isEn ? "Avg Speed" : "Kecepatan Rata-rata"}</span>
            </div>
            <p className="mt-2 text-xl font-bold tabular-nums text-[#F5F7FA]">
              {avg.value}{" "}
              <span className="text-xs text-[#929AA5]">{avg.unitLabel}</span>
            </p>
          </div>

          <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-4">
            <div className="flex items-center gap-2 text-xs text-[#929AA5]">
              <Zap className="h-4 w-4 text-[#B8F36B]" />
              <span>{isEn ? "Max Speed" : "Kecepatan Maks"}</span>
            </div>
            <p className="mt-2 text-xl font-bold tabular-nums text-[#F5F7FA]">
              {max.value}{" "}
              <span className="text-xs text-[#929AA5]">{max.unitLabel}</span>
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 rounded-2xl border border-[#282E38] bg-[#15191F] p-4 text-xs">
          <div className="flex items-start gap-2.5">
            <MapPin className="h-4 w-4 shrink-0 text-[#B8F36B] mt-0.5" />
            <div>
              <p className="font-medium text-[#929AA5]">
                {isEn ? "Start Location" : "Lokasi Awal"}
              </p>
              <p className="mt-0.5 text-[#F5F7FA] tabular-nums">
                {trip.start_latitude != null && trip.start_longitude != null
                  ? `${trip.start_latitude.toFixed(5)}, ${trip.start_longitude.toFixed(5)}`
                  : isEn
                    ? "Not recorded"
                    : "Tidak tercatat"}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <MapPin className="h-4 w-4 shrink-0 text-[#F06464] mt-0.5" />
            <div>
              <p className="font-medium text-[#929AA5]">
                {isEn ? "End Location / Destination" : "Lokasi Akhir / Tujuan"}
              </p>
              <p className="mt-0.5 text-[#F5F7FA] tabular-nums">
                {trip.destination_name ? `${trip.destination_name} ` : ""}
                {trip.end_latitude != null && trip.end_longitude != null
                  ? `(${trip.end_latitude.toFixed(5)}, ${trip.end_longitude.toFixed(5)})`
                  : trip.destination_name
                    ? ""
                    : isEn
                      ? "Not recorded"
                      : "Tidak tercatat"}
              </p>
            </div>
          </div>
        </div>
      </div>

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
