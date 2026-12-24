"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  Award,
  BarChart3,
  Grid3X3,
  Loader2,
  User,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useToast } from "@/components/ui/Toast";
import { useUserPresence } from "@/components/presence/UserPresenceProvider";
import { getScooterById } from "@/data/scooters";
import { StoryViewerModal } from "@/components/explore/StoryViewerModal";
import { ProfileStatsGrid } from "@/components/profile/ProfileStatsGrid";
import { getAchievements } from "@/lib/achievements";
import { fetchUserWeekRank } from "@/lib/eco-stats";
import {
  getPostImages,
  loadUserActiveStoryGroup,
  type ExploreStoryCommentItem,
  type ExploreStoryGroup,
  type ExploreStoryItem,
} from "@/lib/explore-media";
import {
  calculateAverageSpeedKmh,
  formatDistance,
  formatDuration,
  formatSpeed,
} from "@/lib/geo";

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

interface RiderPost {
  id: string;
  image_url: string;
  image_urls?: string[] | null;
  caption: string;
}

export default function FriendProfilePage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const from = searchParams.get("from");
  const searchQuery = searchParams.get("q");
  const backHref =
    from === "search"
      ? searchQuery
        ? `/search?q=${encodeURIComponent(searchQuery)}`
        : "/search"
      : from === "notifications"
      ? "/explore/notifications"
      : from === "account"
      ? "/akun"
      : from === "global"
      ? "/search"
      : "/explore";
  const { settings } = useUserSettings();
  const { showToast } = useToast();
  const { isUserOnline } = useUserPresence();

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [rider, setRider] = useState<RiderProfile | null>(null);
  const [trips, setTrips] = useState<RiderTrip[]>([]);
  const [posts, setPosts] = useState<RiderPost[]>([]);
  const [activeTab, setActiveTab] = useState<
    "posts" | "stats" | "achievements" | "scooter"
  >("posts");
  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toggling, setToggling] = useState(false);
  const [weekRank, setWeekRank] = useState<number | null>(null);
  const [riderStoryGroup, setRiderStoryGroup] =
    useState<ExploreStoryGroup | null>(null);
  const [showStoryViewer, setShowStoryViewer] = useState(false);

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

      const viewerId = session?.user.id ?? null;
      const [tripsRes, postsRes, computedWeekRank, activeStoryGroup] = await Promise.all([
        supabase.rpc("get_rider_trips", { target_user_id: params.id }),
        supabase
          .from("explore_posts")
          .select("id, image_url, image_urls, caption")
          .eq("user_id", params.id)
          .order("created_at", { ascending: false })
          .limit(60),
        fetchUserWeekRank(supabase, params.id),
        loadUserActiveStoryGroup(supabase, params.id, viewerId),
      ]);
      setWeekRank(computedWeekRank);
      setRiderStoryGroup(activeStoryGroup);
      if (tripsRes.data) setTrips(tripsRes.data as RiderTrip[]);
      if (postsRes.data) setPosts(postsRes.data as RiderPost[]);
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "Failed to load rider profile."
      );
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
        showToast(`Unfollowed @${rider.username}`, "info");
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
        showToast(`Following @${rider.username}`, "success");
      }
    } finally {
      setToggling(false);
    }
  };

  if (loading) {
    return (
      <AppShell hideMobileNav>
        <div className="space-y-4">
          <div className="h-24 animate-pulse rounded-2xl border border-[#E6EAEF] bg-white" />
          <div className="grid grid-cols-3 gap-2.5">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-20 animate-pulse rounded-2xl border border-[#E6EAEF] bg-white"
              />
            ))}
          </div>
          <div className="h-48 animate-pulse rounded-2xl border border-[#E6EAEF] bg-white" />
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
            backLabel="Back"
            title="Rider Profile"
          />
          <div className="rounded-2xl border border-[#E6EAEF] bg-white p-8 text-center text-sm text-[#768190] shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
            {loadError || "Rider profile not found."}
          </div>
        </div>
      </AppShell>
    );
  }

  const totalDistM = Number(rider.total_distance_m) || 0;
  const totalDurS = Number(rider.total_duration_seconds) || 0;
  const distFmt = formatDistance(totalDistM, settings.distance_unit);
  const maxSpeedKmh = trips.reduce(
    (max, trip) => Math.max(max, Number(trip.max_speed_kmh) || 0),
    0
  );
  const calculatedAverageKmh = calculateAverageSpeedKmh(totalDistM, totalDurS);
  const effectiveAverageKmh =
    maxSpeedKmh > 0 ? Math.min(calculatedAverageKmh, maxSpeedKmh) : calculatedAverageKmh;
  const isMe = currentUserId === rider.id;
  const isOnline = isUserOnline(rider.id);
  const activeScooter = getScooterById(rider.scooter_id);
  const achievements = getAchievements({
    totalDistM,
    totalDurS,
    tripCount: Number(rider.total_trips) || 0,
    maxSpeedKmh,
    isEn: true,
  });
  const unlockedCount = achievements.filter((a) => a.unlocked).length;

  return (
    <AppShell fullBleed hideMobileNav>
      <main className="page-container pb-12 pt-[calc(env(safe-area-inset-top)+24px)]">
        {/* Top Header */}
        <header className="page-header-surface grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-2">
          <Link
            href={backHref}
            aria-label="Back"
            className="flex h-11 w-11 items-center justify-center"
          >
            <img src="/figma/user-profile-back.svg" alt="" width="44" height="44" />
          </Link>
          <h1 className="flex min-w-0 items-center justify-center gap-1.5 page-title text-[#1C1C1E]">
            <span className="truncate">@{rider.username}</span>
            <span
              aria-label={isOnline ? "Online" : "Offline"}
              title={isOnline ? "Online" : "Offline"}
              className={`h-2 w-2 shrink-0 rounded-full ${
                isOnline ? "bg-[#37BD6B]" : "bg-[#68707C]"
              }`}
            />
          </h1>
          <div aria-hidden="true" />
        </header>

        {/* Instagram-style Profile Hero: Avatar Left + Posts / Followers / Following Right */}
        <section className="mt-4 space-y-3">
          <div className="flex items-center gap-5">
            {riderStoryGroup && riderStoryGroup.stories.length > 0 ? (
              <button
                type="button"
                onClick={() => setShowStoryViewer(true)}
                aria-label={`View @${rider.username}'s story`}
                className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-[#37BD6B] to-[#B6FF29] p-[2.5px]"
              >
                <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 border-[#F3F5F7] bg-[#E7EAEE]">
                  {rider.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={rider.avatar_url}
                      alt={rider.username}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <User className="h-8 w-8 text-[#37BD6B]" />
                  )}
                </div>
              </button>
            ) : rider.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={rider.avatar_url}
                alt={rider.username}
                className="h-20 w-20 shrink-0 rounded-full border border-[#E0E5E9] object-cover"
              />
            ) : (
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full border border-[#E0E5E9] bg-[#E7EAEE] text-[#37BD6B]">
                <User className="h-8 w-8" />
              </div>
            )}

            <div className="grid flex-1 grid-cols-3 text-center">
              <button
                type="button"
                onClick={() => setActiveTab("posts")}
                className="py-1"
              >
                <p className="text-base font-bold tabular-nums text-[#1C1C1E]">
                  {posts.length}
                </p>
                <p className="text-xs text-[#768190]">Posts</p>
              </button>
              <div className="py-1">
                <p className="text-base font-bold tabular-nums text-[#1C1C1E]">
                  {rider.followers_count}
                </p>
                <p className="text-xs text-[#768190]">Followers</p>
              </div>
              <div className="py-1">
                <p className="text-base font-bold tabular-nums text-[#1C1C1E]">
                  {rider.following_count}
                </p>
                <p className="text-xs text-[#768190]">Following</p>
              </div>
            </div>
          </div>

          <div className="space-y-0.5">
            <h2 className="truncate text-sm font-bold text-[#1C1C1E]">
              {rider.full_name?.trim() || rider.username}
            </h2>
            <p className="text-xs text-[#768190]">
              {rider.total_trips}{" "}
              {Number(rider.total_trips) === 1 ? "trip" : "trips"} •{" "}
              {distFmt.value} {distFmt.unitLabel}
            </p>
          </div>

          {!isMe && (
            <button
              type="button"
              disabled={toggling}
              onClick={() => void handleToggleFollow()}
              className={`flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors disabled:opacity-50 ${
                rider.is_following
                  ? "border-[#E0E5E9] bg-[#E0E5E9] text-[#1C1C1E]"
                  : "border-[#37BD6B] bg-[#37BD6B] text-white"
              }`}
            >
              {toggling && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{rider.is_following ? "Following" : "Follow"}</span>
            </button>
          )}
        </section>

        {/* Icon-only Tab Bar: Posting, Stats, Achievement, Scooter */}
        <div
          role="tablist"
          aria-label="Rider sections"
          className="mt-5 grid grid-cols-4 border-y border-[#E6EAEF] bg-white/70"
        >
          {(
            [
              { id: "posts" as const, label: "Posting", Icon: Grid3X3 },
              { id: "stats" as const, label: "Stats", Icon: BarChart3 },
              {
                id: "achievements" as const,
                label: "Achievements",
                Icon: Award,
              },
              { id: "scooter" as const, label: "Scooter", Icon: Zap },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={label}
                title={label}
                onClick={() => setActiveTab(id)}
                className={`flex h-12 items-center justify-center border-b-2 transition-colors ${
                  active
                    ? "border-[#37BD6B] bg-[#37BD6B]/[0.06] text-[#37BD6B]"
                    : "border-transparent text-[#768190] hover:text-[#1C1C1E]"
                }`}
              >
                <Icon className="h-5 w-5" />
              </button>
            );
          })}
        </div>

        {/* Tab 1: Posting Grid */}
        {activeTab === "posts" && (
          <section className="mt-3">
            {posts.length > 0 ? (
              <div className="grid grid-cols-3 gap-1">
                {posts.map((post) => {
                  const imgs = getPostImages(post);
                  const thumb = imgs[0] || post.image_url;
                  return (
                    <Link
                      key={post.id}
                      href={`/explore#post-${post.id}`}
                      className="aspect-square overflow-hidden bg-[#E7EAEE]"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={thumb}
                        alt={post.caption || "Post"}
                        className="h-full w-full object-cover"
                      />
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[#E6EAEF] bg-white p-8 text-center shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[#37BD6B]/12 text-[#37BD6B]">
                  <Grid3X3 className="h-5 w-5" />
                </div>
                <p className="mt-2.5 text-sm font-bold text-[#1C1C1E]">
                  No posts yet
                </p>
                <p className="mt-1 text-xs text-[#768190]">
                  This rider has not shared any posts yet.
                </p>
              </div>
            )}
          </section>
        )}

        {/* Tab 2: Stats & Activity */}
        {activeTab === "stats" && (
          <div className="mt-4 space-y-6">
            <section>
              <ProfileStatsGrid
                totalDistM={totalDistM}
                totalDurS={totalDurS}
                avgSpeedKmh={effectiveAverageKmh}
                maxSpeedKmh={maxSpeedKmh}
                weekRank={weekRank}
                distanceUnit={settings.distance_unit}
                speedUnit={settings.speed_unit}
              />
            </section>

            <section className="space-y-3">
              <h2 className="section-title text-[#768190]">Activity</h2>
              {detailsLoading ? (
                <div className="h-20 animate-pulse rounded-2xl border border-[#E6EAEF] bg-white" />
              ) : trips.length === 0 ? (
                <div className="rounded-2xl border border-[#E6EAEF] bg-white p-3.5 text-xs text-[#768190] shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
                  No completed trips yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {trips.map((trip) => {
                    const distance = formatDistance(
                      trip.total_distance_m,
                      settings.distance_unit
                    );
                    const tripMaxKmh = Number(trip.max_speed_kmh) || 0;
                    const tripAvgKmh = Number(trip.average_speed_kmh) || 0;
                    const avg = formatSpeed(
                      tripMaxKmh > 0
                        ? Math.min(tripAvgKmh, tripMaxKmh)
                        : tripAvgKmh,
                      settings.speed_unit
                    );
                    const max = formatSpeed(tripMaxKmh, settings.speed_unit);
                    const date = new Date(trip.start_time);
                    const title =
                      trip.trip_type === "route" && trip.destination_name
                        ? trip.destination_name
                        : "Free Drive";
                    return (
                      <article
                        key={trip.id}
                        className="rounded-2xl border border-[#E6EAEF] bg-white p-3.5 shadow-[0_2px_10px_rgba(28,28,30,0.03)]"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-2">
                            <p className="text-xs leading-4 text-[#1C1C1E]/70">
                              {date.toLocaleString("en-US", {
                                month: "short",
                                day: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                                hour12: true,
                              })}
                            </p>
                            <p className="truncate text-sm font-bold leading-5 text-[#1C1C1E]">
                              {title}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="whitespace-nowrap text-base font-bold leading-5 text-[#1C1C1E]">
                              {distance.value}{" "}
                              <span className="text-xs text-[#37BD6B]">
                                {distance.unitLabel}
                              </span>
                            </p>
                          </div>
                        </div>
                        <p className="mt-1 flex flex-wrap gap-x-1 text-xs leading-4 text-[#1C1C1E]/70">
                          <span>
                            Avg {avg.value} {avg.unitLabel}
                          </span>
                          <span>
                            - Max {max.value} {max.unitLabel}
                          </span>
                        </p>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* Tab 3: Achievements */}
        {activeTab === "achievements" && (
          <section className="mt-4 space-y-3">
            <div className="flex items-center gap-2">
              <h2 className="section-title text-[#768190]">Achievements</h2>
              <span className="text-xs font-semibold text-[#768190]">
                ({unlockedCount}/{achievements.length})
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {achievements.map((ach) => (
                <div
                  key={ach.id}
                  className={`flex min-h-[100px] min-w-0 flex-col items-start gap-2 rounded-xl border p-3 ${
                    ach.unlocked
                      ? "border-[#37BD6B] bg-[#E8F5ED]"
                      : "border-[#E0E5E9] bg-[#FAFAFA] opacity-60"
                  }`}
                >
                  <img
                    src={
                      ach.unlocked
                        ? "/figma/achievement.svg"
                        : "/figma/achievement-disabled.svg"
                    }
                    alt=""
                    width="24"
                    height="24"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold leading-4 text-[#1C1C1E]">
                      {ach.title}
                    </p>
                    <p className="text-xs leading-4 text-[#768190]">
                      {ach.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Tab 4: Scooter */}
        {activeTab === "scooter" && (
          <section className="mt-4 space-y-3">
            {activeScooter ? (
              <div className="rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] p-3.5">
                {activeScooter.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={activeScooter.imageUrl}
                    alt={activeScooter.model}
                    className="mb-3 h-28 w-full rounded-xl bg-[#F3F5F7] object-contain"
                  />
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-[#37BD6B]/15 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-[#37BD6B]">
                      {activeScooter.brand}
                    </span>
                    {activeScooter.isCustom && (
                      <span className="rounded-md bg-[#37BD6B] px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-white">
                        Custom
                      </span>
                    )}
                    <span className="text-xs text-[#768190]">
                      {activeScooter.category}
                    </span>
                  </div>
                  <h3 className="mt-1 text-base font-bold leading-5 text-[#1C1C1E]">
                    {activeScooter.model}
                  </h3>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] p-3">
                    <p className="flex items-center gap-1 text-xs text-[#768190]">
                      <img src="/figma/stat-avg.svg" alt="" width="12" height="12" />
                      Speed
                    </p>
                    <p className="mt-0.5 text-xs font-bold text-[#1C1C1E]">
                      {activeScooter.maxSpeedKmh} km/h
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] p-3">
                    <p className="flex items-center gap-1 text-xs text-[#768190]">
                      <img src="/figma/scooter-range.svg" alt="" width="12" height="12" />
                      Range
                    </p>
                    <p className="mt-0.5 text-xs font-bold text-[#1C1C1E]">
                      {activeScooter.rangeKm} km
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] p-3">
                    <p className="flex items-center gap-1 text-xs text-[#768190]">
                      <img src="/figma/scooter-weight.svg" alt="" width="12" height="12" />
                      Weight
                    </p>
                    <p className="mt-0.5 text-xs font-bold text-[#1C1C1E]">
                      {activeScooter.weightKg} kg
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] p-3">
                    <p className="flex items-center gap-1 text-xs text-[#768190]">
                      <img src="/figma/scooter-motor.svg" alt="" width="12" height="12" />
                      Motor
                    </p>
                    <p className="mt-0.5 text-xs font-semibold leading-4 text-[#1C1C1E]">
                      {activeScooter.motorPower}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] p-3">
                    <p className="flex items-center gap-1 text-xs text-[#768190]">
                      <img src="/figma/scooter-battery.svg" alt="" width="12" height="12" />
                      Battery
                    </p>
                    <p className="mt-0.5 text-xs font-semibold leading-4 text-[#1C1C1E]">
                      {activeScooter.battery}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] p-4 text-center text-xs text-[#768190]">
                No scooter selected yet.
              </div>
            )}
          </section>
        )}
      </main>

      {showStoryViewer && riderStoryGroup && (
        <StoryViewerModal
          key={riderStoryGroup.user_id}
          groups={[riderStoryGroup]}
          initialGroupIndex={0}
          currentUserId={currentUserId}
          onToggleLike={async (story: ExploreStoryItem) => {
            if (!currentUserId) return;
            const supabase = createClient();
            const nextLiked = !story.liked_by_me;
            setRiderStoryGroup((prev) =>
              prev
                ? {
                    ...prev,
                    stories: prev.stories.map((s) =>
                      s.id === story.id
                        ? {
                            ...s,
                            liked_by_me: nextLiked,
                            likes_count: Math.max(
                              0,
                              s.likes_count + (nextLiked ? 1 : -1)
                            ),
                          }
                        : s
                    ),
                  }
                : null
            );
            if (nextLiked) {
              await supabase
                .from("explore_story_likes")
                .insert({ story_id: story.id, user_id: currentUserId });
            } else {
              await supabase
                .from("explore_story_likes")
                .delete()
                .eq("story_id", story.id)
                .eq("user_id", currentUserId);
            }
          }}
          onAddComment={async (storyId: string, body: string) => {
            if (!currentUserId) return false;
            const supabase = createClient();
            const { data: myProf } = await supabase
              .from("profiles")
              .select("username, avatar_url")
              .eq("id", currentUserId)
              .maybeSingle();
            const { data, error } = await supabase
              .from("explore_story_comments")
              .insert({
                story_id: storyId,
                user_id: currentUserId,
                username: myProf?.username || "Rider",
                avatar_url: myProf?.avatar_url || null,
                body,
              })
              .select("*")
              .single();
            if (error || !data) return false;
            const created = data as ExploreStoryCommentItem;
            setRiderStoryGroup((prev) =>
              prev
                ? {
                    ...prev,
                    stories: prev.stories.map((s) =>
                      s.id === storyId
                        ? { ...s, comments: [...s.comments, created] }
                        : s
                    ),
                  }
                : null
            );
            return true;
          }}
          onDeleteStory={async (storyId: string) => {
            if (!currentUserId) return;
            const { error } = await createClient()
              .from("explore_stories")
              .delete()
              .eq("id", storyId)
              .eq("user_id", currentUserId);
            if (error) {
              showToast(error.message, "error");
              return;
            }
            setRiderStoryGroup((prev) => {
              if (!prev) return null;
              const remaining = prev.stories.filter((s) => s.id !== storyId);
              if (remaining.length === 0) {
                setShowStoryViewer(false);
                return null;
              }
              return { ...prev, stories: remaining };
            });
            showToast("Story deleted.", "success");
          }}
          onClose={() => setShowStoryViewer(false)}
        />
      )}
    </AppShell>
  );
}
