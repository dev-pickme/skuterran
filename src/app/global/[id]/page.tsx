"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  Clock,
  Loader2,
  Route as RouteIcon,
  User,
  UserCheck,
  UserPlus,
  Share2,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useToast } from "@/components/ui/Toast";
import { formatDistance, formatDuration, formatSpeed } from "@/lib/geo";
import { getScooterById } from "@/data/scooters";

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

interface FollowUser {
  id: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  is_following: boolean;
}

type ProfileTab = "trips" | "followers" | "following";

export default function FriendProfilePage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const backHref = searchParams.get("from") === "search" ? "/search" : "/global";
  const { settings } = useUserSettings();
  const { showToast } = useToast();
  const isEn = settings.language === "en";

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [rider, setRider] = useState<RiderProfile | null>(null);
  const [trips, setTrips] = useState<RiderTrip[]>([]);
  const [followers, setFollowers] = useState<FollowUser[]>([]);
  const [following, setFollowing] = useState<FollowUser[]>([]);
  const [activeTab, setActiveTab] = useState<ProfileTab>("trips");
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
      const [tripsRes, followersRes, followingRes] = await Promise.all([
        supabase.rpc("get_rider_trips", { target_user_id: params.id }),
        supabase.rpc("get_rider_follows", { target_user_id: params.id, kind: "followers" }),
        supabase.rpc("get_rider_follows", { target_user_id: params.id, kind: "following" }),
      ]);
      if (tripsRes.data) setTrips(tripsRes.data as RiderTrip[]);
      if (followersRes.data) setFollowers(followersRes.data as FollowUser[]);
      if (followingRes.data) setFollowing(followingRes.data as FollowUser[]);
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
          <div className="h-24 animate-pulse rounded-2xl bg-[#15191F]" />
          <div className="grid grid-cols-3 gap-2.5">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-20 animate-pulse rounded-2xl bg-[#15191F]"
              />
            ))}
          </div>
          <div className="h-48 animate-pulse rounded-2xl bg-[#15191F]" />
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
          <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-8 text-center text-sm text-[#929AA5]">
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
  const avgFmt = formatSpeed(Number(rider.total_duration_seconds) > 0 ? Number(rider.total_distance_m) / Number(rider.total_duration_seconds) * 3.6 : 0, settings.speed_unit);
  const activeScooter = getScooterById(rider.scooter_id);
  const isMe = currentUserId === rider.id;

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
    <AppShell hideMobileNav>
      <div className="space-y-5">
        <div className="relative flex min-h-12 items-center justify-center px-12">
          <Link href={backHref} aria-label={isEn ? "Back" : "Kembali"} className="absolute left-0 flex h-11 w-11 items-center justify-center text-[#929AA5] hover:text-[#B8F36B]"><ArrowLeft className="h-5 w-5" /></Link>
          <h1 className="truncate text-xl font-bold text-[#F5F7FA]">@{rider.username}</h1>
          <button type="button" onClick={() => void handleShareProfile()} aria-label={isEn ? "Share profile" : "Bagikan profil"} className="absolute right-0 flex h-11 w-11 items-center justify-center text-[#929AA5] hover:text-[#B8F36B]"><Share2 className="h-5 w-5" /></button>
        </div>

        <div className="flex items-center gap-3 py-5 sm:gap-6">
            {rider.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={rider.avatar_url}
                alt={rider.username}
                className="h-20 w-20 shrink-0 rounded-full border-2 border-[#B8F36B] object-cover sm:h-24 sm:w-24"
              />
            ) : (
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-2 border-[#B8F36B] bg-[#1C222B] text-[#B8F36B] sm:h-24 sm:w-24">
                <User className="h-7 w-7" />
              </div>
            )}

            <div className="min-w-0 flex-1">
              <h2 className="truncate text-base font-bold text-[#F5F7FA] sm:text-lg">
                {rider.username}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#929AA5] sm:gap-x-4 sm:text-sm">
                <span><strong className="font-bold tabular-nums text-[#F5F7FA]">{rider.total_trips}</strong> {isEn ? "Total Trips" : "Total Perjalanan"}</span>
                <button type="button" onClick={() => setActiveTab("followers")} className="hover:text-[#B8F36B]"><strong className="font-bold tabular-nums text-[#F5F7FA]">{rider.followers_count}</strong> {isEn ? "Followers" : "Pengikut"}</button>
                <button type="button" onClick={() => setActiveTab("following")} className="hover:text-[#B8F36B]"><strong className="font-bold tabular-nums text-[#F5F7FA]">{rider.following_count}</strong> {isEn ? "Following" : "Mengikuti"}</button>
              </div>
            </div>
        </div>

        {!isMe && <button type="button" disabled={toggling} onClick={() => void handleToggleFollow()} className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border text-sm font-semibold disabled:opacity-50 ${rider.is_following ? "border-[#282E38] bg-[#1C222B] text-[#F5F7FA]" : "border-[#B8F36B] bg-[#B8F36B] text-[#0B0D10]"}`}>
          {toggling ? <Loader2 className="h-4 w-4 animate-spin" /> : rider.is_following ? <UserCheck className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
          {rider.is_following ? (isEn ? "Following" : "Mengikuti") : (isEn ? "Follow" : "Ikuti")}
        </button>}

        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#929AA5]">{isEn ? "Total Stats" : "Statistik Total"}</h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <StatCard
            label={isEn ? "Distance" : "Total Jarak"}
            value={distFmt.value}
            unit={distFmt.unitLabel}
            icon={<RouteIcon className="h-3.5 w-3.5" />}
          />
          <StatCard
            label={isEn ? "Trips" : "Perjalanan"}
            value={rider.total_trips}
            icon={<Activity className="h-3.5 w-3.5" />}
          />
          <StatCard
            label={isEn ? "Time" : "Waktu"}
            value={formatDuration(Number(rider.total_duration_seconds) || 0)}
            icon={<Clock className="h-3.5 w-3.5" />}
          />
          <StatCard label={isEn ? "Avg Speed" : "Rata-rata"} value={avgFmt.value} unit={avgFmt.unitLabel} icon={<Zap className="h-3.5 w-3.5" />} />
        </div>
        </section>

        {/* Scooter Badge */}
        {activeScooter && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#282E38] bg-[#15191F] p-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1C222B] text-[#B8F36B]">
                <Zap className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-[#929AA5]">
                  {activeScooter.brand}
                </p>
                <p className="truncate text-xs font-bold text-[#F5F7FA]">
                  {activeScooter.model}
                </p>
              </div>
            </div>
            {activeScooter.isCustom && (
              <span className="rounded-md bg-[#B8F36B] px-2 py-0.5 text-[10px] font-bold uppercase text-[#0B0D10]">
                Custom
              </span>
            )}
          </div>
        )}

        {/* Tabs: Track Record / Followers / Following */}
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[#282E38] bg-[#15191F] p-1.5">
          {(
            [
              {
                key: "trips" as const,
                label: isEn ? `Trips (${trips.length})` : `Jejak (${trips.length})`,
              },
              {
                key: "followers" as const,
                label: isEn
                  ? `Followers (${rider.followers_count})`
                  : `Pengikut (${rider.followers_count})`,
              },
              {
                key: "following" as const,
                label: isEn
                  ? `Following (${rider.following_count})`
                  : `Mengikuti (${rider.following_count})`,
              },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`rounded-xl px-2 py-2 text-xs font-bold transition-colors ${
                activeTab === t.key
                  ? "bg-[#B8F36B] text-[#0B0D10]"
                  : "text-[#929AA5] hover:text-[#F5F7FA]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        {detailsLoading ? (
          <div className="h-20 animate-pulse rounded-2xl border border-[#282E38] bg-[#15191F]" />
        ) : (
        <>
        {activeTab === "trips" && (
          <div className="space-y-2">
            {trips.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#282E38] bg-[#15191F]/60 p-6 text-center text-xs text-[#929AA5]">
                {isEn ? "No completed trips yet." : "Belum ada perjalanan selesai."}
              </div>
            ) : (
              trips.map((trip) => {
                const d = formatDistance(
                  trip.total_distance_m,
                  settings.distance_unit
                );
                const avg = formatSpeed(
                  trip.average_speed_kmh,
                  settings.speed_unit
                );
                const max = formatSpeed(
                  trip.max_speed_kmh,
                  settings.speed_unit
                );
                const title =
                  trip.trip_type === "route" && trip.destination_name
                    ? trip.destination_name
                    : "Free Drive";
                return (
                  <div
                    key={trip.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[#282E38] bg-[#15191F] p-3.5"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate text-sm font-bold text-[#F5F7FA]">
                        {title}
                      </p>
                      <p className="text-[11px] text-[#929AA5]">
                        {new Date(trip.start_time).toLocaleDateString(
                          isEn ? "en-US" : "id-ID",
                          {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          }
                        )}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-bold tabular-nums text-[#B8F36B]">
                        {d.value} {d.unitLabel}
                      </p>
                      <p className="text-[11px] tabular-nums text-[#929AA5]">
                        {formatDuration(trip.total_duration_seconds)} • Avg{" "}
                        {avg.value} • Max {max.value}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {(activeTab === "followers" || activeTab === "following") && (
          <div className="space-y-2">
            {(activeTab === "followers" ? followers : following).length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#282E38] bg-[#15191F]/60 p-6 text-center text-xs text-[#929AA5]">
                {activeTab === "followers"
                  ? isEn
                    ? "No followers yet."
                    : "Belum ada pengikut."
                  : isEn
                    ? "Not following anyone yet."
                    : "Belum mengikuti siapa pun."}
              </div>
            ) : (
              (activeTab === "followers" ? followers : following).map((u) => (
                <Link
                  key={u.id}
                  href={`/global/${u.id}`}
                  className="flex items-center gap-3 rounded-2xl border border-[#282E38] bg-[#15191F] p-3 transition-colors hover:border-[#B8F36B]/40"
                >
                  {u.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={u.avatar_url}
                      alt={u.username}
                      className="h-10 w-10 shrink-0 rounded-full border border-[#B8F36B]/40 object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#282E38] bg-[#1C222B] text-[#B8F36B]">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-[#F5F7FA]">
                      @{u.username}
                    </p>
                    {u.full_name && (
                      <p className="truncate text-xs text-[#929AA5]">
                        {u.full_name}
                      </p>
                    )}
                  </div>
                </Link>
              ))
            )}
          </div>
        )}
        </>
        )}
      </div>
    </AppShell>
  );
}
