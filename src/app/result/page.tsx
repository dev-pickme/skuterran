"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Navigation,
  Clock,
  Gauge,
  Zap,
  Calendar,
  ChevronRight,
  Route as RouteIcon,
  Activity,
  RefreshCw,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useUserSettings } from "@/hooks/useUserSettings";
import {
  calculateAverageSpeedKmh,
  formatDistance,
  formatDuration,
  formatSpeed,
} from "@/lib/geo";
import type { Trip } from "@/types/database";

type PeriodFilter = "today" | "7d" | "30d" | "all";

const PAGE_SIZE = 10;

function isSameLocalDate(iso: string, dateStr: string): boolean {
  const d = new Date(iso);
  const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(d.getDate()).padStart(2, "0")}`;
  return local === dateStr;
}

function getTodayLocalStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(d.getDate()).padStart(2, "0")}`;
}

function StatusBadge({ status }: { status: Trip["status"] }) {
  const styles: Record<Trip["status"], string> = {
    completed: "bg-[#B8F36B]/15 text-[#B8F36B] border-[#B8F36B]/30",
    paused: "bg-amber-400/15 text-amber-300 border-amber-400/30",
    interrupted: "bg-[#F06464]/15 text-[#F06464] border-[#F06464]/30",
    active: "bg-sky-400/15 text-sky-300 border-sky-400/30",
  };
  const labels: Record<Trip["status"], string> = {
    completed: "Completed",
    paused: "Paused",
    interrupted: "Interrupted",
    active: "Active",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

export default function ResultPage() {
  const { settings } = useUserSettings();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [period, setPeriod] = useState<PeriodFilter>("7d");
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [page, setPage] = useState(1);

  const fetchTrips = async () => {
    if (!isSupabaseConfigured()) {
      setFetchError("Supabase belum dikonfigurasi pada environment variables.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setFetchError(null);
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
        setLoading(false);
        return;
      }
      const { data, error } = await supabase
        .from("trips")
        .select("*")
        .eq("user_id", user.id)
        .order("start_time", { ascending: false })
        .limit(200);

      if (error) {
        setFetchError(`Gagal memuat data dari database: ${error.message}`);
      } else if (data) {
        setTrips(data as Trip[]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchTrips();
  }, []);

  const todayStr = getTodayLocalStr();

  // Today's trips (oldest to newest for Trip #1, #2 numbering, or newest first)
  const todayTrips = useMemo(() => {
    return trips
      .filter((t) => isSameLocalDate(t.start_time, todayStr))
      .sort(
        (a, b) =>
          new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
      );
  }, [trips, todayStr]);

  // Daily Summary (PRD: Daily Distance sums Completed trips on that date)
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

  // Filtered History
  const filteredHistory = useMemo(() => {
    const now = Date.now();
    return trips.filter((t) => {
      if (selectedDate) {
        return isSameLocalDate(t.start_time, selectedDate);
      }
      if (period === "today") return isSameLocalDate(t.start_time, todayStr);
      if (period === "7d") {
        return now - new Date(t.start_time).getTime() <= 7 * 86400 * 1000;
      }
      if (period === "30d") {
        return now - new Date(t.start_time).getTime() <= 30 * 86400 * 1000;
      }
      return true;
    });
  }, [trips, period, selectedDate, todayStr]);

  const totalPages = Math.max(1, Math.ceil(filteredHistory.length / PAGE_SIZE));
  const paginatedHistory = filteredHistory.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  const distFormatted = formatDistance(
    dailySummary.totalDistM,
    settings.distance_unit
  );
  const avgFormatted = formatSpeed(dailySummary.avgKmh, settings.speed_unit);
  const maxFormatted = formatSpeed(dailySummary.maxKmh, settings.speed_unit);

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Compact Header */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-widest text-[#B8F36B]">
              Dashboard Aktivitas
            </p>
            <h1 className="text-xl font-bold tracking-tight text-[#F5F7FA] sm:text-2xl">
              Result & Riwayat
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => void fetchTrips()}
              disabled={loading}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#282E38] bg-[#15191F] text-[#929AA5] hover:text-[#F5F7FA] disabled:opacity-50"
              aria-label="Muat ulang data"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <Link
              href="/tracking"
              className="hidden sm:inline-flex items-center justify-center gap-2 rounded-xl bg-[#B8F36B] px-4 py-2.5 text-sm font-semibold text-[#0B0D10] transition-colors hover:bg-[#A6E355]"
            >
              <Navigation className="h-4 w-4" />
              <span>Mulai Tracking</span>
            </Link>
          </div>
        </div>

        {fetchError && (
          <div className="rounded-2xl border border-[#F06464]/40 bg-[#F06464]/10 p-3.5 text-xs text-[#F06464]">
            {fetchError}
          </div>
        )}

        {/* Daily Summary */}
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
              {/* Hero Distance Card + Mobile Quick Start */}
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#B8F36B]/30 bg-[#15191F] p-4 sm:p-5">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#929AA5]">
                    <RouteIcon className="h-3.5 w-3.5 text-[#B8F36B]" />
                    <span>Jarak Hari Ini</span>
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
                  <span>Track</span>
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-3.5">
                  <div className="flex items-center justify-between text-[#929AA5]">
                    <span className="text-[11px] font-medium">Durasi</span>
                    <Clock className="h-3.5 w-3.5" />
                  </div>
                  <div className="mt-1.5 text-lg sm:text-xl font-bold tabular-nums text-[#F5F7FA]">
                    {formatDuration(dailySummary.totalDurS)}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-3.5">
                  <div className="flex items-center justify-between text-[#929AA5]">
                    <span className="text-[11px] font-medium">Total Trip</span>
                    <Activity className="h-3.5 w-3.5" />
                  </div>
                  <div className="mt-1.5 text-lg sm:text-xl font-bold tabular-nums text-[#F5F7FA]">
                    {dailySummary.tripCount}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-3.5">
                  <div className="flex items-center justify-between text-[#929AA5]">
                    <span className="text-[11px] font-medium">Rata-rata</span>
                    <Gauge className="h-3.5 w-3.5" />
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-1">
                    <span className="text-lg sm:text-xl font-bold tabular-nums text-[#F5F7FA]">
                      {avgFormatted.value}
                    </span>
                    <span className="text-[10px] text-[#929AA5]">
                      {avgFormatted.unitLabel}
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-3.5">
                  <div className="flex items-center justify-between text-[#929AA5]">
                    <span className="text-[11px] font-medium">Maksimum</span>
                    <Zap className="h-3.5 w-3.5 text-[#B8F36B]" />
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-1">
                    <span className="text-lg sm:text-xl font-bold tabular-nums text-[#F5F7FA]">
                      {maxFormatted.value}
                    </span>
                    <span className="text-[10px] text-[#929AA5]">
                      {maxFormatted.unitLabel}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Drive Today */}
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#929AA5]">
            Drive Today ({todayTrips.length})
          </h2>

          {todayTrips.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#282E38] bg-[#15191F]/60 p-6 text-center">
              <p className="text-sm font-medium text-[#F5F7FA]">
                Belum ada perjalanan hari ini
              </p>
              <p className="mt-1 text-xs text-[#929AA5]">
                Tekan Track untuk merekam perjalanan pertama Anda.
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

        {/* History */}
        <section className="space-y-3">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#929AA5]">
              Riwayat Perjalanan
            </h2>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
              {(
                [
                  { id: "today", label: "Today" },
                  { id: "7d", label: "7D" },
                  { id: "30d", label: "30D" },
                  { id: "all", label: "All" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => {
                    setSelectedDate("");
                    setPeriod(tab.id);
                    setPage(1);
                  }}
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                    !selectedDate && period === tab.id
                      ? "bg-[#B8F36B] text-[#0B0D10]"
                      : "border border-[#282E38] bg-[#15191F] text-[#929AA5] hover:text-[#F5F7FA]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}

              <div className="relative flex shrink-0 items-center">
                <Calendar className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#929AA5]" />
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => {
                    setSelectedDate(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-xl border border-[#282E38] bg-[#15191F] py-1.5 pl-8 pr-2 text-xs text-[#F5F7FA] focus:border-[#B8F36B] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {paginatedHistory.length === 0 ? (
            <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-6 text-center text-xs sm:text-sm text-[#929AA5]">
              Tidak ada riwayat perjalanan untuk filter yang dipilih.
            </div>
          ) : (
            <div className="space-y-2">
              {paginatedHistory.map((trip) => {
                const d = formatDistance(
                  trip.total_distance_m,
                  settings.distance_unit
                );
                const avg = formatSpeed(
                  trip.average_speed_kmh,
                  settings.speed_unit
                );
                const dateLabel = new Date(trip.start_time).toLocaleDateString(
                  "id-ID",
                  {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  }
                );
                const timeLabel = new Date(trip.start_time).toLocaleTimeString(
                  [],
                  {
                    hour: "2-digit",
                    minute: "2-digit",
                  }
                );

                return (
                  <Link
                    key={trip.id}
                    href={`/result/${trip.id}`}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-2xl border border-[#282E38] bg-[#15191F] p-3.5 sm:p-4 transition-colors hover:border-[#B8F36B]/40 active:bg-[#1C222B]"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-[#F5F7FA]">
                          {trip.destination_name ||
                            (trip.trip_type === "route"
                              ? "Route Trip"
                              : "Free Drive")}
                        </span>
                        <StatusBadge status={trip.status} />
                      </div>
                      <p className="text-xs text-[#929AA5]">
                        {dateLabel} • {timeLabel}
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 border-t border-[#282E38]/60 pt-2 sm:border-0 sm:pt-0 shrink-0 sm:text-right">
                      <div className="flex items-baseline gap-2 sm:block">
                        <p className="text-sm font-bold tabular-nums text-[#F5F7FA]">
                          {d.value} {d.unitLabel}
                        </p>
                        <p className="text-[11px] tabular-nums text-[#929AA5]">
                          {formatDuration(trip.total_duration_seconds)} •{" "}
                          {avg.value} {avg.unitLabel}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-[#929AA5]" />
                    </div>
                  </Link>
                );
              })}

              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-2">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-xl border border-[#282E38] bg-[#15191F] px-3.5 py-2 text-xs font-medium text-[#F5F7FA] disabled:opacity-40"
                  >
                    Sebelumnya
                  </button>
                  <span className="text-xs text-[#929AA5]">
                    {page} / {totalPages}
                  </span>
                  <button
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded-xl border border-[#282E38] bg-[#15191F] px-3.5 py-2 text-xs font-medium text-[#F5F7FA] disabled:opacity-40"
                  >
                    Berikutnya
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
