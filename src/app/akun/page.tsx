"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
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
  CircleDot,
  ChevronRight,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AccountSettingsPanel } from "@/components/akun/AccountSettingsPanel";
import { EditProfileModal } from "@/components/akun/EditProfileModal";
import { ScooterPickerModal } from "@/components/akun/ScooterPickerModal";
import { getScooterById, type ElectricScooter } from "@/data/scooters";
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

type AkunTab = "profil" | "setting";

function AkunContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab: AkunTab =
    searchParams.get("tab") === "setting" ? "setting" : "profil";

  const [activeTab, setActiveTab] = useState<AkunTab>(initialTab);
  const { settings } = useUserSettings();
  const { showToast } = useToast();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [email, setEmail] = useState<string>("");
  const [localUsername, setLocalUsername] = useState<string>("Rider Lokal");
  const [localFullName, setLocalFullName] = useState<string>("");
  const [localScooterId, setLocalScooterId] = useState<string | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [savingScooter, setSavingScooter] = useState(false);
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [showScooterPicker, setShowScooterPicker] = useState(false);

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "setting") setActiveTab("setting");
    else if (tabParam === "profil") setActiveTab("profil");
  }, [searchParams]);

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

  const switchTab = (tab: AkunTab) => {
    setActiveTab(tab);
    router.replace(tab === "setting" ? "/akun?tab=setting" : "/akun", {
      scroll: false,
    });
  };

  const totalDistM = trips.reduce((acc, t) => acc + (t.total_distance_m || 0), 0);
  const totalDurS = trips.reduce(
    (acc, t) => acc + (t.total_duration_seconds || 0),
    0
  );
  const avgSpeedKmh = calculateAverageSpeedKmh(totalDistM, totalDurS);

  const handleSaveProfile = async (data: {
    username: string;
    fullName: string;
  }): Promise<boolean> => {
    if (data.username.length < 3) {
      showToast("Username minimal 3 karakter.", "error");
      return false;
    }

    if (!isSupabaseConfigured() || !profile) {
      setLocalUsername(data.username);
      setLocalFullName(data.fullName);
      try {
        localStorage.setItem("skuterran_local_username", data.username);
        localStorage.setItem("skuterran_local_fullname", data.fullName);
      } catch {
        // Ignore
      }
      showToast("Data diri berhasil diperbarui.", "success");
      return true;
    }

    const supabase = createClient();
    const { error } = await supabase
      .from("profiles")
      .update({
        username: data.username,
        full_name: data.fullName || null,
      })
      .eq("id", profile.id);

    if (error) {
      // Fallback if full_name column hasn't been migrated yet
      const { error: fallbackErr } = await supabase
        .from("profiles")
        .update({ username: data.username })
        .eq("id", profile.id);
      if (fallbackErr) {
        showToast(fallbackErr.message, "error");
        return false;
      }
    }

    setProfile({
      ...profile,
      username: data.username,
      full_name: data.fullName || null,
    });
    showToast("Data diri berhasil diperbarui.", "success");
    return true;
  };

  const handleChangePassword = async (newPassword: string): Promise<boolean> => {
    if (!isSupabaseConfigured()) return false;
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      showToast(error.message, "error");
      return false;
    }
    showToast("Password berhasil diperbarui.", "success");
    return true;
  };

  const handleSelectScooter = async (scooter: ElectricScooter) => {
    setSavingScooter(true);
    try {
      setLocalScooterId(scooter.id);
      try {
        localStorage.setItem("skuterran_scooter_id", scooter.id);
      } catch {
        // Ignore
      }

      if (isSupabaseConfigured() && profile) {
        const supabase = createClient();
        const { error } = await supabase
          .from("profiles")
          .update({ scooter_id: scooter.id })
          .eq("id", profile.id);
        if (!error) {
          setProfile({ ...profile, scooter_id: scooter.id });
        }
      }

      showToast(
        `Skuter "${scooter.brand} ${scooter.model}" dipilih.`,
        "success"
      );
      setShowScooterPicker(false);
    } finally {
      setSavingScooter(false);
    }
  };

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

  return (
    <div className="space-y-6">
      {/* Header + Segmented Tab (Profil / Setting) */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-widest text-[#B8F36B]">
            Profil & Preferensi
          </p>
          <h1 className="text-xl font-bold tracking-tight text-[#F5F7FA] sm:text-2xl">
            Akun
          </h1>
        </div>

        <div className="grid grid-cols-2 rounded-xl border border-[#282E38] bg-[#15191F] p-1 sm:w-auto">
          <button
            type="button"
            onClick={() => switchTab("profil")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === "profil"
                ? "bg-[#B8F36B] text-[#0B0D10]"
                : "text-[#929AA5] hover:text-[#F5F7FA]"
            }`}
          >
            <User className="h-3.5 w-3.5" />
            <span>Profil</span>
          </button>
          <button
            type="button"
            onClick={() => switchTab("setting")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === "setting"
                ? "bg-[#B8F36B] text-[#0B0D10]"
                : "text-[#929AA5] hover:text-[#F5F7FA]"
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            <span>Setting</span>
          </button>
        </div>
      </div>

      {activeTab === "setting" ? (
        <AccountSettingsPanel />
      ) : loading ? (
        <div className="h-44 animate-pulse rounded-2xl border border-[#282E38] bg-[#15191F]" />
      ) : (
        <div className="space-y-6">
          {/* Profile Card */}
          <div className="flex flex-col gap-5 rounded-2xl border border-[#282E38] bg-[#15191F] p-4 sm:p-6 sm:flex-row sm:items-center">
            <div className="relative h-18 w-18 sm:h-20 sm:w-20 shrink-0">
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt="Avatar"
                  className="h-18 w-18 sm:h-20 sm:w-20 rounded-2xl object-cover border border-[#282E38]"
                />
              ) : (
                <div className="flex h-18 w-18 sm:h-20 sm:w-20 items-center justify-center rounded-2xl border border-[#282E38] bg-[#1C222B] text-[#B8F36B]">
                  <User className="h-7 w-7" />
                </div>
              )}

              <label className="absolute -bottom-1.5 -right-1.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl bg-[#B8F36B] text-[#0B0D10] hover:bg-[#A6E355]">
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Camera className="h-4 w-4" />
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex-1 space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[#B8F36B]">
                    Username
                  </p>
                  <h2 className="text-lg sm:text-xl font-bold text-[#F5F7FA]">
                    @{displayUsername}
                  </h2>
                  {displayFullName && (
                    <p className="text-xs text-[#929AA5] mt-0.5">
                      {displayFullName}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowEditProfile(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#282E38] bg-[#1C222B] px-3.5 py-2 text-xs font-semibold text-[#F5F7FA] transition-colors hover:border-[#B8F36B] hover:text-[#B8F36B]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Ubah Data Diri & Password</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-3 text-xs text-[#929AA5]">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5" />
                  {email || "Mode Lokal"}
                </span>
                {profile?.created_at && (
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5" />
                    Bergabung{" "}
                    {new Date(profile.created_at).toLocaleDateString("id-ID", {
                      month: "short",
                      year: "numeric",
                    })}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Active Electric Scooter Card */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#929AA5]">
                Skuter yang Digunakan
              </h2>
              <button
                type="button"
                onClick={() => setShowScooterPicker(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#B8F36B] hover:underline"
              >
                <span>{activeScooter ? "Ganti Skuter" : "Pilih Skuter"}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {activeScooter ? (
              <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-4 sm:p-5 space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-[#B8F36B]/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#B8F36B]">
                        {activeScooter.brand}
                      </span>
                      <span className="text-[11px] text-[#929AA5]">
                        {activeScooter.category}
                      </span>
                    </div>
                    <h3 className="mt-1 text-base font-bold text-[#F5F7FA]">
                      {activeScooter.model}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowScooterPicker(true)}
                    className="shrink-0 rounded-xl border border-[#282E38] bg-[#0B0D10] px-3 py-1.5 text-xs font-semibold text-[#F5F7FA] hover:border-[#B8F36B]"
                  >
                    Ganti
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  <div className="rounded-xl border border-[#282E38] bg-[#0B0D10] p-2.5">
                    <p className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#929AA5]">
                      <Gauge className="h-3 w-3 text-[#B8F36B]" />
                      Top Speed
                    </p>
                    <p className="mt-1 text-sm font-bold text-[#F5F7FA]">
                      {activeScooter.maxSpeedKmh} km/h
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#282E38] bg-[#0B0D10] p-2.5">
                    <p className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#929AA5]">
                      <Zap className="h-3 w-3 text-[#B8F36B]" />
                      Jarak Tempuh
                    </p>
                    <p className="mt-1 text-sm font-bold text-[#F5F7FA]">
                      {activeScooter.rangeKm} km
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#282E38] bg-[#0B0D10] p-2.5">
                    <p className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#929AA5]">
                      <Zap className="h-3 w-3 text-[#B8F36B]" />
                      Motor
                    </p>
                    <p className="mt-1 text-xs font-semibold text-[#F5F7FA] truncate">
                      {activeScooter.motorPower}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#282E38] bg-[#0B0D10] p-2.5">
                    <p className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#929AA5]">
                      <Battery className="h-3 w-3 text-[#B8F36B]" />
                      Baterai
                    </p>
                    <p className="mt-1 text-xs font-semibold text-[#F5F7FA] truncate">
                      {activeScooter.battery}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#282E38] bg-[#0B0D10] p-2.5">
                    <p className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#929AA5]">
                      <Weight className="h-3 w-3 text-[#B8F36B]" />
                      Berat
                    </p>
                    <p className="mt-1 text-sm font-bold text-[#F5F7FA]">
                      {activeScooter.weightKg} kg
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#282E38] bg-[#0B0D10] p-2.5">
                    <p className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#929AA5]">
                      <CircleDot className="h-3 w-3 text-[#B8F36B]" />
                      Ban
                    </p>
                    <p className="mt-1 text-xs font-semibold text-[#F5F7FA] truncate">
                      {activeScooter.tire}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowScooterPicker(true)}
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
                      Ketuk untuk memilih merk & spesifikasi skuter elektrik Anda
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#929AA5]" />
              </button>
            )}
          </section>

          {/* Driving Statistics */}
          <section className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#929AA5]">
              Statistik Total
            </h2>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-3.5 sm:p-4">
                <p className="text-[11px] text-[#929AA5]">Total Jarak</p>
                <p className="mt-1.5 text-lg sm:text-xl font-bold tabular-nums text-[#B8F36B]">
                  {distFmt.value}{" "}
                  <span className="text-xs">{distFmt.unitLabel}</span>
                </p>
              </div>
              <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-3.5 sm:p-4">
                <p className="text-[11px] text-[#929AA5]">Total Trips</p>
                <p className="mt-1.5 text-lg sm:text-xl font-bold tabular-nums text-[#F5F7FA]">
                  {trips.length}
                </p>
              </div>
              <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-3.5 sm:p-4">
                <p className="text-[11px] text-[#929AA5]">Total Waktu</p>
                <p className="mt-1.5 text-lg sm:text-xl font-bold tabular-nums text-[#F5F7FA]">
                  {formatDuration(totalDurS)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-3.5 sm:p-4">
                <p className="text-[11px] text-[#929AA5]">Rata-rata</p>
                <p className="mt-1.5 text-lg sm:text-xl font-bold tabular-nums text-[#F5F7FA]">
                  {avgFmt.value}{" "}
                  <span className="text-[11px] text-[#929AA5]">
                    {avgFmt.unitLabel}
                  </span>
                </p>
              </div>
            </div>
          </section>

          {/* Personal Achievements */}
          <section className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#929AA5]">
              Pencapaian Pribadi
            </h2>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {achievements.map((ach) => (
                <div
                  key={ach.title}
                  className={`flex items-center gap-3.5 rounded-2xl border p-3.5 sm:p-4 ${
                    ach.unlocked
                      ? "border-[#B8F36B]/40 bg-[#B8F36B]/10"
                      : "border-[#282E38] bg-[#15191F] opacity-60"
                  }`}
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      ach.unlocked
                        ? "bg-[#B8F36B] text-[#0B0D10]"
                        : "bg-[#1C222B] text-[#929AA5]"
                    }`}
                  >
                    <Award className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#F5F7FA]">
                      {ach.title}
                    </p>
                    <p className="text-xs text-[#929AA5]">{ach.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      <EditProfileModal
        open={showEditProfile}
        initialUsername={displayUsername}
        initialFullName={displayFullName}
        email={email}
        isSupabaseReady={isSupabaseConfigured() && Boolean(profile)}
        onClose={() => setShowEditProfile(false)}
        onSaveProfile={handleSaveProfile}
        onChangePassword={handleChangePassword}
      />

      <ScooterPickerModal
        open={showScooterPicker}
        selectedId={activeScooter?.id}
        saving={savingScooter}
        onClose={() => setShowScooterPicker(false)}
        onSelect={handleSelectScooter}
      />
    </div>
  );
}

export default function AkunPage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="h-44 animate-pulse rounded-2xl border border-[#282E38] bg-[#15191F]" />
        }
      >
        <AkunContent />
      </Suspense>
    </AppShell>
  );
}
