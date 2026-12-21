"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { TripActivityCard } from "@/components/trips/TripActivityCard";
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
    <AppShell fullBleed>
      <div className="mx-auto w-full max-w-4xl px-6 pt-[calc(env(safe-area-inset-top)+44px)] pb-[calc(env(safe-area-inset-bottom)+8rem)]">
        <div className="flex h-[50px] items-center">
          <h1 className="text-[19px] font-bold text-[#FEFFFF]">
            Activity
          </h1>
        </div>

        {fetchError && (
          <div className="rounded-2xl border border-[#F06464]/40 bg-[#F06464]/10 p-3.5 text-xs text-[#F06464]">
            {fetchError}
          </div>
        )}

        <section>
          <div className="flex h-10 gap-3">
            {(["history", "ongoing"] as const).map(value => <button key={value} onClick={() => { setTab(value); setPage(1); }} className={`border-b py-2.5 text-xs ${tab === value ? "border-[#B6FF29] text-[#FEFFFF]" : "border-transparent text-[#FEFFFF]/70"}`}>{value === "history" ? "History" : "Ongoing"}</button>)}
          </div>

          <div className="mt-7">
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-[113px] animate-pulse rounded-xl border border-[#282E38] bg-[#14181E]"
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
            <div className="space-y-3">
              {paginatedHistory.map((trip) => {
                const d = formatDistance(
                  trip.total_distance_m,
                  settings.distance_unit
                );
                const timeLabel = new Date(trip.start_time).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
                const endTimeLabel = trip.end_time ? new Date(trip.end_time).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "—";

                return (
                  <TripActivityCard
                    key={trip.id}
                    trip={trip}
                    href={`/home/${trip.id}?from=activity`}
                    dateLabel={`${timeLabel} - ${endTimeLabel}`}
                    title={trip.trip_type === "route" && trip.destination_name ? trip.destination_name : "Free Drive"}
                    distance={`${d.value} ${d.unitLabel}`}
                    shareLabel={isEn ? "Share trip" : "Bagikan perjalanan"}
                    onShare={() => setShareTrip(trip)}
                  />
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
          </div>
        </section>
      </div>

      {shareTrip && (
        <ShareRouteModal trip={shareTrip} onClose={() => setShareTrip(null)} />
      )}
    </AppShell>
  );
}
