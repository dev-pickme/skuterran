"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Loader2,
  User,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useToast } from "@/components/ui/Toast";

type UsernameStatus =
  | "idle"
  | "checking"
  | "current"
  | "available"
  | "taken"
  | "too_short";

export default function EditDataDiriPage() {
  const router = useRouter();
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";
  const { showToast } = useToast();

  const [userId, setUserId] = useState<string | null>(null);
  const [initialUsername, setInitialUsername] = useState("");
  const [initialFullName, setInitialFullName] = useState("");
  const [email, setEmail] = useState("");
  const [joinedAt, setJoinedAt] = useState<string | null>(null);
  const [username, setUsername] = useState("Rider Lokal");
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>("idle");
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
          data: { session },
        } = await supabase.auth.getSession();
        const user = session?.user;
        if (!user) return;
        setUserId(user.id);
        setEmail(user.email ?? "");
        setJoinedAt(user.created_at ?? null);

        const metaUsername =
          typeof user.user_metadata?.username === "string"
            ? user.user_metadata.username.trim()
            : "";
        const fallbackName = user.email ? user.email.split("@")[0] : "Rider";

        const { data: prof, error: profErr } = await supabase
          .from("profiles")
          .select("id, username, full_name, created_at")
          .eq("id", user.id)
          .maybeSingle();

        let resolvedProf: {
          username?: string | null;
          full_name?: string | null;
        } | null = prof;

        if (profErr) {
          const { data: fallbackProf } = await supabase
            .from("profiles")
            .select("id, username")
            .eq("id", user.id)
            .maybeSingle();
          resolvedProf = fallbackProf;
        }

        if (resolvedProf) {
          if ("created_at" in resolvedProf && typeof resolvedProf.created_at === "string") setJoinedAt(resolvedProf.created_at);
          const resolvedUsername =
            resolvedProf.username?.trim() || metaUsername || fallbackName;
          const resolvedFullName = resolvedProf.full_name ?? "";
          setUsername(resolvedUsername);
          setInitialUsername(resolvedUsername);
          setFullName(resolvedFullName);
          setInitialFullName(resolvedFullName);
        } else {
          const resolvedUsername = metaUsername || fallbackName;
          setUsername(resolvedUsername);
          setInitialUsername(resolvedUsername);
          setInitialFullName("");
        }
      } finally {
        setLoading(false);
      }
    };

    void loadProfile();
  }, []);

  // Live database check for username availability
  useEffect(() => {
    if (loading) return;
    const trimmed = username.trim();

    if (trimmed.length < 3) {
      setUsernameStatus("too_short");
      return;
    }

    if (
      initialUsername &&
      trimmed.toLowerCase() === initialUsername.trim().toLowerCase()
    ) {
      setUsernameStatus("current");
      return;
    }

    if (!isSupabaseConfigured() || !userId) {
      setUsernameStatus("available");
      return;
    }

    let cancelled = false;
    setUsernameStatus("checking");

    const timer = setTimeout(async () => {
      try {
        const supabase = createClient();
        const { data: rpcAvailable, error: rpcErr } = await supabase.rpc(
          "is_username_available",
          {
            check_username: trimmed,
            current_user_id: userId,
          }
        );

        if (cancelled) return;

        if (!rpcErr && typeof rpcAvailable === "boolean") {
          setUsernameStatus(rpcAvailable ? "available" : "taken");
          return;
        }

        // Fallback if RPC migration 0006 hasn't been applied yet
        const { data: rows, error: queryErr } = await supabase
          .from("profiles")
          .select("id")
          .ilike("username", trimmed)
          .neq("id", userId)
          .limit(1);

        if (cancelled) return;
        if (queryErr) {
          setUsernameStatus("idle");
        } else {
          setUsernameStatus(rows && rows.length > 0 ? "taken" : "available");
        }
      } catch {
        if (!cancelled) setUsernameStatus("idle");
      }
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [username, initialUsername, userId, loading]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUsername = username.trim();
    const trimmedFullName = fullName.trim();

    if (trimmedUsername.length < 3) {
      showToast(
        isEn
          ? "Username must be at least 3 characters."
          : "Username minimal 3 karakter.",
        "error"
      );
      return;
    }

    if (usernameStatus === "taken") {
      showToast(
        isEn
          ? "Username is already taken. Please choose another."
          : "Username sudah digunakan. Pilih username lain.",
        "error"
      );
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
        showToast(
          isEn ? "Profile updated." : "Data diri berhasil diperbarui.",
          "success"
        );
        router.push("/akun");
        router.refresh();
        return;
      }

      const supabase = createClient();

      // Re-verify availability right before saving if username changed
      if (
        trimmedUsername.toLowerCase() !== initialUsername.trim().toLowerCase()
      ) {
        const { data: rpcAvailable, error: rpcErr } = await supabase.rpc(
          "is_username_available",
          {
            check_username: trimmedUsername,
            current_user_id: userId,
          }
        );
        if (!rpcErr && rpcAvailable === false) {
          setUsernameStatus("taken");
          showToast(
            isEn
              ? "Username is already taken."
              : "Username sudah digunakan oleh pengguna lain.",
            "error"
          );
          return;
        }
      }

      // Update existing row first; only insert if no row exists
      const { data: updatedRow, error: updateErr } = await supabase
        .from("profiles")
        .update({
          username: trimmedUsername,
          full_name: trimmedFullName || null,
        })
        .eq("id", userId)
        .select("id")
        .maybeSingle();

      if (updateErr) {
        // Fallback if full_name column hasn't been migrated yet
        const { data: fallbackUpdated, error: fallbackUpdateErr } =
          await supabase
            .from("profiles")
            .update({ username: trimmedUsername })
            .eq("id", userId)
            .select("id")
            .maybeSingle();

        if (fallbackUpdateErr) {
          showToast(fallbackUpdateErr.message, "error");
          return;
        }

        if (!fallbackUpdated) {
          const { error: insertErr } = await supabase.from("profiles").insert({
            id: userId,
            username: trimmedUsername,
          });
          if (insertErr) {
            showToast(insertErr.message, "error");
            return;
          }
        }
      } else if (!updatedRow) {
        const { error: insertErr } = await supabase.from("profiles").insert({
          id: userId,
          username: trimmedUsername,
          full_name: trimmedFullName || null,
        });
        if (insertErr) {
          showToast(insertErr.message, "error");
          return;
        }
      }

      await supabase.auth.updateUser({
        data: { username: trimmedUsername },
      });

      showToast(
        isEn ? "Profile updated." : "Data diri berhasil diperbarui.",
        "success"
      );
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
  const hasProfileChanges =
    username.trim() !== initialUsername.trim() ||
    fullName.trim() !== initialFullName.trim();
  const canSavePassword =
    supabaseReady &&
    newPassword.length >= 6 &&
    newPassword === confirmPassword &&
    !savingPassword;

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
                  placeholder={
                    isEn
                      ? "Enter username (min. 3 characters)"
                      : "Masukkan username (min. 3 karakter)"
                  }
                  className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3.5 py-2.5 text-base sm:text-sm text-[#F5F7FA] focus:border-[#B8F36B] focus:outline-none"
                />
                {usernameStatus === "checking" && (
                  <p className="flex items-center gap-1.5 text-[11px] text-[#929AA5]">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span>
                      {isEn
                        ? "Checking username availability..."
                        : "Memeriksa ketersediaan username..."}
                    </span>
                  </p>
                )}
                {usernameStatus === "available" && (
                  <p className="flex items-center gap-1.5 text-[11px] text-[#B8F36B]">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {isEn
                        ? "Username is available."
                        : "Username tersedia dan dapat digunakan."}
                    </span>
                  </p>
                )}
                {usernameStatus === "taken" && (
                  <p className="flex items-center gap-1.5 text-[11px] text-[#F06464]">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {isEn
                        ? "Username is already taken."
                        : "Username sudah terdaftar, gunakan username lain."}
                    </span>
                  </p>
                )}
                {usernameStatus === "too_short" && (
                  <p className="text-[11px] text-[#929AA5]">
                    {isEn
                      ? "Minimum 3 characters."
                      : "Minimal 3 karakter."}
                  </p>
                )}
                {usernameStatus === "current" && (
                  <p className="text-[11px] text-[#929AA5]">
                    {isEn
                      ? "Your current username."
                      : "Username Anda saat ini."}
                  </p>
                )}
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

              <div className="space-y-1.5">
                <label className="text-xs text-[#929AA5]">{isEn ? "Joined" : "Bergabung"}</label>
                <p className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10]/60 px-3.5 py-2.5 text-sm text-[#929AA5]">{joinedAt ? new Date(joinedAt).toLocaleDateString(isEn ? "en-US" : "id-ID", { day: "numeric", month: "long", year: "numeric" }) : "—"}</p>
              </div>

              <button
                type="submit"
                disabled={
                  !hasProfileChanges ||
                  savingProfile ||
                  usernameStatus === "taken" ||
                  usernameStatus === "checking" ||
                  usernameStatus === "too_short"
                }
                className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#B8F36B] py-2.5 text-xs font-bold text-[#0B0D10] hover:bg-[#A6E355] disabled:opacity-40"
              >
                <span>
                  {savingProfile
                    ? isEn
                      ? "Saving..."
                      : "Menyimpan..."
                    : isEn
                      ? "Save Profile"
                      : "Simpan Data Diri"}
                </span>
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
                disabled={!canSavePassword}
                className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#282E38] bg-[#1C222B] py-2.5 text-xs font-semibold text-[#F5F7FA] hover:border-[#B8F36B] disabled:opacity-40"
              >
                <span>
                  {savingPassword
                    ? isEn
                      ? "Saving..."
                      : "Menyimpan..."
                    : isEn
                      ? "Save New Password"
                      : "Simpan Password Baru"}
                </span>
              </button>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  );
}
