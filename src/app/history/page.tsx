"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronRight, Share2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import {
  StatusBadge,
} from "@/components/trips/StatusBadge";
import { ShareRouteModal } from "@/components/trips/ShareRouteModal";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useUserSettings } from "@/hooks/useUserSettings";
import { formatDistance } from "@/lib/geo";
import type { Trip } from "@/types/database";

const PAGE_SIZE = 10;

export default function HistoryPage() {
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [tab, setTab] = useState<"history" | "ongoing">("history");
  const [page, setPage] = useState(1);
  const [shareTrip, setShareTrip] = useState<Trip | null>(null);
  const latestRequest = useRef(0);

  const fetchTrips = useCallback(async (silent = false) => {
    const request = ++latestRequest.current;
    if (!isSupabaseConfigured()) {
      setFetchError("Supabase belum dikonfigurasi pada environment variables.");
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    try {
      const supabase = createClient();
      const {
        data: { session },
        error: authErr,
      } = await supabase.auth.getSession();
      if (authErr || !session?.user) {
        if (request === latestRequest.current) setFetchError(
          authErr?.message || "Anda belum login. Silakan login terlebih dahulu."
        );
        return;
      }
      const { data, error } = await supabase
        .from("trips")
        .select("*")
        .eq("user_id", session.user.id)
        .order("start_time", { ascending: false })
        .limit(200);

      if (request !== latestRequest.current) return;
      if (error) {
        setFetchError(`Gagal memuat data dari database: ${error.message}`);
      } else if (data) {
        setTrips(data as Trip[]);
        setFetchError(null);
      }
    } catch (error) {
      if (request === latestRequest.current) setFetchError(error instanceof Error ? error.message : "Gagal memuat perjalanan.");
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchTrips();
    const supabase = isSupabaseConfigured() ? createClient() : null;
    const channel = supabase?.channel("activity-trips").on("postgres_changes", { event: "*", schema: "public", table: "trips" }, () => { void fetchTrips(true); }).subscribe();
    const refresh = () => { void fetchTrips(true); };
    window.addEventListener("focus", refresh);
    return () => { window.removeEventListener("focus", refresh); if (channel && supabase) void supabase.removeChannel(channel); };
  }, [fetchTrips]);

  const filteredHistory = useMemo(() => {
    return trips.filter((t) => tab === "history" ? t.status === "completed" : t.status !== "completed");
  }, [trips, tab]);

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
            Activity
          </h1>

        </div>

        {fetchError && (
          <div className="rounded-2xl border border-[#F06464]/40 bg-[#F06464]/10 p-3.5 text-xs text-[#F06464]">
            {fetchError}
          </div>
        )}

        <section className="space-y-3">
          <div className="flex gap-2 pb-1">
            {(["history", "ongoing"] as const).map(value => <button key={value} onClick={() => { setTab(value); setPage(1); }} className={`rounded-xl px-4 py-2 text-sm font-semibold ${tab === value ? "bg-[#B8F36B] text-[#0B0D10]" : "bg-[#15191F] text-[#929AA5]"}`}>{value === "history" ? "History" : "Ongoing"}</button>)}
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
                ? "No trips yet."
                : "Belum ada perjalanan."}
            </div>
          ) : (
            <div className="space-y-2">
              {paginatedHistory.map((trip) => {
                const d = formatDistance(
                  trip.total_distance_m,
                  settings.distance_unit
                );
                const dateLabel = new Date(trip.start_time).toLocaleDateString(
                  "id-ID",
                  {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  }
                );
                const yesterday = new Date();
                yesterday.setDate(yesterday.getDate() - 1);
                const displayDate = new Date(trip.start_time).toDateString() === yesterday.toDateString()
                  ? (isEn ? "Yesterday" : "Kemarin") : dateLabel;
                const timeLabel = new Date(trip.start_time).toLocaleTimeString(
                  isEn ? "en-US" : "id-ID",
                  {
                    hour: "2-digit",
                    minute: "2-digit",
                  }
                );

                return (
                  <div
                    key={trip.id}
                    className="relative rounded-[28px] border border-[#282E38] bg-[#15191F] p-4 transition-colors hover:border-[#B8F36B]/40 sm:p-5"
                  >
                    <Link
                      href={`/home/${trip.id}?from=activity`}
                      aria-label={`${trip.trip_type === "route" ? "Route" : "Free"}, ${d.value} ${d.unitLabel}`}
                      className="absolute inset-0 z-0 rounded-[28px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B8F36B]"
                    />
                    <div className="pointer-events-none relative z-10 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-[#929AA5] sm:text-sm">{displayDate}, {timeLabel}</p>
                        <p className="mt-1 truncate text-base font-semibold text-[#F5F7FA] sm:text-lg">
                          {trip.trip_type === "route" ? `Route${trip.destination_name ? ` (${trip.destination_name})` : ""}` : "Free"}
                        </p>
                      </div>
                      <div className="pointer-events-auto flex shrink-0 items-center gap-2">
                        <StatusBadge status={trip.status} />
                        <button
                          type="button"
                          onClick={() => setShareTrip(trip)}
                          aria-label={isEn ? "Share trip" : "Bagikan perjalanan"}
                          className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#282E38] bg-[#0B0D10] text-[#B8F36B] sm:h-11 sm:w-11"
                        >
                          <Share2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <div className="pointer-events-none relative z-10 mt-4 flex items-center justify-between border-t border-[#282E38] pt-3.5">
                      <p className="text-lg font-bold tabular-nums text-[#F5F7FA] sm:text-xl">{d.value} {d.unitLabel}</p>
                      <ChevronRight className="h-5 w-5 text-[#929AA5]" />
                    </div>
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
