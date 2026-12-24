"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { LeaderboardBanner } from "@/components/home/LeaderboardBanner";
import { getTodayLocalStr, isSameLocalDate } from "@/components/trips/StatusBadge";
import { TripActivityCard } from "@/components/trips/TripActivityCard";
import { ConfirmDeleteDialog } from "@/components/ui/ConfirmDeleteDialog";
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
import { Bike, CheckCheck } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export default function HomePage() {
  const router = useRouter();
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";
  const { trips, loading, fetchError } = useTripFeed(isEn);
  const { isAdmin } = useSkuterranAdmin();
  const { showToast } = useToast();
  const [deletedTripIds, setDeletedTripIds] = useState<Set<string>>(() => new Set());
  const [shareTrip, setShareTrip] = useState<Trip | null>(null);
  const [pendingDeleteTripId, setPendingDeleteTripId] = useState<string | null>(null);
  const [pendingApprovalCount, setPendingApprovalCount] = useState(0);
  const preloadSpark = useCallback(() => {
    router.prefetch("/spark");
    void import("@/components/map/SparkParkingMap").catch(() => {});
  }, [router]);

  useEffect(() => {
    if (!isAdmin || !isSupabaseConfigured()) {
      setPendingApprovalCount(0);
      return;
    }
    let cancelled = false;
    const supabase = createClient();
    const refreshPendingCount = async () => {
      const [parkingResult, contributorResult] = await Promise.all([
        supabase.from("scooter_parking").select("id", { count: "exact", head: true }).eq("approval_status", "pending"),
        supabase.rpc("get_pending_contributor_requests"),
      ]);
      if (cancelled) return;
      const parkingCount = parkingResult.error ? 0 : parkingResult.count ?? 0;
      const contributorCount = contributorResult.error ? 0 : contributorResult.data?.length ?? 0;
      setPendingApprovalCount(parkingCount + contributorCount);
    };
    void refreshPendingCount();
    const interval = window.setInterval(() => { void refreshPendingCount(); }, 30000);
    const refreshOnReturn = () => {
      if (document.visibilityState === "visible") void refreshPendingCount();
    };
    document.addEventListener("visibilitychange", refreshOnReturn);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshOnReturn);
    };
  }, [isAdmin]);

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
    try {
      await deleteTripAsAdmin(tripId);
      setDeletedTripIds((current) => new Set(current).add(tripId));
      setPendingDeleteTripId(null);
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
      <div className="min-h-dvh bg-[#F3F5F7] pb-[calc(env(safe-area-inset-bottom)+8rem)]">
        <div className="relative h-[calc(257px+env(safe-area-inset-top))] overflow-hidden bg-[#37BD6B] pt-[env(safe-area-inset-top)]">
          {/* Keep the standalone PWA artwork scaled to the full safe-area header. */}
          <picture className="home-banner-art pointer-events-none" aria-hidden="true">
            <source media="(display-mode: standalone)" srcSet="/figma/home-banner-pwa.png" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/figma/latest/f7d63e74ad5aedd3.png" alt="" />
          </picture>
          <Link href="/search" className="home-search-link absolute left-1/2 top-[calc(env(safe-area-inset-top)+44px)] flex h-10 w-[min(354px,calc(100%-48px))] -translate-x-1/2 items-center gap-2 rounded-full bg-[#FAFAFA] px-3 text-xs text-[#1C1C1E]/70">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/figma/latest/d7fd8f4a69ed593e.svg" alt="" width="24" height="24" />
            <span>{isEn ? "Search by username" : "Cari username"}</span>
          </Link>
        </div>

        <div className={`page-section-stack relative z-10 mx-auto ${fetchError ? "mt-5" : "-mt-[43px]"} w-full max-w-4xl px-6`}>

        {fetchError && (
          <div className="rounded-2xl border border-[#F06464]/40 bg-[#F06464]/10 p-3.5 text-xs text-[#F06464]">
            {fetchError}
          </div>
        )}

        {/* 1-5: Distance, Time, Total Trips, Avg Speed, Max Speed */}
        <section className="space-y-3">
          {loading ? (
            <div className="space-y-3">
              <div className="h-[76px] animate-pulse rounded-xl border border-[#E0E5E9] bg-[#FAFAFA]" />
              <div className="grid grid-cols-2 gap-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-[76px] animate-pulse rounded-xl border border-[#E0E5E9] bg-[#FAFAFA]"
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex h-[76px] flex-col justify-between rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] p-3">
                <div className="flex items-center gap-1.5 text-xs text-[#1C1C1E]/70">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/figma/latest/ccf366c63c7ee42b.svg" alt="" width="12" height="12" />
                  <span>{isEn ? "Distance" : "Jarak"}</span>
                </div>
                <div className="flex items-end gap-1.5">
                  <span className="text-[28px] leading-7 font-bold tabular-nums text-[#1C1C1E]">{distFormatted.value}</span>
                  <span className="text-base font-bold leading-none text-[#37BD6B]/70">{distFormatted.unitLabel}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: isEn ? "Time" : "Waktu", value: formatDuration(dailySummary.totalDurS), unit: "", icon: "54ba612519cb0f8a" },
                  { label: isEn ? "Total Trips" : "Total Perjalanan", value: String(dailySummary.tripCount), unit: "", icon: "78b5e85fa7c540c1" },
                  { label: isEn ? "Avg Speed" : "Kecepatan Rata-rata", value: avgFormatted.value, unit: avgFormatted.unitLabel, icon: "61bc22b254ef40f2" },
                  { label: isEn ? "Max Speed" : "Kecepatan Maks", value: maxFormatted.value, unit: maxFormatted.unitLabel, icon: "fc1ab02c5ea45ca0" },
                ].map((stat) => (
                  <div key={stat.icon} className="flex h-[76px] min-w-0 flex-col justify-between rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] p-3">
                    <div className="flex items-center gap-2 text-xs text-[#1C1C1E]/70">
                      <img src={`/figma/latest/${stat.icon}.svg`} alt="" width="12" height="12" />
                      <span className="min-w-0 leading-[normal]">{stat.label}</span>
                    </div>
                    <div className="flex items-baseline flex-wrap gap-x-1 gap-y-1"><span className="text-lg font-bold leading-6 tabular-nums">{stat.value}</span>{stat.unit && <span className="text-xs text-[#37BD6B]/70">{stat.unit}</span>}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="section-title text-[#768190]">MENU</h2>
          <div className="grid h-[120px] grid-cols-4 gap-3">
            {[
              { href: "/spark", label: "Spark", icon: "45cac4c5774e750d" },
              ...(isAdmin ? [{ href: "/scolist", label: "Scolist", icon: "scolist" }] : []),
              isAdmin
                ? { href: "/approval", label: isEn ? "Approval" : "Persetujuan", icon: "approval" }
                : { href: "/charger", label: "Charger", icon: "9b3f03780b14e9bf" },
              { href: "/competition", label: isEn ? "Competition" : "Kompetisi", icon: "15ec5a977acc96e2" },
            ].filter((item) => isAdmin ? item.href !== "/competition" : item.href !== "/charger" && item.href !== "/competition").map((item) => (
              <Link key={item.href} href={item.href} prefetch={item.href === "/spark" || item.href === "/scolist"} onPointerEnter={item.href === "/spark" ? preloadSpark : undefined} onFocus={item.href === "/spark" ? preloadSpark : undefined} onTouchStart={item.href === "/spark" ? preloadSpark : undefined} aria-disabled={item.href !== "/spark" && item.href !== "/approval" && item.href !== "/scolist"} tabIndex={item.href !== "/spark" && item.href !== "/approval" && item.href !== "/scolist" ? -1 : undefined} onClick={item.href !== "/spark" && item.href !== "/approval" && item.href !== "/scolist" ? (event) => event.preventDefault() : undefined} className={`flex h-full flex-col items-center justify-center gap-1.5 rounded-xl text-center ${item.href === "/competition" || item.href === "/charger" ? "cursor-default opacity-50" : "active:bg-[#FAFAFA]"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <span className="relative flex h-10 w-10 items-center justify-center">
                  {item.icon === "approval" ? <CheckCheck className="h-6 w-6 text-[#37BD6B]" /> : item.icon === "scolist" ? <Bike className="h-6 w-6 text-[#37BD6B]" /> : <img src={`/figma/latest/${item.icon}.svg`} alt="" width="24" height="24" />}
                  {item.icon === "approval" && pendingApprovalCount > 0 && (
                    <span aria-label={`${pendingApprovalCount} pending approvals`} className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full border-2 border-[#F3F5F7] bg-[#F06464] px-0.5 text-[9px] font-bold leading-none text-white">
                      {pendingApprovalCount > 9 ? "9+" : pendingApprovalCount}
                    </span>
                  )}
                </span>
                <span className="h-[30px] text-xs font-bold text-[#1C1C1E]">{item.label}</span>
              </Link>
            ))}
          </div>
        </section>

        {/* Skuterran Leaderboard Banner (below MENU) */}
        <LeaderboardBanner isEn={isEn} />

        {/* 6. Drive Today */}
        <section className="space-y-3">
          <h2 className="section-title text-[#768190]">
            {isEn ? "Today" : "Hari Ini"} ({todayTrips.length})
          </h2>

          {todayTrips.length === 0 ? (
            <div className="flex min-h-[130px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#E0E5E9] bg-[#FAFAFA]/60 p-4 text-center">
              <p className="text-sm font-medium text-[#1C1C1E]">
                {isEn ? "No trips today yet" : "Belum ada perjalanan hari ini"}
              </p>
              <p className="mt-1 text-xs text-[#768190]">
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
                    onDelete={isAdmin && !trip.isDraft ? () => setPendingDeleteTripId(trip.id) : undefined}
                    swipeToDelete={isAdmin && !trip.isDraft}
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
      <ConfirmDeleteDialog
        open={Boolean(pendingDeleteTripId)}
        title={isEn ? "Delete trip?" : "Hapus perjalanan?"}
        message={isEn ? "This trip will be permanently deleted." : "Perjalanan ini akan dihapus permanen."}
        cancelLabel={isEn ? "Cancel" : "Batal"}
        confirmLabel={isEn ? "Delete" : "Hapus"}
        onCancel={() => setPendingDeleteTripId(null)}
        onConfirm={() => { if (pendingDeleteTripId) void deleteTrip(pendingDeleteTripId); }}
      />
    </AppShell>
  );
}
