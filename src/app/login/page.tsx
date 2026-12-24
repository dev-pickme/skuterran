"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Mail, Lock, ArrowRight, Loader2 } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/Toast";
import { AppLogo } from "@/components/ui/AppLogo";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { safeNextPath } from "@/lib/safe-next-path";

export default function LoginPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let active = true;
    void createClient().auth.getSession().then(({ data }) => {
      if (active && data.session?.user) {
        router.replace(safeNextPath(new URLSearchParams(window.location.search).get("next")));
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSupabaseConfigured()) {
      showToast(
        "Supabase is not configured in .env.local. Opening preview mode.",
        "info"
      );
      router.push(safeNextPath(new URLSearchParams(window.location.search).get("next")));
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

      showToast("Welcome back!", "success");
      router.push(safeNextPath(new URLSearchParams(window.location.search).get("next")));
      router.refresh();
    } catch {
      showToast("An error occurred while signing in.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-gutter flex min-h-dvh flex-col items-center justify-center bg-[#F3F5F7] pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-[calc(env(safe-area-inset-bottom)+2.5rem)]">
      <div className="w-full max-w-[354px] space-y-6">
        <div className="flex flex-col items-center text-center">
          <AppLogo className="mb-3 h-14 w-14 object-contain" />
          <h1 className="page-title tracking-tight text-[#1C1C1E]">
            SKUTERRAN
          </h1>
          <p className="mt-1 text-sm text-[#768190]">
            Sign in to track and save your e-scooter rides.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-2xl border border-[#E6EAEF] bg-white p-5 shadow-[0_6px_20px_rgba(28,28,30,0.05)]"
        >
          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wider text-[#768190]">
              Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#768190]" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@email.com"
                className="w-full rounded-xl border border-[#E6EAEF] bg-[#F3F5F7] py-2.5 pl-10 pr-4 text-sm text-[#1C1C1E] placeholder-[#768190]/60 focus:border-[#37BD6B] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wider text-[#768190]">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#768190]" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-[#E6EAEF] bg-[#F3F5F7] py-2.5 pl-10 pr-4 text-sm text-[#1C1C1E] placeholder-[#768190]/60 focus:border-[#37BD6B] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-xs">
            <label className="flex items-center gap-2 text-[#768190] cursor-pointer">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-[#E0E5E9] bg-[#F3F5F7] accent-[#37BD6B]"
              />
              <span>Remember me</span>
            </label>
            <Link
              href="/forgot-password"
              className="font-medium text-[#37BD6B] hover:underline"
            >
              Forgot password?
            </Link>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#37BD6B] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#37BD6B] disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <span>Sign In</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-1 border-t border-[#E0E5E9]" />
            <span className="px-3 text-xs uppercase tracking-wider text-[#768190]">
              or
            </span>
            <div className="flex-1 border-t border-[#E0E5E9]" />
          </div>

          <GoogleAuthButton label="Sign in with Google" />
        </form>

        <p className="text-center text-sm text-[#768190]">
          Don&apos;t have an account?{" "}
          <Link
            href="/signup"
            className="font-medium text-[#37BD6B] hover:underline"
          >
            Sign up
          </Link>
        </p>
      </div>
    </div>
  );
}
