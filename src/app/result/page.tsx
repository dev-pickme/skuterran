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
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AppLogo } from "@/components/ui/AppLogo";
import { StatCard } from "@/components/ui/StatCard";
import {
  StatusBadge,
  getTodayLocalStr,
  isSameLocalDate,
} from "@/components/trips/StatusBadge";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useUserSettings } from "@/hooks/useUserSettings";
import {
  calculateAverageSpeedKmh,
  formatDistance,
  formatDuration,
  formatSpeed,
} from "@/lib/geo";
import type { Trip } from "@/types/database";

export default function SkuterranPage() {
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const fetchTrips = useCallback(async (silent = false) => {
    if (inFlightRef.current) return;
    if (!isSupabaseConfigured()) {
      setFetchError("Supabase belum dikonfigurasi pada environment variables.");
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
        data: { user },
        error: authErr,
      } = await supabase.auth.getUser();
      if (authErr || !user) {
        setFetchError(
          authErr?.message || "Anda belum login. Silakan login terlebih dahulu."
        );
        return;
      }

      const { data, error } = await supabase
        .from("trips")
        .select("*")
        .eq("user_id", user.id)
        .order("start_time", { ascending: false })
        .limit(100);

      if (error) {
        setFetchError(`Gagal memuat data dari database: ${error.message}`);
      } else if (data) {
        setFetchError(null);
        setTrips(data as Trip[]);
      }
    } finally {
      inFlightRef.current = false;
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchTrips(false);
    const interval = setInterval(() => {
      void fetchTrips(true);
    }, 1000);
    return () => clearInterval(interval);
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
        <div className="sticky top-[calc(env(safe-area-inset-top)+0.25rem)] md:top-[4.25rem] z-30 -mx-3.5 px-3.5 sm:-mx-6 sm:px-6 py-2 bg-[#0B0D10]/90 backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AppLogo className="h-8 w-8 sm:h-9 sm:w-9 object-contain shrink-0" />
            <h1 className="text-xl font-bold tracking-tight text-[#F5F7FA] sm:text-2xl">
              Skuterran
            </h1>
          </div>
          <Link
            href="/tracking"
            className="hidden sm:inline-flex items-center justify-center gap-2 rounded-xl bg-[#B8F36B] px-4 py-2.5 text-sm font-semibold text-[#0B0D10] transition-colors hover:bg-[#A6E355]"
          >
            <Navigation className="h-4 w-4" />
            <span>{isEn ? "Start Tracking" : "Mulai Lacak"}</span>
          </Link>
        </div>

        {fetchError && (
          <div className="rounded-2xl border border-[#F06464]/40 bg-[#F06464]/10 p-3.5 text-xs text-[#F06464]">
            {fetchError}
          </div>
        )}

        {/* 1-5: Jarak Hari Ini, Durasi, Total Trip, Rata-rata, Maksimum */}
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
              {/* 1. Jarak Hari Ini */}
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#B8F36B]/30 bg-[#15191F] p-4 sm:p-5">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#929AA5]">
                    <RouteIcon className="h-3.5 w-3.5 text-[#B8F36B]" />
                    <span>{isEn ? "Today's Distance" : "Jarak Hari Ini"}</span>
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
                  className="inline-flex sm:hidden min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#B8F36B] px-4 py-2 text-xs font-bold text-[#0B0D10] active:bg-[#A6E355]"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  <span>{isEn ? "Track" : "Lacak"}</span>
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <StatCard
                  label={isEn ? "Duration" : "Durasi"}
                  value={formatDuration(dailySummary.totalDurS)}
                  icon={<Clock className="h-3.5 w-3.5" />}
                />
                <StatCard
                  label={isEn ? "Total Trips" : "Total Perjalanan"}
                  value={dailySummary.tripCount}
                  icon={<Activity className="h-3.5 w-3.5" />}
                />
                <StatCard
                  label={isEn ? "Average" : "Rata-rata"}
                  value={avgFormatted.value}
                  unit={avgFormatted.unitLabel}
                  icon={<Gauge className="h-3.5 w-3.5" />}
                />
                <StatCard
                  label={isEn ? "Maximum" : "Maksimum"}
                  value={maxFormatted.value}
                  unit={maxFormatted.unitLabel}
                  icon={<Zap className="h-3.5 w-3.5 text-[#B8F36B]" />}
                />
              </div>
            </div>
          )}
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
                  ? "Tap Track to record your first trip."
                  : "Tekan Lacak untuk merekam perjalanan pertama Anda."}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {todayTrips.map((trip, index) => {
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

                return (
                  <Link
                    key={trip.id}
                    href={`/result/${trip.id}`}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-2xl border border-[#282E38] bg-[#15191F] p-3.5 sm:p-4 transition-colors hover:border-[#B8F36B]/40 active:bg-[#1C222B]"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-[#F5F7FA]">
                          Trip #{index + 1}
                        </span>
                        <span className="rounded-md bg-[#1C222B] px-2 py-0.5 text-[10px] font-medium text-[#929AA5]">
                          {trip.trip_type === "route" ? "Route" : "Free Drive"}
                        </span>
                        <StatusBadge status={trip.status} />
                      </div>
                      <p className="truncate text-xs text-[#929AA5]">
                        {startTimeStr} – {endTimeStr}
                        {trip.destination_name
                          ? ` • ${trip.destination_name}`
                          : ""}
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
                );
              })}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
