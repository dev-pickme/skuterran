"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  User,
  Camera,
  Loader2,
  Menu,
  Zap,
  ChevronRight,
  Grid3X3,
  BarChart3,
  Award,
  Share2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { getScooterById } from "@/data/scooters";
import { useSelectedScooter } from "@/hooks/useSelectedScooter";
import { getAchievements } from "@/lib/achievements";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useUserSettings } from "@/hooks/useUserSettings";
import { AvatarCropModal } from "@/components/akun/AvatarCropModal";
import { StoryViewerModal } from "@/components/explore/StoryViewerModal";
import { ProfileStatsGrid } from "@/components/profile/ProfileStatsGrid";
import { ShareProfileStatsModal } from "@/components/profile/ShareProfileStatsModal";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { useToast } from "@/components/ui/Toast";
import { useUserPresence } from "@/components/presence/UserPresenceProvider";
import { fetchUserWeekRank } from "@/lib/eco-stats";
import {
  loadUserActiveStoryGroup,
  syncUserAvatarToSocialTables,
  type ExploreStoryCommentItem,
  type ExploreStoryGroup,
  type ExploreStoryItem,
} from "@/lib/explore-media";
import {
  calculateAverageSpeedKmh,
  formatDistance,
} from "@/lib/geo";
import type { Profile, Trip } from "@/types/database";

function AkunContent() {
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";
  const { showToast } = useToast();
  const { isUserOnline } = useUserPresence();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [email, setEmail] = useState<string>("");
  const [localUsername, setLocalUsername] = useState<string>("Rider Lokal");
  const [localFullName, setLocalFullName] = useState<string>("");
  const [localScooterId, setLocalScooterId] = useState<string | null>(null);
  const [localAvatarUrl, setLocalAvatarUrl] = useState<string | null>(null);
  const [authMetaUsername, setAuthMetaUsername] = useState<string>("");
  const [authMetaFullName, setAuthMetaFullName] = useState<string>("");
  const [authMetaAvatarUrl, setAuthMetaAvatarUrl] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [myPosts, setMyPosts] = useState<
    { id: string; image_url: string; caption: string }[]
  >([]);
  const [myStoryGroup, setMyStoryGroup] = useState<ExploreStoryGroup | null>(
    null
  );
  const [showStoryViewer, setShowStoryViewer] = useState(false);
  const [showShareStats, setShowShareStats] = useState(false);
  const [activeTab, setActiveTab] = useState<
    "posts" | "stats" | "achievements" | "scooter"
  >("posts");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [followCounts, setFollowCounts] = useState<{
    followers: number;
    following: number;
  }>({ followers: 0, following: 0 });
  const [weekRank, setWeekRank] = useState<number | null>(null);

  useEffect(() => {
    try {
      const savedScooter = localStorage.getItem("skuterran_scooter_id");
      if (savedScooter) setLocalScooterId(savedScooter);
      const savedName = localStorage.getItem("skuterran_local_username");
      if (savedName) setLocalUsername(savedName);
      const savedFullName = localStorage.getItem("skuterran_local_fullname");
      if (savedFullName) setLocalFullName(savedFullName);
      const savedAvatar = localStorage.getItem("skuterran_local_avatar");
      if (savedAvatar) setLocalAvatarUrl(savedAvatar);
    } catch {
      // Ignore storage errors
    }

    const loadAccount = async () => {
      if (!isSupabaseConfigured()) {
        setLoading(false);
        return;
      }
      try {
        const supabase = createClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const user = session?.user;
        if (!user) {
          setLoading(false);
          return;
        }
        setUserId(user.id);
        setEmail(user.email ?? "");
        if (typeof user.user_metadata?.username === "string") {
          setAuthMetaUsername(user.user_metadata.username.trim());
        }
        if (typeof user.user_metadata?.full_name === "string") {
          setAuthMetaFullName(user.user_metadata.full_name.trim());
        }
        const metaAvatar =
          (typeof user.user_metadata?.avatar_url === "string" &&
            user.user_metadata.avatar_url.trim()) ||
          (typeof user.user_metadata?.picture === "string" &&
            user.user_metadata.picture.trim()) ||
          null;
        if (metaAvatar) {
          setAuthMetaAvatarUrl(metaAvatar);
        }

        const [
          { data: prof },
          { data: tripData },
          followRes,
          postsRes,
          computedWeekRank,
          activeStoryGroup,
        ] = await Promise.all([
          supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
          supabase
            .from("trips")
            .select("*")
            .eq("user_id", user.id)
            .eq("status", "completed"),
          supabase.rpc("get_my_follow_counts"),
          supabase
            .from("explore_posts")
            .select("id, image_url, caption")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(60),
          fetchUserWeekRank(supabase, user.id),
          loadUserActiveStoryGroup(supabase, user.id, user.id),
        ]);
        setWeekRank(computedWeekRank);
        setMyStoryGroup(activeStoryGroup);

        if (prof) {
          const typedProf = prof as Profile;
          setProfile(typedProf);
          if (typedProf.scooter_id) {
            setLocalScooterId(typedProf.scooter_id);
          }
        }
        if (tripData) {
          setTrips(tripData as Trip[]);
        }
        if (postsRes.data) {
          setMyPosts(
            postsRes.data as { id: string; image_url: string; caption: string }[]
          );
        }
        const followRows = followRes.data as
          | { followers_count: number; following_count: number }[]
          | null;
        if (followRows && followRows.length > 0) {
          setFollowCounts({
            followers: Number(followRows[0].followers_count) || 0,
            following: Number(followRows[0].following_count) || 0,
          });
        }
      } finally {
        setLoading(false);
      }
    };
    void loadAccount();
  }, []);

  const totalDistM = trips.reduce((acc, t) => acc + (t.total_distance_m || 0), 0);
  const totalDurS = trips.reduce(
    (acc, t) => acc + (t.total_duration_seconds || 0),
    0
  );
  const avgSpeedKmh = calculateAverageSpeedKmh(totalDistM, totalDurS);

  const handleAvatarSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast(
        isEn
          ? "Please select an image file (JPG or PNG)."
          : "Pilih file gambar (JPG atau PNG).",
        "error"
      );
      return;
    }
    setPendingAvatarFile(file);
  };

  const handleCroppedAvatarUpload = async ({
    blob,
    dataUrl,
  }: {
    blob: Blob;
    dataUrl: string;
  }) => {
    if (blob.size > 5 * 1024 * 1024) {
      showToast(
        isEn
          ? "Compressed image still exceeds 5 MB. Please choose another photo."
          : "Ukuran foto setelah kompresi melebihi 5 MB. Pilih foto lain.",
        "error"
      );
      return;
    }

    setUploading(true);
    try {
      if (!isSupabaseConfigured() || !userId) {
        setLocalAvatarUrl(dataUrl);
        try {
          localStorage.setItem("skuterran_local_avatar", dataUrl);
        } catch {
          // Ignore storage quota errors
        }
        setPendingAvatarFile(null);
        showToast(
          isEn ? "Profile photo updated." : "Foto profil diperbarui.",
          "success"
        );
        return;
      }

      const supabase = createClient();
      const {
        data: { user: activeUser },
      } = await supabase.auth.getUser();
      const activeUserId = activeUser?.id || userId;
      if (!activeUserId) {
        showToast(
          isEn
            ? "Session expired. Please log in again."
            : "Sesi berakhir. Silakan login ulang.",
          "error"
        );
        return;
      }

      const filePath = `${activeUserId}/avatar-${Date.now()}.jpg`;

      const { error: uploadErr } = await supabase.storage
        .from("avatars")
        .upload(filePath, blob, {
          contentType: "image/jpeg",
          upsert: false,
        });

      let finalUrl: string | null = null;
      if (!uploadErr) {
        const {
          data: { publicUrl },
        } = supabase.storage.from("avatars").getPublicUrl(filePath);
        finalUrl = publicUrl;
      } else {
        // Fallback to compressed data URL when Storage bucket or RLS is unavailable
        finalUrl = dataUrl;
      }

      let profErr: { message: string } | null = null;
      if (profile) {
        const { error } = await supabase
          .from("profiles")
          .update({ avatar_url: finalUrl })
          .eq("id", activeUserId);
        profErr = error;
      } else {
        const { error } = await supabase.from("profiles").insert({
          id: activeUserId,
          username: activeUser?.email
            ? activeUser.email.split("@")[0]
            : localUsername,
          avatar_url: finalUrl,
        });
        profErr = error;
      }

      if (profErr) {
        showToast(profErr.message, "error");
        return;
      }

      if (finalUrl) {
        void Promise.allSettled([
          syncUserAvatarToSocialTables(supabase, activeUserId, finalUrl),
          supabase.auth.updateUser({ data: { avatar_url: finalUrl } }),
        ]);
      }

      setLocalAvatarUrl(finalUrl);
      if (profile) {
        setProfile({ ...profile, avatar_url: finalUrl });
      }
      setPendingAvatarFile(null);
      showToast(
        isEn ? "Profile photo updated." : "Foto profil diperbarui.",
        "success"
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : isEn
            ? "Failed to upload photo."
            : "Gagal mengunggah foto profil.",
        "error"
      );
    } finally {
      setUploading(false);
    }
  };

  const distFmt = formatDistance(totalDistM, settings.distance_unit);

  const displayUsername =
    profile?.username?.trim() ||
    authMetaUsername ||
    (email ? email.split("@")[0] : localUsername) ||
    "Rider";
  const displayName =
    profile?.full_name?.trim() ||
    authMetaFullName ||
    localFullName ||
    displayUsername;
  const displayAvatarUrl =
    profile?.avatar_url || authMetaAvatarUrl || localAvatarUrl || null;
  const hasActiveStory = Boolean(myStoryGroup && myStoryGroup.stories.length > 0);
  const isOnline = Boolean(userId && isUserOnline(userId));
  const catalogScooter = useSelectedScooter();
  const activeScooter = catalogScooter ?? getScooterById(profile?.scooter_id ?? localScooterId);

  const maxRecordedSpeedKmh = trips.reduce(
    (max, t) => Math.max(max, t.max_speed_kmh || 0),
    0
  );

  const achievements = getAchievements({
    totalDistM,
    totalDurS,
    tripCount: trips.length,
    maxSpeedKmh: maxRecordedSpeedKmh,
    isEn,
  });

  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const previewAchievements = achievements.slice(0, 4);

  return (
    <div className="page-container pt-[calc(env(safe-area-inset-top)+24px)] pb-[calc(max(14px,env(safe-area-inset-bottom))+84px)]">
      {/* Top Sticky Bar: centered @username + right Burger Menu */}
      <header className="page-header-surface mb-4 grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-2">
        <div aria-hidden="true" />
        {loading ? (
          <div className="h-5 w-28 justify-self-center animate-pulse rounded-lg bg-[#F3F5F7]" />
        ) : (
          <h1 className="flex min-w-0 items-center justify-center gap-1.5 page-title text-[#1C1C1E]">
            <span className="truncate">@{displayUsername}</span>
            <span
              aria-label={isOnline ? "Online" : "Offline"}
              title={isOnline ? "Online" : "Offline"}
              className={`h-2 w-2 shrink-0 rounded-full ${
                isOnline ? "bg-[#37BD6B]" : "bg-[#68707C]"
              }`}
            />
          </h1>
        )}
        <Link
          href="/setting"
          aria-label="Open Settings"
          className="flex h-11 w-11 justify-self-end items-center justify-center rounded-xl text-[#1C1C1E] transition-colors hover:bg-[#FAFAFA] hover:text-[#37BD6B]"
        >
          <Menu className="h-6 w-6" />
        </Link>
      </header>

      {loading ? (
        <div className="space-y-4">
          <div className="h-24 animate-pulse rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA]" />
          <div className="h-24 animate-pulse rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA]" />
          <div className="h-44 animate-pulse rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA]" />
        </div>
      ) : (
        <div>
          {/* Instagram-style Profile Hero: Avatar Left + Posts / Followers / Following Right */}
          <div className="flex items-center gap-5">
            <div className="relative h-20 w-20 shrink-0">
              {hasActiveStory ? (
                <button
                  type="button"
                  onClick={() => setShowStoryViewer(true)}
                  aria-label="View your story"
                  className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-tr from-[#37BD6B] to-[#B6FF29] p-[2.5px]"
                >
                  <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 border-[#F3F5F7] bg-[#E7EAEE]">
                    <UserAvatar
                      src={displayAvatarUrl}
                      alt="Avatar"
                      className="h-full w-full object-cover"
                      fallbackClassName="flex h-full w-full items-center justify-center text-[#37BD6B]"
                      iconClassName="h-8 w-8"
                    />
                  </div>
                </button>
              ) : (
                <UserAvatar
                  src={displayAvatarUrl}
                  alt="Avatar"
                  className="h-20 w-20 rounded-full border border-[#E6EAEF] object-cover"
                  fallbackClassName="flex h-20 w-20 items-center justify-center rounded-full border border-[#E6EAEF] bg-[#F3F5F7] text-[#37BD6B]"
                  iconClassName="h-8 w-8"
                />
              )}

              <label className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-2 border-[#F3F5F7] bg-[#37BD6B] text-white shadow-sm">
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarSelect}
                  className="hidden"
                />
              </label>
            </div>

            <div className="grid flex-1 grid-cols-3 text-center">
              <button
                type="button"
                onClick={() => setActiveTab("posts")}
                className="py-1"
              >
                <p className="text-base font-bold tabular-nums text-[#1C1C1E]">
                  {myPosts.length}
                </p>
                <p className="text-xs text-[#768190]">Posts</p>
              </button>
              <Link
                href={userId ? `/global/${userId}?from=account` : "/explore"}
                className="py-1 transition-colors hover:text-[#37BD6B]"
              >
                <p className="text-base font-bold tabular-nums text-[#1C1C1E]">
                  {followCounts.followers}
                </p>
                <p className="text-xs text-[#768190]">Followers</p>
              </Link>
              <Link
                href={userId ? `/global/${userId}?from=account` : "/explore"}
                className="py-1 transition-colors hover:text-[#37BD6B]"
              >
                <p className="text-base font-bold tabular-nums text-[#1C1C1E]">
                  {followCounts.following}
                </p>
                <p className="text-xs text-[#768190]">Following</p>
              </Link>
            </div>
          </div>

          {/* Bio / Name */}
          <div className="mt-3 space-y-0.5">
            <h2 className="truncate text-sm font-bold text-[#1C1C1E]">
              {displayName}
            </h2>
            <p className="text-xs text-[#768190]">
              {trips.length} {trips.length === 1 ? "trip" : "trips"} •{" "}
              {distFmt.value} {distFmt.unitLabel}
            </p>
          </div>

          {/* Icon-only Tab Bar: Posting, Stats, Achievement, Scooter */}
          <div
            role="tablist"
            aria-label="Account sections"
            className="-mx-[var(--page-gutter)] mt-5 grid grid-cols-4 border-y border-[#E6EAEF] bg-white/70"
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
              {myPosts.length > 0 ? (
                <div className="-mx-[var(--page-gutter)] grid grid-cols-3 gap-1">
                  {myPosts.map((post) => (
                    <Link
                      key={post.id}
                      href={`/explore#post-${post.id}`}
                      className="aspect-square overflow-hidden bg-[#E7EAEE]"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={post.image_url}
                        alt={post.caption || "Post"}
                        className="h-full w-full object-cover"
                      />
                    </Link>
                  ))}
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
                    Share your scooter ride moments on Explore.
                  </p>
                </div>
              )}
            </section>
          )}

          {/* Tab 2: Stats */}
          {activeTab === "stats" && (
            <section className="mt-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="section-title text-[#768190]">
                  {isEn ? "Riding Stats" : "Statistik"}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowShareStats(true)}
                  aria-label={isEn ? "Share stats image" : "Bagikan gambar statistik"}
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#37BD6B] px-3 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#2EA65D]"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>{isEn ? "Share" : "Bagikan"}</span>
                </button>
              </div>
              <ProfileStatsGrid
                totalDistM={totalDistM}
                totalDurS={totalDurS}
                avgSpeedKmh={avgSpeedKmh}
                maxSpeedKmh={maxRecordedSpeedKmh}
                weekRank={weekRank}
                distanceUnit={settings.distance_unit}
                speedUnit={settings.speed_unit}
              />
            </section>
          )}

          {/* Tab 3: Achievements */}
          {activeTab === "achievements" && (
            <section className="mt-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h2 className="section-title text-[#768190]">Achievements</h2>
                  <span className="text-xs font-semibold text-[#768190]">
                    ({unlockedCount}/{achievements.length})
                  </span>
                </div>
                <Link
                  href="/akun/pencapaian"
                  className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#37BD6B] hover:underline"
                >
                  <span>View All</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {previewAchievements.map((ach) => (
                  <div
                    key={ach.id}
                    className={`flex min-h-[100px] min-w-0 flex-col items-start gap-2 rounded-xl border p-3 ${
                      ach.unlocked
                        ? "border-[#37BD6B] bg-[#E8F5ED]"
                        : "border-[#E6EAEF] bg-white opacity-60 shadow-[0_2px_10px_rgba(28,28,30,0.03)]"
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
              <div className="flex items-center justify-between">
                <h2 className="section-title text-[#768190]">Your Scooter</h2>
                <Link
                  href="/akun/skuter"
                  className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#37BD6B] hover:underline"
                >
                  <span>{activeScooter ? "Change" : "Select Scooter"}</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {activeScooter ? (
                <div className="rounded-2xl border border-[#E6EAEF] bg-white p-4 shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
                  {activeScooter.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activeScooter.imageUrl}
                      alt={activeScooter.model}
                      className="mb-3 h-28 w-full rounded-xl bg-[#F3F5F7] object-contain"
                    />
                  )}
                  <div className="flex items-center justify-between gap-3">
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
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl border border-[#E6EAEF] bg-[#F3F5F7] p-3">
                      <p className="flex items-center gap-1 text-xs text-[#768190]">
                        <img
                          src="/figma/stat-avg.svg"
                          alt=""
                          width="12"
                          height="12"
                        />
                        Speed
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-[#1C1C1E]">
                        {activeScooter.maxSpeedKmh} km/h
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#E6EAEF] bg-[#F3F5F7] p-3">
                      <p className="flex items-center gap-1 text-xs text-[#768190]">
                        <img
                          src="/figma/scooter-range.svg"
                          alt=""
                          width="12"
                          height="12"
                        />
                        Range
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-[#1C1C1E]">
                        {activeScooter.rangeKm} km
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#E6EAEF] bg-[#F3F5F7] p-3">
                      <p className="flex items-center gap-1 text-xs text-[#768190]">
                        <img
                          src="/figma/scooter-weight.svg"
                          alt=""
                          width="12"
                          height="12"
                        />
                        Weight
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-[#1C1C1E]">
                        {activeScooter.weightKg} kg
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#E6EAEF] bg-[#F3F5F7] p-3">
                      <p className="flex items-center gap-1 text-xs text-[#768190]">
                        <img
                          src="/figma/scooter-motor.svg"
                          alt=""
                          width="12"
                          height="12"
                        />
                        Motor
                      </p>
                      <p className="mt-0.5 text-xs font-semibold leading-4 text-[#1C1C1E]">
                        {activeScooter.motorPower}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#E6EAEF] bg-[#F3F5F7] p-3">
                      <p className="flex items-center gap-1 text-xs text-[#768190]">
                        <img
                          src="/figma/scooter-battery.svg"
                          alt=""
                          width="12"
                          height="12"
                        />
                        Battery
                      </p>
                      <p className="mt-0.5 text-xs font-semibold leading-4 text-[#1C1C1E]">
                        {activeScooter.battery}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <Link
                  href="/akun/skuter"
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-dashed border-[#E6EAEF] bg-white p-4 text-left shadow-[0_2px_10px_rgba(28,28,30,0.03)] transition-colors hover:border-[#37BD6B]"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E7EAEE] text-[#37BD6B]">
                      <Zap className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#1C1C1E]">
                        No scooter selected
                      </p>
                      <p className="text-xs text-[#768190]">
                        Tap to choose your scooter brand & specifications
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#768190]" />
                </Link>
              )}
            </section>
          )}
        </div>
      )}

      {pendingAvatarFile && (
        <AvatarCropModal
          file={pendingAvatarFile}
          isEn={isEn}
          onCancel={() => {
            if (!uploading) setPendingAvatarFile(null);
          }}
          onConfirm={handleCroppedAvatarUpload}
        />
      )}

      {showStoryViewer && myStoryGroup && (
        <StoryViewerModal
          key={myStoryGroup.user_id}
          groups={[myStoryGroup]}
          initialGroupIndex={0}
          currentUserId={userId}
          onToggleLike={async (story: ExploreStoryItem) => {
            if (!userId) return;
            const supabase = createClient();
            const nextLiked = !story.liked_by_me;
            setMyStoryGroup((prev) =>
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
                .insert({ story_id: story.id, user_id: userId });
            } else {
              await supabase
                .from("explore_story_likes")
                .delete()
                .eq("story_id", story.id)
                .eq("user_id", userId);
            }
          }}
          onAddComment={async (storyId: string, body: string) => {
            if (!userId) return false;
            const { data, error } = await createClient()
              .from("explore_story_comments")
              .insert({
                story_id: storyId,
                user_id: userId,
                username: displayUsername,
                avatar_url: displayAvatarUrl,
                body,
              })
              .select("*")
              .single();
            if (error || !data) return false;
            const created = data as ExploreStoryCommentItem;
            setMyStoryGroup((prev) =>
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
            if (!userId) return;
            const { error } = await createClient()
              .from("explore_stories")
              .delete()
              .eq("id", storyId)
              .eq("user_id", userId);
            if (error) {
              showToast(error.message, "error");
              return;
            }
            setMyStoryGroup((prev) => {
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

      {showShareStats && (
        <ShareProfileStatsModal
          username={displayUsername}
          displayName={displayName}
          tripCount={trips.length}
          scooterName={
            activeScooter
              ? `${activeScooter.brand} ${activeScooter.model}`.trim()
              : null
          }
          totalDistM={totalDistM}
          totalDurS={totalDurS}
          avgSpeedKmh={avgSpeedKmh}
          maxSpeedKmh={maxRecordedSpeedKmh}
          weekRank={weekRank}
          distanceUnit={settings.distance_unit}
          speedUnit={settings.speed_unit}
          isEn={isEn}
          onClose={() => setShowShareStats(false)}
        />
      )}
    </div>
  );
}

export default function AkunPage() {
  return (
    <AppShell fullBleed>
      <AkunContent />
    </AppShell>
  );
}
