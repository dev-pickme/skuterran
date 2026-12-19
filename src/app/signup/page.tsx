"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Mail, Lock, User, ArrowRight, Loader2 } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/Toast";
import { AppLogo } from "@/components/ui/AppLogo";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";

export default function SignUpPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (username.trim().length < 3) {
      showToast("Username minimal 3 karakter.", "error");
      return;
    }
    if (password.length < 6) {
      showToast("Password minimal 6 karakter.", "error");
      return;
    }
    if (password !== confirmPassword) {
      showToast("Konfirmasi password tidak cocok.", "error");
      return;
    }

    if (!isSupabaseConfigured()) {
      showToast(
        "Supabase belum dikonfigurasi di .env.local. Membuka mode preview.",
        "info"
      );
      router.push("/result");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            username: username.trim(),
          },
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });

      if (error) {
        showToast(error.message, "error");
        return;
      }

      if (data.session) {
        showToast("Akun berhasil dibuat!", "success");
        router.push("/result");
        router.refresh();
      } else {
        showToast(
          "Akun dibuat! Silakan cek email Anda untuk verifikasi sebelum login.",
          "success"
        );
        router.push("/login");
      }
    } catch {
      showToast("Gagal membuat akun.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#0B0D10] px-4 pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-[calc(env(safe-area-inset-bottom)+2.5rem)]">
      <div className="w-full max-w-md space-y-8">
        <div className="flex flex-col items-center text-center">
          <AppLogo className="mb-3 h-14 w-14 object-contain" />
          <h1 className="text-2xl font-bold tracking-tight text-[#F5F7FA]">
            Buat Akun SKUTERRAN
          </h1>
          <p className="mt-1 text-sm text-[#929AA5]">
            Simpan riwayat perjalanan dan pantau statistik berkendara Anda.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-[#282E38] bg-[#15191F] p-6 sm:p-8"
        >
          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wider text-[#929AA5]">
              Username
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#929AA5]" />
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="rider_skuterran"
                className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] py-2.5 pl-10 pr-4 text-base sm:text-sm text-[#F5F7FA] placeholder-[#929AA5]/60 focus:border-[#B8F36B] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wider text-[#929AA5]">
              Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#929AA5]" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] py-2.5 pl-10 pr-4 text-base sm:text-sm text-[#F5F7FA] placeholder-[#929AA5]/60 focus:border-[#B8F36B] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wider text-[#929AA5]">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#929AA5]" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] py-2.5 pl-10 pr-4 text-base sm:text-sm text-[#F5F7FA] placeholder-[#929AA5]/60 focus:border-[#B8F36B] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wider text-[#929AA5]">
              Konfirmasi Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#929AA5]" />
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ulangi password"
                className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] py-2.5 pl-10 pr-4 text-base sm:text-sm text-[#F5F7FA] placeholder-[#929AA5]/60 focus:border-[#B8F36B] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#B8F36B] px-4 py-3 text-sm font-semibold text-[#0B0D10] transition-colors hover:bg-[#A6E355] disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <span>Buat Akun</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-1 border-t border-[#282E38]" />
            <span className="px-3 text-[11px] uppercase tracking-wider text-[#929AA5]">
              atau
            </span>
            <div className="flex-1 border-t border-[#282E38]" />
          </div>

          <GoogleAuthButton label="Daftar dengan Google" />
        </form>

        <p className="text-center text-sm text-[#929AA5]">
          Sudah punya akun?{" "}
          <Link
            href="/login"
            className="font-medium text-[#B8F36B] hover:underline"
          >
            Masuk di sini
          </Link>
        </p>
      </div>
    </div>
  );
}
