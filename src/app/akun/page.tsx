"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  User,
  Mail,
  Calendar,
  Camera,
  Check,
  Award,
  Loader2,
  Settings,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AccountSettingsPanel } from "@/components/akun/AccountSettingsPanel";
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
  const [usernameInput, setUsernameInput] = useState("");
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "setting") setActiveTab("setting");
    else if (tabParam === "profil") setActiveTab("profil");
  }, [searchParams]);

  useEffect(() => {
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
          setProfile(prof as Profile);
          setUsernameInput(prof.username ?? "");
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

  const handleSaveUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSupabaseConfigured() || !profile) return;
    if (usernameInput.trim().length < 3) {
      showToast("Username minimal 3 karakter.", "error");
      return;
    }
    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("profiles")
        .update({ username: usernameInput.trim() })
        .eq("id", profile.id);
      if (error) {
        showToast(error.message, "error");
        return;
      }
      setProfile({ ...profile, username: usernameInput.trim() });
      showToast("Profil berhasil diperbarui.", "success");
    } finally {
      setSaving(false);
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
              <form
                onSubmit={handleSaveUsername}
                className="flex flex-col gap-2 sm:flex-row sm:items-center"
              >
                <input
                  type="text"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="Username"
                  className="w-full sm:w-auto rounded-xl border border-[#282E38] bg-[#0B0D10] px-3.5 py-2.5 text-base sm:text-sm font-semibold text-[#F5F7FA] focus:border-[#B8F36B] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#B8F36B] px-4 py-2.5 text-xs font-semibold text-[#0B0D10] hover:bg-[#A6E355] disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Simpan Username</span>
                </button>
              </form>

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
