"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Sliders,
  Navigation,
  Shield,
  Trash2,
  LogOut,
  Smartphone,
  Download,
  FileText,
  ChevronRight,
} from "lucide-react";
import { useContributor } from "@/hooks/useContributor";
import { useUserSettings } from "@/hooks/useUserSettings";
import { usePwaInstall } from "@/components/pwa/PwaInstallProvider";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/Toast";

export function AccountSettingsPanel() {
  const router = useRouter();
  const contributor = useContributor();
  const { settings, updateSettings } = useUserSettings();
  const isEn = settings.language === "en";
  const { showToast } = useToast();
  const {
    canInstallAndroid,
    isIosSafari,
    isStandalone,
    promptAndroidInstall,
    openIosGuide,
  } = usePwaInstall();

  const [confirmDeleteHistory, setConfirmDeleteHistory] = useState(false);
  const [canDeleteHistory, setCanDeleteHistory] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!cancelled) {
        setCanDeleteHistory(
          user?.email?.toLowerCase() === "ghffrnyrms@gmail.com"
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleToggle = async (
    key: "auto_save_trip" | "keep_screen_active" | "voice_navigation",
    value: boolean
  ) => {
    const ok = await updateSettings({ [key]: value });
    if (ok) showToast("Pengaturan disimpan.", "success");
  };

  const handleSettingChange = async (
    patch: Parameters<typeof updateSettings>[0],
    message: string
  ) => {
    const ok = await updateSettings(patch);
    if (ok) showToast(message, "success");
  };

  const handleDeleteHistory = async () => {
    setConfirmDeleteHistory(false);
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user || user.email?.toLowerCase() !== "ghffrnyrms@gmail.com") return;
    const { error } = await supabase
      .from("trips")
      .delete()
      .eq("user_id", user.id);
    if (error) {
      showToast(error.message, "error");
      return;
    }
    showToast("Seluruh riwayat perjalanan telah dihapus.", "success");
  };

  const handleLogout = async () => {
    if (isSupabaseConfigured()) {
      const supabase = createClient();
      await supabase.auth.signOut();
    }
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="space-y-5">
      {/* General */}
      <section className="rounded-2xl border border-[#282E38] bg-[#15191F] p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F7FA]">
          <Sliders className="h-4 w-4 text-[#B6FF29]" />
          <span>{isEn ? "General" : "Umum"}</span>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs text-[#929AA5]">
              {isEn ? "Language" : "Bahasa"}
            </label>
            <select
              value={settings.language}
              onChange={(e) => {
                const language = e.target.value as "id" | "en";
                void handleSettingChange(
                  { language },
                  language === "id"
                    ? "Bahasa diubah ke Bahasa Indonesia."
                    : "Language changed to English."
                );
              }}
              className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3 py-2.5 text-base sm:text-sm text-[#F5F7FA]"
            >
              <option value="id">Bahasa Indonesia</option>
              <option value="en">English</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#929AA5]">
              {isEn ? "Theme" : "Tema"}
            </label>
            <select
              value={settings.theme}
              onChange={(e) => {
                const theme = e.target.value as "dark" | "light" | "system";
                const labels = {
                  dark: isEn ? "Dark (Default)" : "Gelap (Default)",
                  light: isEn ? "Light" : "Terang",
                  system: isEn ? "System" : "Sistem",
                };
                void handleSettingChange(
                  { theme },
                  isEn
                    ? `Theme changed to ${labels[theme]}.`
                    : `Tema diubah ke ${labels[theme]}.`
                );
              }}
              className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3 py-2.5 text-base sm:text-sm text-[#F5F7FA]"
            >
              <option value="dark">
                {isEn ? "Dark (Default)" : "Gelap (Default)"}
              </option>
              <option value="light">{isEn ? "Light" : "Terang"}</option>
              <option value="system">{isEn ? "System" : "Sistem"}</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#929AA5]">
              {isEn ? "Distance Unit" : "Unit Jarak"}
            </label>
            <select
              value={settings.distance_unit}
              onChange={(e) => {
                const distance_unit = e.target.value as "km" | "miles";
                void handleSettingChange(
                  { distance_unit },
                  isEn
                    ? `Distance unit changed to ${
                        distance_unit === "km" ? "Kilometers (KM)" : "Miles (MI)"
                      }.`
                    : `Unit jarak diubah ke ${
                        distance_unit === "km" ? "Kilometer (KM)" : "Mil (MI)"
                      }.`
                );
              }}
              className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3 py-2.5 text-base sm:text-sm text-[#F5F7FA]"
            >
              <option value="km">Kilometer (KM)</option>
              <option value="miles">
                {isEn ? "Miles (MI)" : "Mil (MI)"}
              </option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#929AA5]">
              {isEn ? "Speed Unit" : "Unit Kecepatan"}
            </label>
            <select
              value={settings.speed_unit}
              onChange={(e) => {
                const speed_unit = e.target.value as "kmh" | "mph";
                void handleSettingChange(
                  { speed_unit },
                  `Unit kecepatan diubah ke ${speed_unit.toUpperCase()}.`
                );
              }}
              className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3 py-2.5 text-base sm:text-sm text-[#F5F7FA]"
            >
              <option value="kmh">KM/H</option>
              <option value="mph">MPH</option>
            </select>
          </div>
        </div>
      </section>

      {/* Tracking */}
      <section className="rounded-2xl border border-[#282E38] bg-[#15191F] p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F7FA]">
          <Navigation className="h-4 w-4 text-[#B6FF29]" />
          <span>{isEn ? "Tracking" : "Pelacakan"}</span>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs text-[#929AA5]">
            {isEn ? "GPS Accuracy (Filtering)" : "Akurasi GPS (Penyaringan)"}
          </label>
          <select
            value={settings.gps_accuracy_preference}
            onChange={(e) => {
              const gps_accuracy_preference = e.target.value as
                | "high"
                | "balanced";
              void handleSettingChange(
                { gps_accuracy_preference },
                isEn
                  ? `GPS accuracy changed to ${
                      gps_accuracy_preference === "high"
                        ? "High Accuracy"
                        : "Balanced"
                    }.`
                  : `Akurasi GPS diubah ke ${
                      gps_accuracy_preference === "high"
                        ? "Akurasi Tinggi"
                        : "Seimbang"
                    }.`
              );
            }}
            className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3 py-2.5 text-base sm:text-sm text-[#F5F7FA]"
          >
            <option value="high">
              {isEn
                ? "High Accuracy (Strict ≤ 45m)"
                : "Akurasi Tinggi (Ketat ≤ 45m)"}
            </option>
            <option value="balanced">
              {isEn ? "Balanced (Filter ≤ 85m)" : "Seimbang (≤ 85m)"}
            </option>
          </select>
        </div>

        <div className="space-y-2.5 pt-1">
          {(
            [
              {
                key: "auto_save_trip",
                label: isEn ? "Auto Save Trip" : "Simpan Perjalanan Otomatis",
                desc: isEn
                  ? "Periodically save trip progress so data is not lost."
                  : "Simpan progres perjalanan secara berkala agar tidak hilang.",
              },
              {
                key: "keep_screen_active",
                label: isEn ? "Keep Screen Active" : "Layar Tetap Menyala",
                desc: isEn
                  ? "Prevent screen from sleeping during active tracking."
                  : "Mencegah layar mati selama pelacakan aktif (jika didukung browser).",
              },
              {
                key: "voice_navigation",
                label: isEn ? "Voice Navigation" : "Navigasi Suara",
                desc: isEn
                  ? "Voice guidance when using Route mode."
                  : "Panduan suara saat menggunakan mode Rute.",
              },
            ] as const
          ).map((item) => {
            const enabled = settings[item.key];
            return (
              <button
                key={item.key}
                type="button"
                role="switch"
                aria-checked={enabled}
                onClick={() => handleToggle(item.key, !enabled)}
                className="flex w-full items-center justify-between gap-4 rounded-xl border border-[#282E38] bg-[#0B0D10] p-3.5 text-left transition-colors active:bg-[#1C222B]"
              >
                <div>
                  <p className="text-sm font-medium text-[#F5F7FA]">
                    {item.label}
                  </p>
                  <p className="text-xs text-[#929AA5]">{item.desc}</p>
                </div>
                <span
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    enabled ? "bg-[#B6FF29]" : "bg-[#282E38]"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-[#0B0D10] transition-transform ${
                      enabled ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Install App (PWA iOS & Android) */}
      <section className="rounded-2xl border border-[#282E38] bg-[#15191F] p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F7FA]">
          <Smartphone className="h-4 w-4 text-[#B6FF29]" />
          <span>
            {isEn
              ? "Install App (iOS & Android)"
              : "Install Aplikasi (iOS & Android)"}
          </span>
        </div>
        {isStandalone ? (
          <p className="text-xs text-[#B6FF29]">
            {isEn
              ? "SKUTERRAN is already installed and running as an app."
              : "SKUTERRAN sudah terpasang dan berjalan sebagai aplikasi."}
          </p>
        ) : canInstallAndroid ? (
          <button
            type="button"
            onClick={() => void promptAndroidInstall()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#B6FF29] px-4 py-2.5 text-xs font-bold text-[#0B0D10] hover:bg-[#B6FF29]"
          >
            <Download className="h-4 w-4" />
            <span>
              {isEn ? "Install to Home Screen" : "Install ke Layar Utama"}
            </span>
          </button>
        ) : isIosSafari ? (
          <button
            type="button"
            onClick={openIosGuide}
            className="inline-flex items-center gap-2 rounded-xl bg-[#B6FF29] px-4 py-2.5 text-xs font-bold text-[#0B0D10]"
          >
            <Download className="h-4 w-4" />
            <span>
              {isEn
                ? "How to Install on iPhone / iPad"
                : "Cara Install di iPhone / iPad"}
            </span>
          </button>
        ) : (
          <p className="text-xs text-[#929AA5]">
            {isEn ? (
              <>
                Open in Chrome (Android) and select{" "}
                <strong>Install App</strong>, or in Safari (iOS) and select{" "}
                <strong>Share → Add to Home Screen</strong>.
              </>
            ) : (
              <>
                Buka di Chrome (Android) lalu pilih{" "}
                <strong>Install App</strong>, atau di Safari (iOS) lalu pilih{" "}
                <strong>Share → Add to Home Screen</strong>.
              </>
            )}
          </p>
        )}
      </section>

      {/* Privacy & Delete All History (restricted to ghffrnyrms@gmail.com) */}
      {canDeleteHistory && (
        <section className="rounded-2xl border border-[#282E38] bg-[#15191F] p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F7FA]">
            <Shield className="h-4 w-4 text-[#B6FF29]" />
            <span>
              {isEn ? "Privacy & Location Data" : "Privasi & Data Lokasi"}
            </span>
          </div>
          <p className="text-xs text-[#929AA5]">
            {isEn
              ? "Your GPS location data and trip history are protected by Row Level Security (RLS) and can only be accessed by your own account."
              : "Data lokasi GPS dan riwayat perjalanan Anda dilindungi dengan Row Level Security (RLS) dan hanya dapat diakses oleh akun Anda sendiri."}
          </p>
          <button
            onClick={() => setConfirmDeleteHistory(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#F06464]/40 bg-[#F06464]/10 px-4 py-2.5 text-xs font-semibold text-[#F06464] hover:bg-[#F06464]/20"
          >
            <Trash2 className="h-4 w-4" />
            <span>
              {isEn
                ? "Delete All Trip History"
                : "Hapus Semua Riwayat Perjalanan"}
            </span>
          </button>
        </section>
      )}

      <section id="contributor" className="rounded-2xl border border-[#282E38] bg-[#15191F] p-4 sm:p-5 space-y-3">
        <button
          type="button"
          role="switch"
          aria-label="Contributor"
          aria-checked={contributor.enabled}
          aria-describedby="contributor-description"
          disabled={contributor.loading || contributor.saving || !contributor.userId}
          onClick={async () => {
            const enabled = !contributor.enabled;
            if (await contributor.update(enabled)) {
              showToast(enabled ? "Contributor enabled." : "Contributor disabled.", "success");
            }
          }}
          className="flex w-full items-center justify-between gap-4 text-left disabled:cursor-not-allowed disabled:opacity-50"
        >
          <div>
            <p className="text-sm font-semibold text-[#F5F7FA]">Contributor</p>
            <p id="contributor-description" className="mt-1 text-xs text-[#929AA5]">
              {isEn ? "Contribute scooter parking locations to Spark." : "Bagikan lokasi parkir skuter di Spark."}
            </p>
          </div>
          <span className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${contributor.enabled ? "bg-[#B6FF29]" : "bg-[#282E38]"}`}>
            <span className={`inline-block h-4 w-4 rounded-full bg-[#0B0D10] transition-transform ${contributor.enabled ? "translate-x-6" : "translate-x-1"}`} />
          </span>
        </button>
        {contributor.error && <p role="alert" className="text-xs text-[#F06464]">{contributor.error}</p>}
        {!contributor.loading && !contributor.userId && !contributor.error && (
          <Link href="/login" className="inline-block text-xs font-semibold text-[#B6FF29]">
            {isEn ? "Sign in to become a contributor" : "Login untuk menjadi contributor"}
          </Link>
        )}
      </section>

      {/* Legal */}
      <section className="rounded-2xl border border-[#282E38] bg-[#15191F] p-4 sm:p-5">
        <Link
          href="/legal"
          className="flex items-center justify-between gap-3 text-left transition hover:opacity-85"
        >
          <div className="flex items-center gap-2.5">
            <FileText className="h-4 w-4 shrink-0 text-[#B6FF29]" />
            <span className="text-sm font-semibold text-[#F5F7FA]">
              {isEn
                ? "Privacy Policy & Terms of Service"
                : "Kebijakan Privasi & Ketentuan Layanan"}
            </span>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#929AA5]" />
        </Link>
      </section>

      {/* Logout */}
      <section className="rounded-2xl border border-[#282E38] bg-[#15191F] p-4 sm:p-5">
        <button
          onClick={handleLogout}
          className="inline-flex items-center gap-2 rounded-xl border border-[#282E38] bg-[#0B0D10] px-4 py-2.5 text-xs font-semibold text-[#F06464] hover:border-[#F06464]/40"
        >
          <LogOut className="h-4 w-4" />
          <span>{isEn ? "Log Out" : "Keluar dari Akun"}</span>
        </button>
      </section>

      {canDeleteHistory && confirmDeleteHistory && (
        <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/75 px-6 py-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#282E38] bg-[#15191F] p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#F5F7FA]">
              Hapus Semua Riwayat?
            </h3>
            <p className="text-sm text-[#929AA5]">
              Tindakan ini akan menghapus seluruh riwayat perjalanan Anda secara
              permanen dan tidak dapat dibatalkan.
            </p>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                onClick={() => setConfirmDeleteHistory(false)}
                className="rounded-xl border border-[#282E38] bg-[#1C222B] py-2.5 text-sm font-medium text-[#F5F7FA]"
              >
                Batal
              </button>
              <button
                onClick={handleDeleteHistory}
                className="rounded-xl bg-[#F06464] py-2.5 text-sm font-semibold text-white"
              >
                Hapus Semua
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
