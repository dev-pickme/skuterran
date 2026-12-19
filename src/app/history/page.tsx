"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Calendar, ChevronRight, RefreshCw, Share2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import {
  StatusBadge,
  getTodayLocalStr,
  isSameLocalDate,
} from "@/components/trips/StatusBadge";
import { ShareRouteModal } from "@/components/trips/ShareRouteModal";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useUserSettings } from "@/hooks/useUserSettings";
import { formatDistance, formatDuration, formatSpeed } from "@/lib/geo";
import type { Trip } from "@/types/database";

type PeriodFilter = "today" | "7d" | "30d" | "all";

const PAGE_SIZE = 10;

export default function HistoryPage() {
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [period, setPeriod] = useState<PeriodFilter>("7d");
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [page, setPage] = useState(1);
  const [shareTrip, setShareTrip] = useState<Trip | null>(null);

  const fetchTrips = useCallback(async () => {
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
  }, []);

  useEffect(() => {
    void fetchTrips();
  }, [fetchTrips]);

  const todayStr = getTodayLocalStr();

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

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="sticky top-[calc(env(safe-area-inset-top)+0.25rem)] md:top-0 z-30 -mx-3.5 px-3.5 sm:-mx-6 sm:px-6 py-2 bg-[#0B0D10]/90 backdrop-blur-md flex items-center justify-between gap-3">
          <h1 className="text-xl font-bold tracking-tight text-[#F5F7FA] sm:text-2xl">
            {isEn ? "History" : "Riwayat"}
          </h1>

          <button
            onClick={() => void fetchTrips()}
            disabled={loading}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#282E38] bg-[#15191F] text-[#929AA5] hover:text-[#F5F7FA] disabled:opacity-50"
            aria-label="Muat ulang riwayat"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {fetchError && (
          <div className="rounded-2xl border border-[#F06464]/40 bg-[#F06464]/10 p-3.5 text-xs text-[#F06464]">
            {fetchError}
          </div>
        )}

        <section className="space-y-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {(
              [
                { id: "today", label: isEn ? "Today" : "Hari Ini" },
                { id: "7d", label: isEn ? "7D" : "7H" },
                { id: "30d", label: isEn ? "30D" : "30H" },
                { id: "all", label: isEn ? "All" : "Semua" },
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

          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-20 animate-pulse rounded-2xl border border-[#282E38] bg-[#15191F]"
                />
              ))}
            </div>
          ) : paginatedHistory.length === 0 ? (
            <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-6 text-center text-xs sm:text-sm text-[#929AA5]">
              {isEn
                ? "No trip history for the selected filter."
                : "Tidak ada riwayat perjalanan untuk filter yang dipilih."}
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

              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-2">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-xl border border-[#282E38] bg-[#15191F] px-3.5 py-2 text-xs font-medium text-[#F5F7FA] disabled:opacity-40"
                  >
                    {isEn ? "Previous" : "Sebelumnya"}
                  </button>
                  <span className="text-xs text-[#929AA5]">
                    {page} / {totalPages}
                  </span>
                  <button
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded-xl border border-[#282E38] bg-[#15191F] px-3.5 py-2 text-xs font-medium text-[#F5F7FA] disabled:opacity-40"
                  >
                    {isEn ? "Next" : "Berikutnya"}
                  </button>
                </div>
              )}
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
