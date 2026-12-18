"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Sliders,
  Navigation,
  Shield,
  KeyRound,
  Trash2,
  LogOut,
  Smartphone,
  Download,
} from "lucide-react";
import { useUserSettings } from "@/hooks/useUserSettings";
import { usePwaInstall } from "@/components/pwa/PwaInstallProvider";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/Toast";

export function AccountSettingsPanel() {
  const router = useRouter();
  const { settings, updateSettings } = useUserSettings();
  const { showToast } = useToast();
  const {
    canInstallAndroid,
    isIosSafari,
    isStandalone,
    promptAndroidInstall,
    openIosGuide,
  } = usePwaInstall();

  const [newPassword, setNewPassword] = useState("");
  const [confirmDeleteHistory, setConfirmDeleteHistory] = useState(false);

  const handleToggle = async (
    key: "auto_save_trip" | "keep_screen_active" | "voice_navigation",
    value: boolean
  ) => {
    const ok = await updateSettings({ [key]: value });
    if (ok) showToast("Pengaturan disimpan.", "success");
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showToast("Password baru minimal 6 karakter.", "error");
      return;
    }
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      showToast(error.message, "error");
      return;
    }
    setNewPassword("");
    showToast("Password berhasil diperbarui.", "success");
  };

  const handleDeleteHistory = async () => {
    setConfirmDeleteHistory(false);
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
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
          <Sliders className="h-4 w-4 text-[#B8F36B]" />
          <span>General</span>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs text-[#929AA5]">Bahasa</label>
            <select
              value={settings.language}
              onChange={(e) =>
                updateSettings({
                  language: e.target.value as "id" | "en",
                })
              }
              className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3 py-2.5 text-base sm:text-sm text-[#F5F7FA]"
            >
              <option value="id">Bahasa Indonesia</option>
              <option value="en">English</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#929AA5]">Tema</label>
            <select
              value={settings.theme}
              onChange={(e) =>
                updateSettings({
                  theme: e.target.value as "dark" | "light" | "system",
                })
              }
              className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3 py-2.5 text-base sm:text-sm text-[#F5F7FA]"
            >
              <option value="dark">Dark (Default)</option>
              <option value="light">Light</option>
              <option value="system">System</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#929AA5]">Unit Jarak</label>
            <select
              value={settings.distance_unit}
              onChange={(e) =>
                updateSettings({
                  distance_unit: e.target.value as "km" | "miles",
                })
              }
              className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3 py-2.5 text-base sm:text-sm text-[#F5F7FA]"
            >
              <option value="km">Kilometer (KM)</option>
              <option value="miles">Miles (MI)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#929AA5]">Unit Kecepatan</label>
            <select
              value={settings.speed_unit}
              onChange={(e) =>
                updateSettings({
                  speed_unit: e.target.value as "kmh" | "mph",
                })
              }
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
          <Navigation className="h-4 w-4 text-[#B8F36B]" />
          <span>Tracking</span>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs text-[#929AA5]">
            Akurasi GPS (Filtering)
          </label>
          <select
            value={settings.gps_accuracy_preference}
            onChange={(e) =>
              updateSettings({
                gps_accuracy_preference: e.target.value as "high" | "balanced",
              })
            }
            className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3 py-2.5 text-base sm:text-sm text-[#F5F7FA]"
          >
            <option value="high">High Accuracy (Filter ketat ≤ 45m)</option>
            <option value="balanced">Balanced (Filter ≤ 85m)</option>
          </select>
        </div>

        <div className="space-y-2.5 pt-1">
          {(
            [
              {
                key: "auto_save_trip",
                label: "Auto Save Trip",
                desc: "Simpan progres perjalanan secara berkala agar tidak hilang.",
              },
              {
                key: "keep_screen_active",
                label: "Keep Screen Active",
                desc: "Mencegah layar mati selama tracking aktif (jika didukung browser).",
              },
              {
                key: "voice_navigation",
                label: "Voice Navigation",
                desc: "Panduan suara saat menggunakan mode Route.",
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
                    enabled ? "bg-[#B8F36B]" : "bg-[#282E38]"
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
          <Smartphone className="h-4 w-4 text-[#B8F36B]" />
          <span>Install Aplikasi (iOS & Android)</span>
        </div>
        {isStandalone ? (
          <p className="text-xs text-[#B8F36B]">
            SKUTERRAN sudah terpasang dan berjalan sebagai aplikasi.
          </p>
        ) : canInstallAndroid ? (
          <button
            type="button"
            onClick={() => void promptAndroidInstall()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#B8F36B] px-4 py-2.5 text-xs font-bold text-[#0B0D10] hover:bg-[#A6E355]"
          >
            <Download className="h-4 w-4" />
            <span>Install ke Layar Utama</span>
          </button>
        ) : isIosSafari ? (
          <button
            type="button"
            onClick={openIosGuide}
            className="inline-flex items-center gap-2 rounded-xl bg-[#B8F36B] px-4 py-2.5 text-xs font-bold text-[#0B0D10]"
          >
            <Download className="h-4 w-4" />
            <span>Cara Install di iPhone / iPad</span>
          </button>
        ) : (
          <p className="text-xs text-[#929AA5]">
            Buka di Chrome (Android) lalu pilih <strong>Install App</strong>,
            atau di Safari (iOS) lalu pilih{" "}
            <strong>Share → Add to Home Screen</strong>.
          </p>
        )}
      </section>

      {/* Privacy */}
      <section className="rounded-2xl border border-[#282E38] bg-[#15191F] p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F7FA]">
          <Shield className="h-4 w-4 text-[#B8F36B]" />
          <span>Privasi & Data Lokasi</span>
        </div>
        <p className="text-xs text-[#929AA5]">
          Data lokasi GPS dan riwayat perjalanan Anda dilindungi dengan Row
          Level Security (RLS) dan hanya dapat diakses oleh akun Anda sendiri.
        </p>
        <button
          onClick={() => setConfirmDeleteHistory(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-[#F06464]/40 bg-[#F06464]/10 px-4 py-2.5 text-xs font-semibold text-[#F06464] hover:bg-[#F06464]/20"
        >
          <Trash2 className="h-4 w-4" />
          <span>Hapus Semua Riwayat Perjalanan</span>
        </button>
      </section>

      {/* Security & Logout */}
      <section className="rounded-2xl border border-[#282E38] bg-[#15191F] p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F7FA]">
          <KeyRound className="h-4 w-4 text-[#B8F36B]" />
          <span>Keamanan Akun</span>
        </div>

        <form
          onSubmit={handlePasswordChange}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Password baru (min. 6 karakter)"
            className="flex-1 rounded-xl border border-[#282E38] bg-[#0B0D10] px-3.5 py-2.5 text-base sm:text-sm text-[#F5F7FA] focus:border-[#B8F36B] focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-xl border border-[#282E38] bg-[#1C222B] px-4 py-2.5 text-xs font-semibold text-[#F5F7FA] hover:border-[#B8F36B]"
          >
            Ubah Password
          </button>
        </form>

        <div className="pt-2 border-t border-[#282E38]">
          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-2 rounded-xl border border-[#282E38] bg-[#0B0D10] px-4 py-2.5 text-xs font-semibold text-[#F06464] hover:border-[#F06464]/40"
          >
            <LogOut className="h-4 w-4" />
            <span>Keluar dari Akun</span>
          </button>
        </div>
      </section>

      {confirmDeleteHistory && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/75 p-4">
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
