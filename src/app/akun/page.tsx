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
        setEmail(user.email ?? "");

        const [{ data: prof }, { data: tripData }] = await Promise.all([
          supabase.from("profiles").select("*").eq("id", user.id).single(),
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

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !isSupabaseConfigured() || !profile) return;

    setUploading(true);
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop() || "jpg";
      const filePath = `${profile.id}/avatar-${Date.now()}.${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from("avatars")
        .upload(filePath, file, { upsert: true });

      if (uploadErr) {
        showToast(uploadErr.message, "error");
        return;
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from("avatars").getPublicUrl(filePath);

      await supabase
        .from("profiles")
        .update({ avatar_url: publicUrl })
        .eq("id", profile.id);

      setProfile({ ...profile, avatar_url: publicUrl });
      showToast("Foto profil diperbarui.", "success");
    } finally {
      setUploading(false);
    }
  };

  const distFmt = formatDistance(totalDistM, settings.distance_unit);
  const avgFmt = formatSpeed(avgSpeedKmh, settings.speed_unit);

  const displayUsername =
    profile?.username ||
    (email ? email.split("@")[0] : localUsername) ||
    "Rider";
  const displayFullName = profile?.full_name || localFullName || "";
  const activeScooter = getScooterById(profile?.scooter_id ?? localScooterId);

  const achievements = [
    {
      title: "First Ride",
      desc: "Selesaikan perjalanan pertama",
      unlocked: trips.length >= 1,
    },
    {
      title: "10 KM Rider",
      desc: "Tempuh total 10 KM",
      unlocked: totalDistM >= 10000,
    },
    {
      title: "50 KM Explorer",
      desc: "Tempuh total 50 KM",
      unlocked: totalDistM >= 50000,
    },
    {
      title: "Consistent Commuter",
      desc: "Selesaikan 10 perjalanan",
      unlocked: trips.length >= 10,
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
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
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
