"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  User,
  Camera,
  Award,
  Loader2,
  Menu,
  Zap,
  Gauge,
  Battery,
  Weight,
  ChevronRight,
  Clock,
  Route as RouteIcon,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { StatCard } from "@/components/ui/StatCard";
import { getScooterById } from "@/data/scooters";
import { getAchievements } from "@/lib/achievements";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useUserSettings } from "@/hooks/useUserSettings";
import { AvatarCropModal } from "@/components/akun/AvatarCropModal";
import { useToast } from "@/components/ui/Toast";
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
  const activeScooter = getScooterById(profile?.scooter_id ?? localScooterId);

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
    <div className="space-y-5">
      {loading ? (
        <div className="space-y-4">
          <div className="h-24 animate-pulse rounded-2xl border border-[#282E38] bg-[#15191F]" />
          <div className="h-24 animate-pulse rounded-2xl border border-[#282E38] bg-[#15191F]" />
          <div className="h-44 animate-pulse rounded-2xl border border-[#282E38] bg-[#15191F]" />
        </div>
      ) : (
        <div className="space-y-5">
          <div className="relative flex min-h-12 items-center justify-center px-12">
            <h1 className="truncate text-xl font-bold text-[#F5F7FA]">@{displayUsername}</h1>
            <Link href="/setting" aria-label={isEn ? "Open Settings" : "Buka Pengaturan"} className="absolute right-0 flex h-11 w-11 items-center justify-center text-[#929AA5] hover:text-[#B8F36B]"><Menu className="h-6 w-6" /></Link>
          </div>

          <div className="flex items-center gap-3 py-5 sm:gap-6">
            <div className="relative h-20 w-20 shrink-0 sm:h-24 sm:w-24">
              {displayAvatarUrl ? (
                <img
                  src={displayAvatarUrl}
                  alt="Avatar"
                  className="h-20 w-20 rounded-full object-cover border-2 border-[#B8F36B] sm:h-24 sm:w-24"
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#B8F36B] bg-[#1C222B] text-[#B8F36B] sm:h-24 sm:w-24">
                  <User className="h-7 w-7" />
                </div>
              )}

              <label className="absolute -bottom-0.5 -right-0.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[#B8F36B] text-[#0B0D10] shadow-sm transition-colors hover:bg-[#A6E355]">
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

            <div className="min-w-0 flex-1">
              <h2 className="truncate text-base sm:text-lg font-bold text-[#F5F7FA]">
                {displayUsername}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] sm:gap-x-4 sm:text-sm">
                <span className="text-[#929AA5]"><strong className="font-bold tabular-nums text-[#F5F7FA]">{trips.length}</strong> {isEn ? "Total Trips" : "Total Perjalanan"}</span>
                <Link
                  href={userId ? `/global/${userId}` : "/global"}
                  className="text-[#929AA5] transition-colors hover:text-[#B8F36B]"
                >
                  <strong className="font-bold tabular-nums text-[#F5F7FA]">
                    {followCounts.followers}
                  </strong>{" "}
                  {isEn ? "Followers" : "Pengikut"}
                </Link>
                <Link
                  href={userId ? `/global/${userId}` : "/global"}
                  className="text-[#929AA5] transition-colors hover:text-[#B8F36B]"
                >
                  <strong className="font-bold tabular-nums text-[#F5F7FA]">
                    {followCounts.following}
                  </strong>{" "}
                  {isEn ? "Following" : "Mengikuti"}
                </Link>
              </div>
            </div>

          </div>

          <div className="grid grid-cols-2 gap-3">
            <Link href="/akun/edit" className="flex min-h-11 items-center justify-center rounded-xl border border-[#282E38] bg-[#1C222B] text-sm font-medium text-[#929AA5] hover:text-[#F5F7FA]">{isEn ? "Edit Profile" : "Ubah Profil"}</Link>
            <button type="button" onClick={() => void handleShareProfile()} className="flex min-h-11 items-center justify-center rounded-xl border border-[#282E38] bg-[#1C222B] text-sm font-medium text-[#929AA5] hover:text-[#F5F7FA]">{isEn ? "Share Profile" : "Bagikan Profil"}</button>
          </div>

          {/* 2. Statistik Total (matching Skuterran 2x2 / 4-col cards) */}
          <section className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#929AA5]">
              {isEn ? "Total Stats" : "Statistik Total"}
            </h2>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <StatCard
                label={isEn ? "Distance" : "Total Jarak"}
                value={distFmt.value}
                unit={distFmt.unitLabel}
                icon={<RouteIcon className="h-3.5 w-3.5 text-[#B8F36B]" />}
              />
              <StatCard
                label={isEn ? "Max Speed" : "Kecepatan Maks"}
                value={formatSpeed(maxRecordedSpeedKmh, settings.speed_unit).value}
                unit={formatSpeed(maxRecordedSpeedKmh, settings.speed_unit).unitLabel}
                icon={<Zap className="h-3.5 w-3.5 text-[#B8F36B]" />}
              />
              <StatCard
                label={isEn ? "Total Time" : "Durasi"}
                value={formatDuration(totalDurS)}
                icon={<Clock className="h-3.5 w-3.5" />}
              />
              <StatCard
                label={isEn ? "Avg Speed" : "Rata-rata"}
                value={avgFmt.value}
                unit={avgFmt.unitLabel}
                icon={<Gauge className="h-3.5 w-3.5" />}
              />
            </div>
          </section>

          {/* 3. Pencapaian Pribadi (4 default badges + link to /akun/pencapaian) */}
          <section className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#929AA5]">
                  {isEn ? "Achievements" : "Pencapaian"}
                </h2>
                <span className="text-[11px] font-semibold text-[#929AA5]">
                  ({unlockedCount}/{achievements.length})
                </span>
              </div>
              <Link
                href="/akun/pencapaian"
                className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#B8F36B] hover:underline"
              >
                <span>{isEn ? "View All" : "Lihat Semua"}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {previewAchievements.map((ach) => (
                <div
                  key={ach.id}
                  className={`flex items-center gap-2 rounded-xl border p-2.5 ${
                    ach.unlocked
                      ? "border-[#B8F36B]/40 bg-[#B8F36B]/10"
                      : "border-[#282E38] bg-[#15191F] opacity-60"
                  }`}
                >
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      ach.unlocked
                        ? "bg-[#B8F36B] text-[#0B0D10]"
                        : "bg-[#1C222B] text-[#929AA5]"
                    }`}
                  >
                    <Award className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#F5F7FA]">
                      {ach.title}
                    </p>
                    <p className="truncate text-[10px] text-[#929AA5]">
                      {ach.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 4. Skuter yang Digunakan */}
          <section className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#929AA5]">
                {isEn ? "Active Scooter" : "Skuter yang Digunakan"}
              </h2>
              <Link
                href="/akun/skuter"
                className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#B8F36B] hover:underline"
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
              <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-[#B8F36B]/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#B8F36B]">
                        {activeScooter.brand}
                      </span>
                      {activeScooter.isCustom && (
                        <span className="rounded-md bg-[#B8F36B] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#0B0D10]">
                          Custom
                        </span>
                      )}
                      <span className="text-[11px] text-[#929AA5]">
                        {activeScooter.category}
                      </span>
                    </div>
                    <h3 className="mt-1 text-sm sm:text-base font-bold text-[#F5F7FA]">
                      {activeScooter.model}
                    </h3>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl border border-[#282E38] bg-[#0B0D10] p-2">
                    <p className="flex items-center gap-1 text-[10px] text-[#929AA5]">
                      <Gauge className="h-3 w-3 text-[#B8F36B]" />
                      {isEn ? "Speed" : "Kecepatan"}
                    </p>
                    <p className="mt-0.5 text-xs font-bold text-[#F5F7FA]">
                      {activeScooter.maxSpeedKmh} km/h
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#282E38] bg-[#0B0D10] p-2">
                    <p className="flex items-center gap-1 text-[10px] text-[#929AA5]">
                      <Zap className="h-3 w-3 text-[#B8F36B]" />
                      {isEn ? "Range" : "Jarak Tempuh"}
                    </p>
                    <p className="mt-0.5 text-xs font-bold text-[#F5F7FA]">
                      {activeScooter.rangeKm} km
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#282E38] bg-[#0B0D10] p-2">
                    <p className="flex items-center gap-1 text-[10px] text-[#929AA5]">
                      <Weight className="h-3 w-3 text-[#B8F36B]" />
                      {isEn ? "Weight" : "Berat"}
                    </p>
                    <p className="mt-0.5 text-xs font-bold text-[#F5F7FA]">
                      {activeScooter.weightKg} kg
                    </p>
                  </div>
                  <div className="col-span-3 grid grid-cols-2 gap-2">
                    <div className="rounded-xl border border-[#282E38] bg-[#0B0D10] p-2">
                      <p className="flex items-center gap-1 text-[10px] text-[#929AA5]">
                        <Zap className="h-3 w-3 text-[#B8F36B]" />
                        Motor
                      </p>
                      <p className="mt-0.5 truncate text-[11px] font-semibold text-[#F5F7FA]">
                        {activeScooter.motorPower}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#282E38] bg-[#0B0D10] p-2">
                      <p className="flex items-center gap-1 text-[10px] text-[#929AA5]">
                        <Battery className="h-3 w-3 text-[#B8F36B]" />
                        {isEn ? "Battery" : "Baterai"}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] font-semibold text-[#F5F7FA]">
                        {activeScooter.battery}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <Link
                href="/akun/skuter"
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-dashed border-[#282E38] bg-[#15191F] p-4 text-left transition-colors hover:border-[#B8F36B]"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1C222B] text-[#B8F36B]">
                    <Zap className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#F5F7FA]">
                      {isEn ? "No scooter selected" : "Belum memilih skuter"}
                    </p>
                    <p className="text-xs text-[#929AA5]">
                      {isEn
                        ? "Tap to choose your scooter brand & specifications"
                        : "Ketuk untuk memilih merk & spesifikasi skuter Anda"}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#929AA5]" />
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
    <AppShell>
      <AkunContent />
    </AppShell>
  );
}
