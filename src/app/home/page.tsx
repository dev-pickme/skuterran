"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { getTodayLocalStr, isSameLocalDate } from "@/components/trips/StatusBadge";
import { TripActivityCard } from "@/components/trips/TripActivityCard";
import { ShareRouteModal } from "@/components/trips/ShareRouteModal";
import { useTripFeed } from "@/hooks/useTripFeed";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useSkuterranAdmin } from "@/hooks/useSkuterranAdmin";
import { useToast } from "@/components/ui/Toast";
import {
  calculateAverageSpeedKmh,
  formatDistance,
  formatDuration,
  formatSpeed,
} from "@/lib/geo";
import type { Trip } from "@/types/database";
import { deleteTripAsAdmin } from "@/lib/admin";

export default function HomePage() {
  const router = useRouter();
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";
  const { trips, loading, fetchError } = useTripFeed(isEn);
  const { isAdmin } = useSkuterranAdmin();
  const { showToast } = useToast();
  const [deletedTripIds, setDeletedTripIds] = useState<Set<string>>(() => new Set());
  const [shareTrip, setShareTrip] = useState<Trip | null>(null);
  const preloadSpark = useCallback(() => {
    router.prefetch("/spark");
    void import("@/components/map/SparkParkingMap").catch(() => {});
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(preloadSpark, 1500);
    return () => window.clearTimeout(timer);
  }, [preloadSpark]);

  const todayStr = getTodayLocalStr();

  const todayTrips = useMemo(() => {
    return trips
      .filter((t) => isSameLocalDate(t.start_time, todayStr) && !deletedTripIds.has(t.id))
      .sort(
        (a, b) =>
          new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
      );
  }, [deletedTripIds, trips, todayStr]);

  const deleteTrip = async (tripId: string) => {
    if (!window.confirm(isEn ? "Delete this trip? This cannot be undone." : "Hapus perjalanan ini? Tindakan ini tidak dapat dibatalkan.")) return;
    try {
      await deleteTripAsAdmin(tripId);
      setDeletedTripIds((current) => new Set(current).add(tripId));
      showToast(isEn ? "Trip deleted." : "Perjalanan dihapus.", "success");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not delete trip.", "error");
    }
  };

  const dailySummary = useMemo(() => {
    const completedToday = todayTrips.filter((t) => t.status === "completed" && !t.isDraft);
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
      <div className="min-h-dvh bg-[#0B0D10] pb-[calc(env(safe-area-inset-bottom)+8rem)]">
        <div className="relative h-[257px] overflow-hidden bg-[#B6FF29]">
          {/* Banner artwork supplied by the user, matching the linked Home frame. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/figma/latest/f7d63e74ad5aedd3.png" alt="Skuterran scooter banner" className="pointer-events-none absolute inset-x-0 -top-[37px] h-[294px] w-full object-cover" />
          <Link href="/search" className="absolute inset-x-6 top-[calc(env(safe-area-inset-top)+44px)] flex h-10 items-center gap-2 rounded-full bg-[#14181E] px-3 text-base text-[#FEFFFF]/70">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/figma/latest/d7fd8f4a69ed593e.svg" alt="" width="24" height="24" />
            <span>{isEn ? "Search by username" : "Cari username"}</span>
          </Link>
        </div>

        <div className={`relative z-10 mx-auto ${fetchError ? "mt-5" : "-mt-[43px]"} w-full max-w-4xl space-y-8 px-6`}>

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
              <div className="rounded-xl border border-[#282E38] bg-[#14181E] p-3">
                <div className="flex items-center gap-1.5 text-xs text-[#FEFFFF]/70">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/figma/latest/ccf366c63c7ee42b.svg" alt="" width="12" height="12" />
                  <span>{isEn ? "Distance" : "Jarak"}</span>
                </div>
                <div className="mt-2.5 flex items-end gap-1.5">
                  <span className="text-[28px] leading-7 font-bold tabular-nums text-[#FEFFFF]">{distFormatted.value}</span>
                  <span className="text-base font-bold leading-none text-[#B6FF29]/70">{distFormatted.unitLabel}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: isEn ? "Time" : "Waktu", value: formatDuration(dailySummary.totalDurS), unit: "", icon: "54ba612519cb0f8a" },
                  { label: isEn ? "Total Trips" : "Total Perjalanan", value: String(dailySummary.tripCount), unit: "", icon: "78b5e85fa7c540c1" },
                  { label: isEn ? "Avg Speed" : "Kecepatan Rata-rata", value: avgFormatted.value, unit: avgFormatted.unitLabel, icon: "61bc22b254ef40f2" },
                  { label: isEn ? "Max Speed" : "Kecepatan Maks", value: maxFormatted.value, unit: maxFormatted.unitLabel, icon: "fc1ab02c5ea45ca0" },
                ].map((stat) => (
                  <div key={stat.icon} className="min-w-0 rounded-xl border border-[#282E38] bg-[#14181E] p-3">
                    <div className="flex items-center gap-2 text-xs text-[#FEFFFF]/70">
                      <img src={`/figma/latest/${stat.icon}.svg`} alt="" width="12" height="12" />
                      <span className="min-w-0 leading-[normal]">{stat.label}</span>
                    </div>
                    <div className="mt-2.5 flex items-baseline flex-wrap gap-x-1 gap-y-1"><span className="text-xl font-bold leading-6 tabular-nums">{stat.value}</span>{stat.unit && <span className="text-xs text-[#B6FF29]/70">{stat.unit}</span>}</div>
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
              { href: "/spark", label: "Spark", icon: "45cac4c5774e750d" },
              { href: "/charger", label: "Charger", icon: "9b3f03780b14e9bf" },
              { href: "/competition", label: "Competition", icon: "15ec5a977acc96e2" },
            ].map((item) => (
              <Link key={item.href} href={item.href} prefetch onPointerEnter={item.href === "/spark" ? preloadSpark : undefined} onFocus={item.href === "/spark" ? preloadSpark : undefined} onTouchStart={item.href === "/spark" ? preloadSpark : undefined} className={`flex h-20 flex-col items-center justify-center gap-1.5 rounded-xl text-center active:bg-[#14181E] ${item.href === "/spark" ? "" : "opacity-10"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <span className="flex h-10 w-10 items-center justify-center"><img src={`/figma/latest/${item.icon}.svg`} alt="" width="24" height="24" /></span>
                <span className="h-[30px] text-xs font-bold text-[#FEFFFF]">{item.label}</span>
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
                return (
                  <TripActivityCard
                    key={trip.id}
                    href={`/home/${trip.id}`}
                    title={trip.trip_type === "route" ? "Route" : "Free Drive"}
                    isDraft={trip.isDraft}
                    distance={`${d.value} ${d.unitLabel}`}
                    shareLabel={isEn ? "Share trip" : "Bagikan perjalanan"}
                    onShare={() => setShareTrip(trip)}
                    onDelete={isAdmin && !trip.isDraft ? () => void deleteTrip(trip.id) : undefined}
                    deleteLabel={isEn ? "Delete trip" : "Hapus perjalanan"}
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
