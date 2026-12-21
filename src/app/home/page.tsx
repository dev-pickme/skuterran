"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { getTodayLocalStr, isSameLocalDate } from "@/components/trips/StatusBadge";
import { TripActivityCard } from "@/components/trips/TripActivityCard";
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
  const router = useRouter();
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [shareTrip, setShareTrip] = useState<Trip | null>(null);
  const inFlightRef = useRef(false);
  const preloadSpark = useCallback(() => {
    router.prefetch("/spark");
    void import("@/components/map/SparkParkingMap").catch(() => {});
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(preloadSpark, 1500);
    return () => window.clearTimeout(timer);
  }, [preloadSpark]);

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
    <AppShell fullBleed>
      <div className="min-h-dvh bg-[#0B0D10] pb-[calc(env(safe-area-inset-bottom)+8rem)] md:pb-8">
        <div className="relative h-[500px] overflow-hidden rounded-b-[24px] bg-[linear-gradient(180deg,#B6FF29_0%,#B6FF29_55%,#D4FF8D_100%)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/figma/home-glow-left.svg" alt="" width="592" height="592" className="pointer-events-none absolute left-[-365px] top-[38px] opacity-0" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/figma/home-glow-right.svg" alt="" width="432" height="432" className="pointer-events-none absolute right-[-254px] top-[6px] opacity-0" />
          <div className="pointer-events-none absolute bottom-[-241px] right-0 h-[382px] w-[214px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/figma/home-scooter.png" alt="" className="h-full w-full object-cover" />
          </div>
          <Link href="/search" className="absolute inset-x-6 top-[calc(env(safe-area-inset-top)+2.75rem)] flex h-[50px] items-center gap-3 rounded-full border border-[#282E38] bg-[#14181E]/80 px-4 text-sm text-[#929AA5] backdrop-blur-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/figma/search.svg" alt="" width="24" height="24" />
            <span>{isEn ? "Search by username" : "Cari username"}</span>
          </Link>
          <div className="absolute left-6 top-[151px] flex items-center gap-[6px] text-[19px] font-bold text-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/figma/home-mark.png" alt="" className="h-[24px] w-11 object-contain brightness-0" />
            <span>Skuterran</span>
          </div>
        </div>

        <div className="relative z-10 mx-auto -mt-[72px] w-full max-w-4xl space-y-8 px-6">

        {fetchError && (
          <div className="rounded-2xl border border-[#F06464]/40 bg-[#F06464]/10 p-3.5 text-xs text-[#F06464]">
            {fetchError}
          </div>
        )}

        {/* 1-5: Distance, Time, Total Trips, Avg Speed, Max Speed */}
        <section className="space-y-3">
          {loading ? (
            <div className="space-y-3">
              <div className="h-[87px] animate-pulse rounded-xl border border-[#282E38] bg-[#14181E]" />
              <div className="grid grid-cols-2 gap-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-[71px] animate-pulse rounded-xl border border-[#282E38] bg-[#14181E]"
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-3xl border-2 border-[#282E38] bg-[#14181E] px-6 py-5">
                <div className="flex items-center gap-1.5 text-[10px] text-[#FEFFFF]/70">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/figma/stat-distance.svg" alt="" width="12" height="12" />
                  <span>{isEn ? "Distance" : "Jarak"}</span>
                </div>
                <div className="mt-2.5 flex items-end gap-1.5">
                  <span className="text-[32px] leading-[38px] font-bold tabular-nums text-[#FEFFFF]">{distFormatted.value}</span>
                  <span className="text-base font-bold leading-none text-[#B6FF29]/70">{distFormatted.unitLabel}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: isEn ? "Time" : "Waktu", value: formatDuration(dailySummary.totalDurS), unit: "", icon: "stat-time" },
                  { label: isEn ? "Total Trips" : "Total Perjalanan", value: String(dailySummary.tripCount), unit: "", icon: "stat-trips" },
                  { label: isEn ? "Avg Speed" : "Kecepatan Rata-rata", value: avgFormatted.value, unit: avgFormatted.unitLabel, icon: "stat-avg" },
                  { label: isEn ? "Max Speed" : "Kecepatan Maks", value: maxFormatted.value, unit: maxFormatted.unitLabel, icon: "stat-max" },
                ].map((stat) => (
                  <div key={stat.icon} className="min-w-0 rounded-3xl border-2 border-[#282E38] bg-[#14181E] px-6 py-5">
                    <div className="flex items-center justify-between gap-1.5 text-[10px] text-[#FEFFFF]/70">
                      <span className="truncate">{stat.label}</span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/figma/${stat.icon}.svg`} alt="" width="12" height="12" />
                    </div>
                    <div className="mt-2.5 flex items-baseline gap-0.5 whitespace-nowrap"><span className="text-xl font-bold leading-6 tabular-nums">{stat.value}</span>{stat.unit && <span className="text-[10px] text-[#B6FF29]/70">{stat.unit}</span>}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="space-y-6">
          <h2 className="text-xs font-bold uppercase text-[#8C939E]">MENU</h2>
          <div className="grid grid-cols-3 gap-3">
            {[
              { href: "/spark", label: "Spark", icon: "menu-spark" },
              { href: "/charger", label: "Charger", icon: "menu-charger" },
              { href: "/competition", label: "Competition", icon: "menu-competition" },
            ].map((item) => (
              <Link key={item.href} href={item.href} prefetch onPointerEnter={item.href === "/spark" ? preloadSpark : undefined} onFocus={item.href === "/spark" ? preloadSpark : undefined} onTouchStart={item.href === "/spark" ? preloadSpark : undefined} className="flex h-[120px] flex-col items-center justify-center gap-4 rounded-xl text-center active:bg-[#14181E]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/figma/${item.icon}.svg`} alt="" width="24" height="24" />
                <span className="text-xs font-bold text-[#FEFFFF]">{item.label}</span>
              </Link>
            ))}
          </div>
        </section>

        {/* 6. Drive Today */}
        <section className="space-y-6">
          <h2 className="text-xs font-bold uppercase text-[#8C939E]">
            {isEn ? "Today" : "Hari Ini"} ({todayTrips.length})
          </h2>

          {todayTrips.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#282E38] bg-[#15191F]/60 p-6 text-center">
              <p className="text-sm font-medium text-[#F5F7FA]">
                {isEn ? "No trips today yet" : "Belum ada perjalanan hari ini"}
              </p>
              <p className="mt-1 text-xs text-[#929AA5]">
                {isEn
                  ? "Start tracking to record your first trip."
                  : "Mulai tracking untuk merekam perjalanan pertama Anda."}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {todayTrips.map((trip) => {
                const d = formatDistance(
                  trip.total_distance_m,
                  settings.distance_unit
                );
                const startTimeStr = new Date(
                  trip.start_time
                ).toLocaleTimeString("en-GB", {
                  hour: "2-digit",
                  minute: "2-digit",
                });
                const endTimeStr = trip.end_time
                  ? new Date(trip.end_time).toLocaleTimeString("en-GB", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : "—";

                const tripTitle =
                  trip.trip_type === "route" && trip.destination_name
                    ? trip.destination_name
                    : "Free Drive";

                return (
                  <TripActivityCard
                    key={trip.id}
                    trip={trip}
                    href={`/home/${trip.id}`}
                    dateLabel={`${startTimeStr} - ${endTimeStr}`}
                    title={tripTitle}
                    distance={`${d.value} ${d.unitLabel}`}
                    shareLabel={isEn ? "Share trip" : "Bagikan perjalanan"}
                    onShare={() => setShareTrip(trip)}
                  />
                );
              })}
            </div>
          )}
        </section>
      </div>
      </div>

      {shareTrip && (
        <ShareRouteModal trip={shareTrip} onClose={() => setShareTrip(null)} />
      )}
    </AppShell>
  );
}
