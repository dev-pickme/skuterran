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
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { getScooterById } from "@/data/scooters";
import { useSelectedScooter } from "@/hooks/useSelectedScooter";
import { getAchievements } from "@/lib/achievements";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useUserSettings } from "@/hooks/useUserSettings";
import { AvatarCropModal } from "@/components/akun/AvatarCropModal";
import { useToast } from "@/components/ui/Toast";
import { useUserPresence } from "@/components/presence/UserPresenceProvider";
import {
  calculateAverageSpeedKmh,
  formatDistance,
  formatDuration,
  formatSpeed,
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
  const [localScooterId, setLocalScooterId] = useState<string | null>(null);
  const [localAvatarUrl, setLocalAvatarUrl] = useState<string | null>(null);
  const [authMetaUsername, setAuthMetaUsername] = useState<string>("");
  const [userId, setUserId] = useState<string | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [followCounts, setFollowCounts] = useState<{
    followers: number;
    following: number;
  }>({ followers: 0, following: 0 });

  useEffect(() => {
    try {
      const savedScooter = localStorage.getItem("skuterran_scooter_id");
      if (savedScooter) setLocalScooterId(savedScooter);
      const savedName = localStorage.getItem("skuterran_local_username");
      if (savedName) setLocalUsername(savedName);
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

        const [{ data: prof }, { data: tripData }, followRes] = await Promise.all([
          supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
          supabase
            .from("trips")
            .select("*")
            .eq("user_id", user.id)
            .eq("status", "completed"),
          supabase.rpc("get_my_follow_counts"),
        ]);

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
  const avgFmt = formatSpeed(avgSpeedKmh, settings.speed_unit);

  const displayUsername =
    profile?.username?.trim() ||
    authMetaUsername ||
    (email ? email.split("@")[0] : localUsername) ||
    "Rider";
  const displayAvatarUrl = profile?.avatar_url || localAvatarUrl || null;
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

  const handleShareProfile = async () => {
    const url = `${window.location.origin}${userId ? `/global/${userId}` : "/akun"}`;
    try {
      if (navigator.share) await navigator.share({ title: `@${displayUsername}`, url });
      else {
        await navigator.clipboard.writeText(url);
        showToast(isEn ? "Profile link copied." : "Tautan profil disalin.", "success");
      }
    } catch (error) {
      if (error instanceof Error && error.name !== "AbortError") showToast(isEn ? "Could not share profile." : "Gagal membagikan profil.", "error");
    }
  };

  return (
    <div className="page-container pt-[calc(env(safe-area-inset-top)+24px)] pb-[calc(env(safe-area-inset-bottom)+8rem)]">
      {loading ? (
        <div className="space-y-4">
          <div className="h-24 animate-pulse rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA]" />
          <div className="h-24 animate-pulse rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA]" />
          <div className="h-44 animate-pulse rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA]" />
        </div>
      ) : (
        <div>
          <div className="relative flex h-12 items-center justify-center px-12">
            <h1 className="flex min-w-0 items-center gap-1.5 page-title text-[#1C1C1E]">
              <span className="truncate">@{displayUsername}</span>
              <span aria-label={isOnline ? "Online" : "Offline"} title={isOnline ? "Online" : "Offline"} className={`h-2 w-2 shrink-0 rounded-full ${isOnline ? "bg-[#37BD6B]" : "bg-[#68707C]"}`} />
            </h1>
            <Link href="/setting" aria-label={isEn ? "Open Settings" : "Buka Pengaturan"} className="absolute right-0 flex h-11 w-11 items-center justify-center text-[#768190] hover:text-[#37BD6B]"><Menu className="h-6 w-6" /></Link>
          </div>

          <div className="mt-6 flex min-h-16 items-center gap-3.5">
            <div className="relative h-16 w-16 shrink-0">
              {displayAvatarUrl ? (
                <img
                  src={displayAvatarUrl}
                  alt="Avatar"
                  className="h-16 w-16 rounded-full border border-[#37BD6B] object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-full border border-[#37BD6B] bg-[#E7EAEE] text-[#37BD6B]">
                  <User className="h-7 w-7" />
                </div>
              )}

              <label className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-[#37BD6B] text-white shadow-sm transition-colors hover:bg-[#37BD6B]">
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3 w-3" />
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarSelect}
                  className="hidden"
                />
              </label>
            </div>

            <div className="min-w-0 flex-1">
              <h2 className="truncate text-sm font-bold leading-5 text-[#1C1C1E]">
                {displayUsername}
              </h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-4">
                <span className="text-[#768190]"><strong className="font-bold tabular-nums text-[#1C1C1E]">{trips.length}</strong> {isEn ? "Total Trips" : "Total Perjalanan"}</span>
                <Link
                  href={userId ? `/global/${userId}` : "/global"}
                  className="text-[#768190] transition-colors hover:text-[#37BD6B]"
                >
                  <strong className="font-bold tabular-nums text-[#1C1C1E]">
                    {followCounts.followers}
                  </strong>{" "}
                  {isEn ? "Followers" : "Pengikut"}
                </Link>
                <Link
                  href={userId ? `/global/${userId}` : "/global"}
                  className="text-[#768190] transition-colors hover:text-[#37BD6B]"
                >
                  <strong className="font-bold tabular-nums text-[#1C1C1E]">
                    {followCounts.following}
                  </strong>{" "}
                  {isEn ? "Following" : "Mengikuti"}
                </Link>
              </div>
            </div>

          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <Link href="/akun/edit" className="flex h-11 items-center justify-center rounded-lg border border-[#E0E5E9] bg-[#E0E5E9] px-3 text-sm font-medium text-[#1C1C1E]">{isEn ? "Edit Profile" : "Ubah Profil"}</Link>
            <button type="button" onClick={() => void handleShareProfile()} className="flex h-11 items-center justify-center rounded-lg border border-[#E0E5E9] bg-[#E0E5E9] px-3 text-sm font-medium text-[#1C1C1E]">{isEn ? "Share Profile" : "Bagikan Profil"}</button>
          </div>

          <section className="mt-6">
            <h2 className="section-title mb-3 text-[#768190]">{isEn ? "Total Stats" : "Statistik Total"}</h2>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Distance", value: distFmt.value, unit: distFmt.unitLabel, icon: "stat-distance" },
                { label: "Avg Speed", value: avgFmt.value, unit: avgFmt.unitLabel, icon: "stat-avg" },
                { label: "Total Time", value: formatDuration(totalDurS), unit: "", icon: "stat-time" },
                { label: "Max Speed", value: formatSpeed(maxRecordedSpeedKmh, settings.speed_unit).value, unit: formatSpeed(maxRecordedSpeedKmh, settings.speed_unit).unitLabel, icon: "stat-max" },
              ].map((stat) => (
                <div key={stat.icon} className="flex min-h-[78px] min-w-0 flex-col justify-between gap-2 rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] p-3">
                  <div className="flex items-center justify-between gap-2 text-xs leading-4 text-[#1C1C1E]/70"><span>{stat.label}</span><img src={`/figma/${stat.icon}.svg`} alt="" width="12" height="12" /></div>
                  <div className="flex min-w-0 flex-wrap items-baseline gap-x-1 gap-y-1 leading-none"><span className="text-lg font-bold tabular-nums text-[#1C1C1E]">{stat.value}</span>{stat.unit && <span className="text-xs text-[#37BD6B]/70">{stat.unit}</span>}</div>
                </div>
              ))}
            </div>
          </section>

          {/* 3. Pencapaian Pribadi (4 default badges + link to /akun/pencapaian) */}
          <section className="mt-6 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="section-title text-[#768190]">
                  {isEn ? "Achievements" : "Pencapaian"}
                </h2>
                <span className="text-xs font-semibold text-[#768190]">
                  ({unlockedCount}/{achievements.length})
                </span>
              </div>
              <Link
                href="/akun/pencapaian"
                className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#37BD6B] hover:underline"
              >
                <span>{isEn ? "View All" : "Lihat Semua"}</span>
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
                      : "border-[#E0E5E9] bg-[#FAFAFA] opacity-60"
                  }`}
                >
                  <img src={ach.unlocked ? "/figma/achievement.svg" : "/figma/achievement-disabled.svg"} alt="" width="24" height="24" />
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

          {/* 4. Skuter yang Digunakan */}
          <section className="mt-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="section-title text-[#768190]">
                {isEn ? "Your Scooter" : "Skuter Anda"}
              </h2>
              <Link
                href="/akun/skuter"
                className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#37BD6B] hover:underline"
              >
                <span>
                  {activeScooter
                    ? isEn
                      ? "Change"
                      : "Ganti"
                    : isEn
                      ? "Select Scooter"
                      : "Pilih Skuter"}
                </span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {activeScooter ? (
              <div className="rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] p-3.5">
                  {activeScooter.imageUrl && <img src={activeScooter.imageUrl} alt={activeScooter.model} className="mb-3 h-28 w-full rounded-xl bg-[#F3F5F7] object-contain" />}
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
                  <div className="rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] p-3">
                    <p className="flex items-center gap-1 text-xs text-[#768190]">
                      <img src="/figma/stat-avg.svg" alt="" width="12" height="12" />
                      {isEn ? "Speed" : "Kecepatan"}
                    </p>
                    <p className="mt-0.5 text-xs font-bold text-[#1C1C1E]">
                      {activeScooter.maxSpeedKmh} km/h
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] p-3">
                    <p className="flex items-center gap-1 text-xs text-[#768190]">
                      <img src="/figma/scooter-range.svg" alt="" width="12" height="12" />
                      {isEn ? "Range" : "Jarak Tempuh"}
                    </p>
                    <p className="mt-0.5 text-xs font-bold text-[#1C1C1E]">
                      {activeScooter.rangeKm} km
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] p-3">
                    <p className="flex items-center gap-1 text-xs text-[#768190]">
                      <img src="/figma/scooter-weight.svg" alt="" width="12" height="12" />
                      {isEn ? "Weight" : "Berat"}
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
                      {isEn ? "Battery" : "Baterai"}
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
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-dashed border-[#E0E5E9] bg-[#FAFAFA] p-3.5 text-left transition-colors hover:border-[#37BD6B]"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E7EAEE] text-[#37BD6B]">
                    <Zap className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#1C1C1E]">
                      {isEn ? "No scooter selected" : "Belum memilih skuter"}
                    </p>
                    <p className="text-xs text-[#768190]">
                      {isEn
                        ? "Tap to choose your scooter brand & specifications"
                        : "Ketuk untuk memilih merk & spesifikasi skuter Anda"}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#768190]" />
              </Link>
            )}
          </section>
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
