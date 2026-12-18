"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  User,
  Mail,
  Calendar,
  Camera,
  Award,
  Loader2,
  Settings,
  Pencil,
  Zap,
  Gauge,
  Battery,
  Weight,
  ChevronRight,
  Clock,
  Activity,
  Route as RouteIcon,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { StatCard } from "@/components/ui/StatCard";
import { getScooterById } from "@/data/scooters";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useUserSettings } from "@/hooks/useUserSettings";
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
  const [localFullName, setLocalFullName] = useState<string>("");
  const [localScooterId, setLocalScooterId] = useState<string | null>(null);
  const [localAvatarUrl, setLocalAvatarUrl] = useState<string | null>(null);
  const [authMetaUsername, setAuthMetaUsername] = useState<string>("");
  const [userId, setUserId] = useState<string | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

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
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) {
          setLoading(false);
          return;
        }
        setUserId(user.id);
        setEmail(user.email ?? "");
        if (typeof user.user_metadata?.username === "string") {
          setAuthMetaUsername(user.user_metadata.username.trim());
        }

        const [{ data: prof }, { data: tripData }] = await Promise.all([
          supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
          supabase
            .from("trips")
            .select("*")
            .eq("user_id", user.id)
            .eq("status", "completed"),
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

  const compressAvatarImage = (
    file: File
  ): Promise<{ blob: Blob; dataUrl: string }> => {
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        const maxSide = 512;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas context unavailable"));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.84);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error("Failed to encode image"));
              return;
            }
            resolve({ blob, dataUrl });
          },
          "image/jpeg",
          0.84
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("Unsupported image format"));
      };
      img.src = objectUrl;
    });
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploading(true);
    try {
      let uploadBlob: Blob = file;
      let fallbackDataUrl: string | null = null;
      try {
        const compressed = await compressAvatarImage(file);
        uploadBlob = compressed.blob;
        fallbackDataUrl = compressed.dataUrl;
      } catch {
        // Use original file if canvas compression is unsupported for this format
      }

      if (!isSupabaseConfigured() || !userId) {
        if (!fallbackDataUrl) {
          showToast(
            isEn
              ? "Unsupported image format. Please use JPG or PNG."
              : "Format gambar tidak didukung. Gunakan JPG atau PNG.",
            "error"
          );
          return;
        }
        setLocalAvatarUrl(fallbackDataUrl);
        try {
          localStorage.setItem("skuterran_local_avatar", fallbackDataUrl);
        } catch {
          // Ignore storage quota errors
        }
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

      const ext = fallbackDataUrl
        ? "jpg"
        : file.name.split(".").pop()?.toLowerCase() || "jpg";
      const filePath = `${activeUserId}/avatar-${Date.now()}.${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from("avatars")
        .upload(filePath, uploadBlob, {
          contentType: fallbackDataUrl
            ? "image/jpeg"
            : file.type || "image/jpeg",
          upsert: false,
        });

      let finalUrl: string | null = null;
      if (!uploadErr) {
        const {
          data: { publicUrl },
        } = supabase.storage.from("avatars").getPublicUrl(filePath);
        finalUrl = publicUrl;
      } else if (fallbackDataUrl) {
        // Fallback to compressed data URL when Storage bucket or RLS is unavailable
        finalUrl = fallbackDataUrl;
      } else {
        showToast(uploadErr.message, "error");
        return;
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
  const displayFullName = profile?.full_name || localFullName || "";
  const displayAvatarUrl = profile?.avatar_url || localAvatarUrl || null;
  const activeScooter = getScooterById(profile?.scooter_id ?? localScooterId);

  const maxRecordedSpeedKmh = trips.reduce(
    (max, t) => Math.max(max, t.max_speed_kmh || 0),
    0
  );

  const achievements = [
    {
      title: isEn ? "First Ride" : "Perjalanan Pertama",
      desc: isEn ? "Complete your 1st trip" : "Selesaikan 1 perjalanan",
      unlocked: trips.length >= 1,
    },
    {
      title: "10 KM Rider",
      desc: isEn ? "Ride 10 KM total" : "Tempuh total 10 KM",
      unlocked: totalDistM >= 10000,
    },
    {
      title: "50 KM Explorer",
      desc: isEn ? "Ride 50 KM total" : "Tempuh total 50 KM",
      unlocked: totalDistM >= 50000,
    },
    {
      title: "100 KM Century",
      desc: isEn ? "Ride 100 KM total" : "Tempuh total 100 KM",
      unlocked: totalDistM >= 100000,
    },
    {
      title: "250 KM Voyager",
      desc: isEn ? "Ride 250 KM total" : "Tempuh total 250 KM",
      unlocked: totalDistM >= 250000,
    },
    {
      title: isEn ? "Consistent Rider" : "Pengendara Rutin",
      desc: isEn ? "Complete 10 trips" : "Selesaikan 10 perjalanan",
      unlocked: trips.length >= 10,
    },
    {
      title: "25 Trips Pro",
      desc: isEn ? "Complete 25 trips" : "Selesaikan 25 perjalanan",
      unlocked: trips.length >= 25,
    },
    {
      title: "50 Trips Legend",
      desc: isEn ? "Complete 50 trips" : "Selesaikan 50 perjalanan",
      unlocked: trips.length >= 50,
    },
    {
      title: isEn ? "1 Hour Club" : "Klub 1 Jam",
      desc: isEn ? "Ride 1 hour total" : "Berkendara total 1 jam",
      unlocked: totalDurS >= 3600,
    },
    {
      title: "Speedster 30+",
      desc: isEn ? "Reach 30 km/h top speed" : "Capai 30 km/jam",
      unlocked: maxRecordedSpeedKmh >= 30,
    },
  ];

  const unlockedCount = achievements.filter((a) => a.unlocked).length;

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
          {/* 1. Profile Hero Card (matching Statistik card outline & color) */}
          <div className="flex items-center gap-3.5 rounded-2xl border border-[#282E38] bg-[#15191F] p-4 sm:p-5">
            <div className="relative h-16 w-16 shrink-0">
              {displayAvatarUrl ? (
                <img
                  src={displayAvatarUrl}
                  alt="Avatar"
                  className="h-16 w-16 rounded-full object-cover border border-[#B8F36B]/40"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-full border border-[#B8F36B]/40 bg-[#1C222B] text-[#B8F36B]">
                  <User className="h-7 w-7" />
                </div>
              )}

              <label className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-[#B8F36B] text-[#0B0D10] shadow-sm transition-colors hover:bg-[#A6E355]">
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="min-w-0 flex-1">
              <h2 className="truncate text-base sm:text-lg font-bold text-[#F5F7FA]">
                @{displayUsername}
              </h2>
              <p className="flex items-center gap-1.5 truncate text-xs text-[#929AA5]">
                <Mail className="h-3 w-3 shrink-0" />
                <span className="truncate">{email || "Mode Lokal"}</span>
              </p>
              {(displayFullName || profile?.created_at) && (
                <p className="mt-0.5 truncate text-[11px] text-[#929AA5]">
                  {displayFullName ? displayFullName : ""}
                  {displayFullName && profile?.created_at ? " • " : ""}
                  {profile?.created_at
                    ? `Bergabung ${new Date(
                        profile.created_at
                      ).toLocaleDateString("id-ID", {
                        month: "short",
                        year: "numeric",
                      })}`
                    : ""}
                </p>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <Link
                href="/akun/edit"
                aria-label="Ubah Data Diri"
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#282E38] bg-[#1C222B] px-3 text-xs font-semibold text-[#F5F7FA] transition-colors hover:border-[#B8F36B] hover:text-[#B8F36B]"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Ubah Data Diri</span>
              </Link>
              <Link
                href="/setting"
                aria-label="Buka Setting"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#282E38] bg-[#1C222B] text-[#929AA5] transition-colors hover:border-[#B8F36B] hover:text-[#B8F36B]"
              >
                <Settings className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* 2. Statistik Total (matching Skuterran 2x2 / 4-col cards) */}
          <section className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#929AA5]">
              Statistik Total
            </h2>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <StatCard
                label={isEn ? "Total Distance" : "Total Jarak"}
                value={distFmt.value}
                unit={distFmt.unitLabel}
                icon={<RouteIcon className="h-3.5 w-3.5 text-[#B8F36B]" />}
              />
              <StatCard
                label={isEn ? "Total Trips" : "Total Perjalanan"}
                value={trips.length}
                icon={<Activity className="h-3.5 w-3.5" />}
              />
              <StatCard
                label={isEn ? "Duration" : "Durasi"}
                value={formatDuration(totalDurS)}
                icon={<Clock className="h-3.5 w-3.5" />}
              />
              <StatCard
                label={isEn ? "Average" : "Rata-rata"}
                value={avgFmt.value}
                unit={avgFmt.unitLabel}
                icon={<Gauge className="h-3.5 w-3.5" />}
              />
            </div>
          </section>

          {/* 3. Pencapaian Pribadi (Compact Badges above Skuter) */}
          <section className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#929AA5]">
                {isEn ? "Achievements" : "Pencapaian"}
              </h2>
              <span className="text-[11px] font-semibold text-[#929AA5]">
                {unlockedCount}/{achievements.length}{" "}
                {isEn ? "Unlocked" : "Terbuka"}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {achievements.map((ach) => (
                <div
                  key={ach.title}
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
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-[#B8F36B]/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#B8F36B]">
                        {activeScooter.brand}
                      </span>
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
                      Belum memilih skuter
                    </p>
                    <p className="text-xs text-[#929AA5]">
                      Ketuk untuk memilih merk & spesifikasi skuter Anda
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#929AA5]" />
              </Link>
            )}
          </section>
        </div>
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
