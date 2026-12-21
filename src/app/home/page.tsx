"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Navigation,
  Clock,
  Gauge,
  Zap,
  ChevronRight,
  Route as RouteIcon,
  Activity,
  Share2,
  CircleParking,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AppLogo } from "@/components/ui/AppLogo";
import { StatCard } from "@/components/ui/StatCard";
import {
  StatusBadge,
  getTodayLocalStr,
  isSameLocalDate,
} from "@/components/trips/StatusBadge";
import { ShareRouteModal } from "@/components/trips/ShareRouteModal";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useUserSettings } from "@/hooks/useUserSettings";
import {
  calculateAverageSpeedKmh,
  formatDistance,
  formatDuration,
  formatSpeed,
} from "@/lib/geo";
import type { Trip } from "@/types/database";

export default function HomePage() {
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [shareTrip, setShareTrip] = useState<Trip | null>(null);
  const inFlightRef = useRef(false);

  const fetchTrips = useCallback(async (silent = false) => {
    if (inFlightRef.current) return;
    if (!isSupabaseConfigured()) {
      setFetchError("Supabase is not configured in environment variables.");
      setLoading(false);
      return;
    }

    inFlightRef.current = true;
    if (!silent) {
      setLoading(true);
      setFetchError(null);
    }

    try {
      const supabase = createClient();
      const {
        data: { session },
        error: authErr,
      } = await supabase.auth.getSession();
      if (authErr || !session?.user) {
        setFetchError(
          authErr?.message || "You are not signed in. Please log in first."
        );
        return;
      }

      const { data, error } = await supabase
        .from("trips")
        .select("*")
        .eq("user_id", session.user.id)
        .order("start_time", { ascending: false })
        .limit(100);

      if (error) {
        setFetchError(`Failed to load trips: ${error.message}`);
      } else if (data) {
        setFetchError(null);
        setTrips(data as Trip[]);
      }
    } catch (error) {
      setFetchError(error instanceof Error ? error.message : "Failed to load trips.");
    } finally {
      inFlightRef.current = false;
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchTrips(false);
    const supabase = isSupabaseConfigured() ? createClient() : null;
    const channel = supabase?.channel("home-trips").on("postgres_changes", { event: "*", schema: "public", table: "trips" }, () => { void fetchTrips(true); }).subscribe();
    const refresh = () => { void fetchTrips(true); };
    window.addEventListener("focus", refresh);
    const interval = setInterval(() => {
      void fetchTrips(true);
    }, 30000);
    return () => { clearInterval(interval); window.removeEventListener("focus", refresh); if (channel && supabase) void supabase.removeChannel(channel); };
  }, [fetchTrips]);

  const todayStr = getTodayLocalStr();

  const todayTrips = useMemo(() => {
    return trips
      .filter((t) => isSameLocalDate(t.start_time, todayStr))
      .sort(
        (a, b) =>
          new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
      );
  }, [trips, todayStr]);

  const dailySummary = useMemo(() => {
    const completedToday = todayTrips.filter((t) => t.status === "completed");
    const totalDistM = completedToday.reduce(
      (acc, t) => acc + (t.total_distance_m || 0),
      0
    );
    const totalDurS = completedToday.reduce(
      (acc, t) => acc + (t.total_duration_seconds || 0),
      0
    );
    const avgKmh = calculateAverageSpeedKmh(totalDistM, totalDurS);
    const maxKmh = completedToday.reduce(
      (max, t) => Math.max(max, t.max_speed_kmh || 0),
      0
    );

    return {
      totalDistM,
      totalDurS,
      tripCount: completedToday.length,
      avgKmh,
      maxKmh,
    };
  }, [todayTrips]);

  const distFormatted = formatDistance(
    dailySummary.totalDistM,
    settings.distance_unit
  );
  const avgFormatted = formatSpeed(dailySummary.avgKmh, settings.speed_unit);
  const maxFormatted = formatSpeed(dailySummary.maxKmh, settings.speed_unit);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="sticky top-[calc(env(safe-area-inset-top)+0.25rem)] z-30 -mx-3.5 px-3.5 sm:-mx-6 sm:px-6 py-2 bg-[#0B0D10]/90 backdrop-blur-md flex items-center justify-between gap-3 md:hidden">
          <div className="flex items-center gap-2.5">
            <AppLogo className="h-8 w-8 sm:h-9 sm:w-9 object-contain shrink-0" />
            <h1 className="text-xl font-bold tracking-tight text-[#F5F7FA] sm:text-2xl">
              Skuterran
            </h1>
          </div>
        </div>

        {fetchError && (
          <div className="rounded-2xl border border-[#F06464]/40 bg-[#F06464]/10 p-3.5 text-xs text-[#F06464]">
            {fetchError}
          </div>
        )}

        {/* 1-5: Distance, Time, Total Trips, Avg Speed, Max Speed */}
        <section className="space-y-2.5">
          {loading ? (
            <div className="space-y-2.5">
              <div className="h-24 animate-pulse rounded-2xl border border-[#282E38] bg-[#15191F]" />
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-20 animate-pulse rounded-2xl border border-[#282E38] bg-[#15191F]"
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* 1. Distance */}
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#B8F36B]/30 bg-[#15191F] p-4 sm:p-5">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#929AA5]">
                    <RouteIcon className="h-3.5 w-3.5 text-[#B8F36B]" />
                    <span>{isEn ? "Distance" : "Jarak"}</span>
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-3xl font-bold tabular-nums text-[#F5F7FA]">
                      {distFormatted.value}
                    </span>
                    <span className="text-xs font-semibold text-[#B8F36B]">
                      {distFormatted.unitLabel}
                    </span>
                  </div>
                </div>

                <Link
                  href="/tracking"
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#B8F36B] px-4 py-2 text-xs font-bold text-[#0B0D10] active:bg-[#A6E355] hover:bg-[#A6E355]"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  <span>{isEn ? "Start" : "Mulai"}</span>
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <StatCard
                  label={isEn ? "Time" : "Waktu"}
                  value={formatDuration(dailySummary.totalDurS)}
                  icon={<Clock className="h-3.5 w-3.5" />}
                />
                <StatCard
                  label={isEn ? "Total Trips" : "Total Perjalanan"}
                  value={dailySummary.tripCount}
                  icon={<Activity className="h-3.5 w-3.5" />}
                />
                <StatCard
                  label={isEn ? "Avg Speed" : "Kecepatan Rata-rata"}
                  value={avgFormatted.value}
                  unit={avgFormatted.unitLabel}
                  icon={<Gauge className="h-3.5 w-3.5" />}
                />
                <StatCard
                  label={isEn ? "Max Speed" : "Kecepatan Maks"}
                  value={maxFormatted.value}
                  unit={maxFormatted.unitLabel}
                  icon={<Zap className="h-3.5 w-3.5 text-[#B8F36B]" />}
                />
              </div>
            </div>
          )}
        </section>

        {/* Quick Menu 4x1 */}
        <section className="grid grid-cols-4 gap-2.5">
          <Link
            href="/spark"
            className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#282E38] bg-[#15191F] p-3 text-center transition-colors hover:border-[#B8F36B]/50 active:bg-[#1C222B]"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#B8F36B]/15 text-[#B8F36B]">
              <CircleParking className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#F5F7FA]">Spark</p>
            </div>
          </Link>

          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              aria-hidden="true"
              className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#282E38]/60 bg-[#15191F]/35 p-3 opacity-45"
            >
              <div className="h-10 w-10 rounded-xl bg-[#1C222B]/50" />
              <div className="mt-1.5 h-2.5 w-10 rounded bg-[#1C222B]/60" />
            </div>
          ))}
        </section>

        {/* 6. Drive Today */}
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#929AA5]">
            {isEn ? "Drive Today" : "Perjalanan Hari Ini"} ({todayTrips.length})
          </h2>

          {todayTrips.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#282E38] bg-[#15191F]/60 p-6 text-center">
              <p className="text-sm font-medium text-[#F5F7FA]">
                {isEn ? "No trips today yet" : "Belum ada perjalanan hari ini"}
              </p>
              <p className="mt-1 text-xs text-[#929AA5]">
                {isEn
                  ? "Tap Start to record your first trip."
                  : "Tekan Mulai untuk merekam perjalanan pertama Anda."}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {todayTrips.map((trip) => {
                const d = formatDistance(
                  trip.total_distance_m,
                  settings.distance_unit
                );
                const avg = formatSpeed(
                  trip.average_speed_kmh,
                  settings.speed_unit
                );
                const max = formatSpeed(trip.max_speed_kmh, settings.speed_unit);
                const startTimeStr = new Date(
                  trip.start_time
                ).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                });
                const endTimeStr = trip.end_time
                  ? new Date(trip.end_time).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : "—";

                const tripTitle =
                  trip.trip_type === "route" && trip.destination_name
                    ? trip.destination_name
                    : "Free Drive";

                return (
                  <div
                    key={trip.id}
                    className="flex items-center gap-2 rounded-2xl border border-[#282E38] bg-[#15191F] p-3.5 sm:p-4 transition-colors hover:border-[#B8F36B]/40"
                  >
                    <Link
                      href={`/home/${trip.id}`}
                      className="flex flex-1 min-w-0 flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-[#F5F7FA] max-w-[200px] sm:max-w-xs">
                            {tripTitle}
                          </span>
                          <span className="rounded-md bg-[#1C222B] px-2 py-0.5 text-[10px] font-medium text-[#929AA5]">
                            {trip.trip_type === "route" ? "Route" : "Free Drive"}
                          </span>
                          <StatusBadge status={trip.status} />
                        </div>
                        <p className="truncate text-xs text-[#929AA5]">
                          {startTimeStr} – {endTimeStr}
                        </p>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 border-t border-[#282E38]/60 pt-2 sm:border-0 sm:pt-0 shrink-0 sm:text-right">
                        <div className="flex items-baseline gap-2 sm:block">
                          <p className="text-sm font-bold tabular-nums text-[#B8F36B]">
                            {d.value} {d.unitLabel}
                          </p>
                          <p className="text-[11px] tabular-nums text-[#929AA5]">
                            {formatDuration(trip.total_duration_seconds)} • Avg{" "}
                            {avg.value} • Max {max.value}
                          </p>
                        </div>
                        <ChevronRight className="h-4 w-4 text-[#929AA5]" />
                      </div>
                    </Link>

                    <button
                      type="button"
                      onClick={() => setShareTrip(trip)}
                      aria-label={isEn ? "Share route PNG" : "Bagikan rute PNG"}
                      title={isEn ? "Share route PNG" : "Bagikan rute PNG"}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#282E38] bg-[#0B0D10] text-[#B8F36B] transition-colors hover:border-[#B8F36B]"
                    >
                      <Share2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {shareTrip && (
        <ShareRouteModal trip={shareTrip} onClose={() => setShareTrip(null)} />
      )}
    </AppShell>
  );
}
