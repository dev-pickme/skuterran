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
import { Bike, CheckCheck, ChevronRight, Search } from "lucide-react";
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
      <div className="min-h-dvh bg-[#F3F5F7] pb-[calc(max(14px,env(safe-area-inset-bottom))+84px)]">
        <div className="relative h-[calc(257px+env(safe-area-inset-top))] overflow-hidden bg-[#37BD6B] pt-[env(safe-area-inset-top)]">
          {/* Keep the standalone PWA artwork scaled to the full safe-area header. */}
          <picture className="home-banner-art pointer-events-none" aria-hidden="true">
            <source media="(display-mode: standalone)" srcSet="/figma/home-banner-pwa.png" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/figma/latest/f7d63e74ad5aedd3.png" alt="" />
          </picture>
          <Link
            href="/search"
            prefetch
            className="home-search-link absolute left-1/2 top-[calc(env(safe-area-inset-top)+24px)] z-20 flex h-11 w-[min(354px,calc(100%-48px))] -translate-x-1/2 items-center gap-2.5 rounded-full border border-white/80 bg-white/95 px-4 text-[13px] font-medium text-[#768190]/80 shadow-[0_8px_24px_rgba(16,42,27,0.14)] backdrop-blur-md transition-all hover:bg-white active:scale-[0.98]"
          >
            <Search className="h-4 w-4 shrink-0 text-[#37BD6B]" />
            <span className="truncate">{isEn ? "Search by username or name..." : "Cari username atau nama..."}</span>
          </Link>
        </div>

        <div className={`page-section-stack relative z-10 mx-auto ${fetchError ? "mt-5" : "-mt-[43px]"} w-full max-w-4xl px-6`}>

        {fetchError && (
          <div className="rounded-2xl border border-[#F06464]/40 bg-[#F06464]/10 p-3.5 text-xs text-[#F06464]">
            {fetchError}
          </div>
        )}

        {/* 1-5: Distance, Time, Total Trips, Avg Speed, Max Speed */}
        <section className="space-y-2.5">
          {loading ? (
            <div className="space-y-2.5">
              <div className="h-[88px] animate-pulse rounded-2xl border border-[#E6EAEF] bg-white" />
              <div className="grid grid-cols-2 gap-2.5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-[82px] animate-pulse rounded-2xl border border-[#E6EAEF] bg-white"
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* Featured Distance Card */}
              <div className="rounded-2xl border border-[#E6EAEF] bg-white p-4 shadow-[0_6px_20px_rgba(28,28,30,0.05)]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#37BD6B]/12">
                      <span
                        aria-hidden="true"
                        className="h-3.5 w-3.5 bg-[#37BD6B]"
                        style={{
                          mask: "url('/figma/latest/ccf366c63c7ee42b.svg') center / contain no-repeat",
                          WebkitMask: "url('/figma/latest/ccf366c63c7ee42b.svg') center / contain no-repeat",
                        }}
                      />
                    </span>
                    <span className="text-xs font-semibold text-[#768190]">
                      {isEn ? "Distance" : "Jarak"}
                    </span>
                  </div>
                  <span className="rounded-full bg-[#37BD6B]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#248A4D]">
                    {isEn ? "Today" : "Hari Ini"}
                  </span>
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-[32px] font-bold leading-none tracking-tight tabular-nums text-[#1C1C1E]">
                    {distFormatted.value}
                  </span>
                  <span className="text-sm font-bold text-[#37BD6B]">
                    {distFormatted.unitLabel}
                  </span>
                </div>
              </div>

              {/* 2x2 Bento Mini-Metrics */}
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { label: isEn ? "Time" : "Waktu", value: formatDuration(dailySummary.totalDurS), unit: "", icon: "54ba612519cb0f8a" },
                  { label: isEn ? "Total Trips" : "Total Perjalanan", value: String(dailySummary.tripCount), unit: "", icon: "78b5e85fa7c540c1" },
                  { label: isEn ? "Avg Speed" : "Kecepatan Rata-rata", value: avgFormatted.value, unit: avgFormatted.unitLabel, icon: "61bc22b254ef40f2" },
                  { label: isEn ? "Max Speed" : "Kecepatan Maks", value: maxFormatted.value, unit: maxFormatted.unitLabel, icon: "fc1ab02c5ea45ca0" },
                ].map((stat) => (
                  <div
                    key={stat.icon}
                    className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#E6EAEF] bg-white p-3.5 shadow-[0_2px_10px_rgba(28,28,30,0.03)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate text-[11px] font-semibold text-[#768190]">
                        {stat.label}
                      </span>
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#37BD6B]/12">
                        <span
                          aria-hidden="true"
                          className="h-[13px] w-[13px] bg-[#37BD6B]"
                          style={{
                            mask: `url('/figma/latest/${stat.icon}.svg') center / contain no-repeat`,
                            WebkitMask: `url('/figma/latest/${stat.icon}.svg') center / contain no-repeat`,
                          }}
                        />
                      </span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-baseline gap-x-1">
                      <span className="text-[19px] font-bold leading-none tabular-nums text-[#1C1C1E]">
                        {stat.value}
                      </span>
                      {stat.unit && (
                        <span className="text-[11px] font-bold text-[#37BD6B]">
                          {stat.unit}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="section-title text-[#768190]">MENU</h2>
          {(() => {
            const menuItems = [
              {
                href: "/spark",
                label: "Spark",
                subtitle: isEn ? "Scooter parking spots nearby" : "Lokasi parkir skuter terdekat",
                icon: "45cac4c5774e750d",
              },
              ...(isAdmin
                ? [
                    {
                      href: "/scolist",
                      label: "Scolist",
                      subtitle: isEn ? "Manage scooter catalog" : "Kelola katalog skuter",
                      icon: "scolist",
                    },
                    {
                      href: "/approval",
                      label: isEn ? "Approval" : "Persetujuan",
                      subtitle: isEn ? "Review submissions" : "Tinjau pengajuan",
                      icon: "approval",
                    },
                  ]
                : []),
            ];

            if (menuItems.length === 1) {
              const item = menuItems[0];
              return (
                <Link
                  href={item.href}
                  prefetch
                  onPointerEnter={preloadSpark}
                  onFocus={preloadSpark}
                  onTouchStart={preloadSpark}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#E6EAEF] bg-white p-3.5 shadow-[0_2px_10px_rgba(28,28,30,0.03)] transition-transform active:scale-[0.99]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#37BD6B]/12">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/figma/latest/${item.icon}.svg`} alt="" width="22" height="22" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1C1C1E]">{item.label}</p>
                      <p className="truncate text-[11px] text-[#768190]">{item.subtitle}</p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#929AA5]" />
                </Link>
              );
            }

            return (
              <div className="grid grid-cols-3 gap-2.5">
                {menuItems.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={item.href === "/spark" || item.href === "/scolist"}
                    onPointerEnter={item.href === "/spark" ? preloadSpark : undefined}
                    onFocus={item.href === "/spark" ? preloadSpark : undefined}
                    onTouchStart={item.href === "/spark" ? preloadSpark : undefined}
                    className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#E6EAEF] bg-white px-2.5 py-3.5 text-center shadow-[0_2px_10px_rgba(28,28,30,0.03)] transition-transform active:scale-[0.98]"
                  >
                    <span className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-[#37BD6B]/12">
                      {item.icon === "approval" ? (
                        <CheckCheck className="h-[22px] w-[22px] text-[#37BD6B]" />
                      ) : item.icon === "scolist" ? (
                        <Bike className="h-[22px] w-[22px] text-[#37BD6B]" />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={`/figma/latest/${item.icon}.svg`} alt="" width="22" height="22" />
                      )}
                      {item.icon === "approval" && pendingApprovalCount > 0 && (
                        <span
                          aria-label={`${pendingApprovalCount} pending approvals`}
                          className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-white bg-[#FF3B30] px-1 text-[9px] font-bold leading-none text-white"
                        >
                          {pendingApprovalCount > 9 ? "9+" : pendingApprovalCount}
                        </span>
                      )}
                    </span>
                    <span className="text-xs font-bold leading-tight text-[#1C1C1E]">
                      {item.label}
                    </span>
                  </Link>
                ))}
              </div>
            );
          })()}
        </section>

        {/* Skuterran Leaderboard Banner (below MENU) */}
        <LeaderboardBanner isEn={isEn} />

        {/* 6. Drive Today */}
        <section className="space-y-3">
          <h2 className="section-title text-[#768190]">
            {isEn ? "Today" : "Hari Ini"} ({todayTrips.length})
          </h2>

          {todayTrips.length === 0 ? (
            <div className="flex min-h-[124px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#E6EAEF] bg-white p-5 text-center shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
              <p className="text-sm font-bold text-[#1C1C1E]">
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
                    title={
                      trip.trip_type === "route"
                        ? trip.destination_name || "Route"
                        : "Free Drive"
                    }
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
