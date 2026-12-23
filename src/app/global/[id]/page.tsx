"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  Loader2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useToast } from "@/components/ui/Toast";
import { useUserPresence } from "@/components/presence/UserPresenceProvider";
import { calculateAverageSpeedKmh, formatDistance, formatDuration, formatSpeed } from "@/lib/geo";

interface RiderProfile {
  id: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  scooter_id: string | null;
  created_at: string;
  followers_count: number;
  following_count: number;
  total_trips: number;
  total_distance_m: number;
  total_duration_seconds: number;
  is_following: boolean;
}

interface RiderTrip {
  id: string;
  trip_type: "route" | "free_drive";
  destination_name: string | null;
  start_time: string;
  end_time: string | null;
  total_distance_m: number;
  total_duration_seconds: number;
  average_speed_kmh: number;
  max_speed_kmh: number;
}

export default function FriendProfilePage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const backHref = searchParams.get("from") === "search" ? "/search" : "/global";
  const { settings } = useUserSettings();
  const { showToast } = useToast();
  const { isUserOnline } = useUserPresence();
  const isEn = settings.language === "en";

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [rider, setRider] = useState<RiderProfile | null>(null);
  const [trips, setTrips] = useState<RiderTrip[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toggling, setToggling] = useState(false);

  const loadProfileData = useCallback(async () => {
    if (!isSupabaseConfigured() || !params?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const [{ data: { session } }, profRes] = await Promise.all([
        supabase.auth.getSession(),
        supabase.rpc("get_rider_profile", { target_user_id: params.id }),
      ]);
      setCurrentUserId(session?.user.id ?? null);
      if (profRes.error) setLoadError(profRes.error.message);
      const profRows = profRes.data as RiderProfile[] | null;
      if (profRows && profRows.length > 0) {
        setRider(profRows[0]);
      }
      setLoading(false);
      const tripsRes = await supabase.rpc("get_rider_trips", { target_user_id: params.id });
      if (tripsRes.data) setTrips(tripsRes.data as RiderTrip[]);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Gagal memuat profil rider.");
    } finally {
      setLoading(false);
      setDetailsLoading(false);
    }
  }, [params?.id]);

  useEffect(() => {
    void loadProfileData();
  }, [loadProfileData]);

  const handleToggleFollow = async () => {
    if (!rider || !currentUserId || currentUserId === rider.id) return;
    setToggling(true);
    try {
      const supabase = createClient();
      if (rider.is_following) {
        const { error } = await supabase
          .from("user_follows")
          .delete()
          .eq("follower_id", currentUserId)
          .eq("following_id", rider.id);
        if (error) {
          showToast(error.message, "error");
          return;
        }
        setRider((prev) =>
          prev
            ? {
                ...prev,
                is_following: false,
                followers_count: Math.max(0, Number(prev.followers_count) - 1),
              }
            : null
        );
        showToast(
          isEn
            ? `Unfollowed @${rider.username}`
            : `Berhenti mengikuti @${rider.username}`,
          "info"
        );
      } else {
        const { error } = await supabase.from("user_follows").insert({
          follower_id: currentUserId,
          following_id: rider.id,
        });
        if (error) {
          showToast(error.message, "error");
          return;
        }
        setRider((prev) =>
          prev
            ? {
                ...prev,
                is_following: true,
                followers_count: Number(prev.followers_count) + 1,
              }
            : null
        );
        showToast(
          isEn
            ? `Following @${rider.username}`
            : `Mengikuti @${rider.username}`,
          "success"
        );
      }
    } finally {
      setToggling(false);
    }
  };

  if (loading) {
    return (
      <AppShell hideMobileNav>
        <div className="space-y-4">
          <div className="h-24 animate-pulse rounded-2xl bg-[#FAFAFA]" />
          <div className="grid grid-cols-3 gap-2.5">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-20 animate-pulse rounded-2xl bg-[#FAFAFA]"
              />
            ))}
          </div>
          <div className="h-48 animate-pulse rounded-2xl bg-[#FAFAFA]" />
        </div>
      </AppShell>
    );
  }

  if (!rider) {
    return (
      <AppShell hideMobileNav>
        <div className="space-y-4">
          <PageHeader
            backHref={backHref}
            backLabel={isEn ? "Back" : "Kembali"}
            title={isEn ? "Rider Profile" : "Profil Rider"}
          />
          <div className="rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA] p-8 text-center text-sm text-[#768190]">
            {loadError || (isEn ? "Rider profile not found." : "Profil rider tidak ditemukan.")}
          </div>
        </div>
      </AppShell>
    );
  }

  const distFmt = formatDistance(
    Number(rider.total_distance_m) || 0,
    settings.distance_unit
  );
  const maxSpeedKmh = trips.reduce(
    (max, trip) => Math.max(max, Number(trip.max_speed_kmh) || 0),
    0
  );
  const calculatedAverageKmh = calculateAverageSpeedKmh(
    Number(rider.total_distance_m) || 0,
    Number(rider.total_duration_seconds) || 0
  );
  const avgFmt = formatSpeed(maxSpeedKmh > 0 ? Math.min(calculatedAverageKmh, maxSpeedKmh) : calculatedAverageKmh, settings.speed_unit);
  const maxFmt = formatSpeed(maxSpeedKmh, settings.speed_unit);
  const isMe = currentUserId === rider.id;
  const isOnline = isUserOnline(rider.id);

  const handleShareProfile = async () => {
    const url = `${window.location.origin}/global/${rider.id}`;
    try {
      if (navigator.share) await navigator.share({ title: `@${rider.username}`, url });
      else {
        await navigator.clipboard.writeText(url);
        showToast(isEn ? "Profile link copied." : "Tautan profil disalin.", "success");
      }
    } catch (error) {
      if (error instanceof Error && error.name !== "AbortError") showToast(isEn ? "Could not share profile." : "Gagal membagikan profil.", "error");
    }
  };

  return (
    <AppShell fullBleed hideMobileNav>
      <main className="page-container pb-12 pt-[calc(env(safe-area-inset-top)+24px)]">
        <header className="page-header-surface relative flex items-center justify-center">
          <Link href={backHref} aria-label={isEn ? "Back" : "Kembali"} className="absolute left-[var(--page-gutter)] flex h-11 w-11 items-center justify-center"><img src="/figma/user-profile-back.svg" alt="" width="44" height="44" /></Link>
          <h1 className="page-title truncate px-12 text-[#1C1C1E]">@{rider.username}</h1>
          <button type="button" onClick={() => void handleShareProfile()} aria-label={isEn ? "Share profile" : "Bagikan profil"} className="absolute right-[var(--page-gutter)] flex h-10 w-10 items-center justify-center"><img src="/figma/user-profile-share.svg" alt="" width="20" height="20" /></button>
        </header>

        <section className="mt-6 space-y-4">
          <div className="flex items-center gap-3.5">
            {rider.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={rider.avatar_url} alt={rider.username} className="h-[65px] w-[65px] shrink-0 rounded-full border border-[#37BD6B] object-cover" />
            ) : (
              <img src="/figma/user-profile-avatar.svg" alt="" width="65" height="65" className="shrink-0" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-1.5">
                <h2 className="truncate text-sm font-bold leading-5 text-[#1C1C1E]">{rider.username}</h2>
                <span aria-label={isOnline ? "Online" : "Offline"} title={isOnline ? "Online" : "Offline"} className={`h-2 w-2 shrink-0 rounded-full ${isOnline ? "bg-[#37BD6B]" : "bg-[#68707C]"}`} />
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-4 text-[#596273]">
                <span className="flex items-center gap-1"><strong className="text-xs text-[#1C1C1E]">{rider.total_trips}</strong>{isEn ? "Total Trips" : "Total Perjalanan"}</span>
                <span className="flex items-center gap-1"><strong className="text-xs text-[#1C1C1E]">{rider.followers_count}</strong>{isEn ? "Followers" : "Pengikut"}</span>
                <span className="flex items-center gap-1"><strong className="text-xs text-[#1C1C1E]">{rider.following_count}</strong>{isEn ? "Following" : "Mengikuti"}</span>
              </div>
            </div>
          </div>

          {!isMe && <button type="button" disabled={toggling} onClick={() => void handleToggleFollow()} className={`flex h-11 w-full items-center justify-center gap-1 rounded-lg border px-3 text-sm font-medium disabled:opacity-50 ${rider.is_following ? "border-[#E0E5E9] bg-[#E0E5E9] text-[#1C1C1E]" : "border-[#37BD6B] bg-[#37BD6B] font-semibold text-white"}`}>
            {toggling ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : <img src="/figma/user-profile-following.svg" alt="" width="18" height="18" />}
            {rider.is_following ? (isEn ? "Following" : "Mengikuti") : (isEn ? "Follow" : "Ikuti")}
          </button>}
        </section>

        <section className="mt-6">
          <h2 className="section-title mb-3 text-[#768190]">{isEn ? "Total Stats" : "Statistik Total"}</h2>
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: isEn ? "Distance" : "Jarak", value: distFmt.value, unit: distFmt.unitLabel, icon: "stat-distance" },
              { label: isEn ? "Avg Speed" : "Rata-rata", value: avgFmt.value, unit: avgFmt.unitLabel, icon: "stat-avg" },
              { label: isEn ? "Total Time" : "Total Waktu", value: formatDuration(Number(rider.total_duration_seconds) || 0), unit: "", icon: "stat-time" },
              { label: isEn ? "Max Speed" : "Kecepatan Maks", value: maxFmt.value, unit: maxFmt.unitLabel, icon: "stat-max" },
            ].map((stat) => (
              <div key={stat.icon} className="flex min-h-[78px] min-w-0 flex-col justify-between gap-2 rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] p-3">
                <div className="flex items-center justify-between gap-2 text-xs leading-4 text-[#1C1C1E]/70"><span>{stat.label}</span><img src={`/figma/${stat.icon}.svg`} alt="" width="12" height="12" /></div>
                <div className="flex min-w-0 flex-wrap items-baseline gap-x-1 gap-y-1 leading-none"><span className="text-lg font-bold tabular-nums text-[#1C1C1E]">{stat.value}</span>{stat.unit && <span className="text-xs text-[#37BD6B]/70">{stat.unit}</span>}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-6 space-y-3">
          <h2 className="section-title text-[#768190]">Activity</h2>
          {detailsLoading ? (
            <div className="h-20 animate-pulse rounded-xl border border-[#E0E5E9] bg-[#FAFAFA]" />
          ) : trips.length === 0 ? (
            <div className="rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] p-3 text-xs text-[#1C1C1E]/70">{isEn ? "No completed trips yet." : "Belum ada perjalanan selesai."}</div>
          ) : (
              <div className="space-y-3">
              {trips.map((trip) => {
                const distance = formatDistance(trip.total_distance_m, settings.distance_unit);
                const tripMaxKmh = Number(trip.max_speed_kmh) || 0;
                const tripAvgKmh = Number(trip.average_speed_kmh) || 0;
                const avg = formatSpeed(tripMaxKmh > 0 ? Math.min(tripAvgKmh, tripMaxKmh) : tripAvgKmh, settings.speed_unit);
                const max = formatSpeed(tripMaxKmh, settings.speed_unit);
                const date = new Date(trip.start_time);
                const title = trip.trip_type === "route" && trip.destination_name ? trip.destination_name : "Free Drive";
                return (
                  <article key={trip.id} className="rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] p-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-2">
                        <p className="text-xs leading-4 text-[#1C1C1E]/70">{date.toLocaleString(isEn ? "en-US" : "id-ID", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: true })}</p>
                        <p className="truncate text-sm font-bold leading-5 text-[#1C1C1E]">{title}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="whitespace-nowrap text-base font-bold leading-5 text-[#1C1C1E]">{distance.value} <span className="text-xs text-[#37BD6B]">{distance.unitLabel}</span></p>
                      </div>
                    </div>
                    <p className="mt-1 flex flex-wrap gap-x-1 text-xs leading-4 text-[#1C1C1E]/70"><span>Avg {avg.value} {avg.unitLabel}</span><span>- Max {max.value} {max.unitLabel}</span></p>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </AppShell>
  );
}
