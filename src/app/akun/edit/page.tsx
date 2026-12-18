"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, KeyRound, Loader2, User } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/Toast";

export default function EditDataDiriPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("Rider Lokal");
  const [fullName, setFullName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const localName = localStorage.getItem("skuterran_local_username");
      if (localName) setUsername(localName);
      const localFull = localStorage.getItem("skuterran_local_fullname");
      if (localFull) setFullName(localFull);
    } catch {
      // Ignore
    }

    const loadProfile = async () => {
      if (!isSupabaseConfigured()) {
        setLoading(false);
        return;
      }
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return;
        setUserId(user.id);
        setEmail(user.email ?? "");

        const { data: prof } = await supabase
          .from("profiles")
          .select("username, full_name")
          .eq("id", user.id)
          .single();

        if (prof) {
          setUsername(
            prof.username || (user.email ? user.email.split("@")[0] : "Rider")
          );
          setFullName(prof.full_name ?? "");
        }
      } finally {
        setLoading(false);
      }
    };

    void loadProfile();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUsername = username.trim();
    const trimmedFullName = fullName.trim();

    if (trimmedUsername.length < 3) {
      showToast("Username minimal 3 karakter.", "error");
      return;
    }

    setSavingProfile(true);
    try {
      if (!isSupabaseConfigured() || !userId) {
        try {
          localStorage.setItem("skuterran_local_username", trimmedUsername);
          localStorage.setItem("skuterran_local_fullname", trimmedFullName);
        } catch {
          // Ignore
        }
        showToast("Data diri berhasil diperbarui.", "success");
        router.push("/akun");
        router.refresh();
        return;
      }

      const supabase = createClient();
      const { error } = await supabase
        .from("profiles")
        .update({
          username: trimmedUsername,
          full_name: trimmedFullName || null,
        })
        .eq("id", userId);

      if (error) {
        const { error: fallbackErr } = await supabase
          .from("profiles")
          .update({ username: trimmedUsername })
          .eq("id", userId);
        if (fallbackErr) {
          showToast(fallbackErr.message, "error");
          return;
        }
      }

      showToast("Data diri berhasil diperbarui.", "success");
      router.push("/akun");
      router.refresh();
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    if (newPassword.length < 6) {
      setPasswordError("Password baru minimal 6 karakter.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Konfirmasi password tidak cocok.");
      return;
    }
    if (!isSupabaseConfigured()) return;

    setSavingPassword(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) {
        showToast(error.message, "error");
        return;
      }
      setNewPassword("");
      setConfirmPassword("");
      showToast("Password berhasil diperbarui.", "success");
    } finally {
      setSavingPassword(false);
    }
  };

  const supabaseReady = isSupabaseConfigured() && Boolean(userId);

  return (
    <AppShell>
      <div className="space-y-5">
        <PageHeader
          backHref="/akun"
          backLabel="Kembali ke Akun"
          title="Ubah Data Diri"
        />

        {loading ? (
          <div className="h-56 animate-pulse rounded-2xl border border-[#282E38] bg-[#15191F]" />
        ) : (
          <div className="space-y-4">
            {/* Data Diri Card */}
            <form
              onSubmit={handleSaveProfile}
              className="rounded-2xl border border-[#282E38] bg-[#15191F] p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#B8F36B]">
                <User className="h-3.5 w-3.5" />
                <span>Data Diri</span>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-[#929AA5]">Username</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username (min. 3 karakter)"
                  className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3.5 py-2.5 text-base sm:text-sm text-[#F5F7FA] focus:border-[#B8F36B] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-[#929AA5]">
                  Nama Lengkap (Opsional)
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nama lengkap Anda"
                  className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3.5 py-2.5 text-base sm:text-sm text-[#F5F7FA] focus:border-[#B8F36B] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-[#929AA5]">Email</label>
                <input
                  type="email"
                  value={email || "Mode Lokal"}
                  disabled
                  className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10]/60 px-3.5 py-2.5 text-base sm:text-sm text-[#929AA5] opacity-75"
                />
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#B8F36B] py-2.5 text-xs font-bold text-[#0B0D10] hover:bg-[#A6E355] disabled:opacity-50"
              >
                {savingProfile ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                <span>Simpan Data Diri</span>
              </button>
            </form>

            {/* Password Card */}
            <form
              onSubmit={handleChangePassword}
              className="rounded-2xl border border-[#282E38] bg-[#15191F] p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#B8F36B]">
                <KeyRound className="h-3.5 w-3.5" />
                <span>Ubah Password</span>
              </div>

              {!supabaseReady && (
                <p className="text-xs text-[#929AA5]">
                  Ubah password hanya tersedia saat terhubung dengan Supabase.
                </p>
              )}

              <div className="space-y-1.5">
                <label className="text-xs text-[#929AA5]">Password Baru</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={!supabaseReady}
                  placeholder="Minimal 6 karakter"
                  className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3.5 py-2.5 text-base sm:text-sm text-[#F5F7FA] focus:border-[#B8F36B] focus:outline-none disabled:opacity-50"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-[#929AA5]">
                  Konfirmasi Password Baru
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={!supabaseReady}
                  placeholder="Ulangi password baru"
                  className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3.5 py-2.5 text-base sm:text-sm text-[#F5F7FA] focus:border-[#B8F36B] focus:outline-none disabled:opacity-50"
                />
              </div>

              {passwordError && (
                <p className="text-xs text-[#F06464]">{passwordError}</p>
              )}

              <button
                type="submit"
                disabled={savingPassword || !supabaseReady}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#282E38] bg-[#1C222B] py-2.5 text-xs font-semibold text-[#F5F7FA] hover:border-[#B8F36B] disabled:opacity-50"
              >
                {savingPassword ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <KeyRound className="h-3.5 w-3.5" />
                )}
                <span>Simpan Password Baru</span>
              </button>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  );
}
