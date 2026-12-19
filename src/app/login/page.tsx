"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Mail, Lock, ArrowRight, Loader2 } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/Toast";
import { AppLogo } from "@/components/ui/AppLogo";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";

export default function LoginPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        showToast(error.message, "error");
        return;
      }

      if (!rememberMe) {
        sessionStorage.setItem("skuterran_ephemeral_session", "1");
      }

      showToast("Selamat datang kembali!", "success");
      router.push("/result");
      router.refresh();
    } catch {
      showToast("Terjadi kesalahan saat masuk.", "error");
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
            SKUTERRAN
          </h1>
          <p className="mt-1 text-sm text-[#929AA5]">
            Masuk untuk melacak dan menyimpan perjalanan e-scooter Anda.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-2xl border border-[#282E38] bg-[#15191F] p-6 sm:p-8"
        >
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
                placeholder="••••••••"
                className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] py-2.5 pl-10 pr-4 text-base sm:text-sm text-[#F5F7FA] placeholder-[#929AA5]/60 focus:border-[#B8F36B] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-xs">
            <label className="flex items-center gap-2 text-[#929AA5] cursor-pointer">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-[#282E38] bg-[#0B0D10] accent-[#B8F36B]"
              />
              <span>Remember me</span>
            </label>
            <Link
              href="/forgot-password"
              className="font-medium text-[#B8F36B] hover:underline"
            >
              Lupa password?
            </Link>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#B8F36B] px-4 py-3 text-sm font-semibold text-[#0B0D10] transition-colors hover:bg-[#A6E355] disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <span>Masuk</span>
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

          <GoogleAuthButton label="Masuk dengan Google" />
        </form>

        <p className="text-center text-sm text-[#929AA5]">
          Belum punya akun?{" "}
          <Link
            href="/signup"
            className="font-medium text-[#B8F36B] hover:underline"
          >
            Daftar sekarang
          </Link>
        </p>
      </div>
    </div>
  );
}
