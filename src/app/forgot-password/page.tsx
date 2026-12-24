"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Mail, ArrowLeft, Loader2, CheckCircle2 } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/Toast";

export default function ForgotPasswordPage() {
  const { showToast } = useToast();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSupabaseConfigured()) {
      showToast("Supabase is not configured in .env.local.", "error");
      return;
    }
    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/callback?next=/setting`,
      });
      if (error) {
        showToast(error.message, "error");
        return;
      }
      setSent(true);
      showToast("Password reset link sent to your email.", "success");
    } catch {
      showToast("Failed to send password reset email.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-gutter flex min-h-dvh flex-col items-center justify-center bg-[#F3F5F7] pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-[calc(env(safe-area-inset-bottom)+2.5rem)]">
      <div className="w-full max-w-[354px] space-y-6">
        <div>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 text-sm text-[#768190] hover:text-[#1C1C1E]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Sign In</span>
          </Link>
        </div>

        <div className="space-y-5 rounded-2xl border border-[#E6EAEF] bg-white p-5 shadow-[0_6px_20px_rgba(28,28,30,0.05)]">
          <div>
            <h1 className="page-title text-[#1C1C1E]">Reset Password</h1>
            <p className="mt-1 text-sm text-[#768190]">
              Enter your registered email to receive a password recovery link.
            </p>
          </div>

          {sent ? (
            <div className="flex items-start gap-3 rounded-xl border border-[#37BD6B]/30 bg-[#37BD6B]/10 p-4 text-sm text-[#1C1C1E]">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[#37BD6B]" />
              <div>
                Recovery email sent to{" "}
                <span className="font-semibold">{email}</span>. Check your inbox
                or spam folder.
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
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
                    className="w-full rounded-xl border border-[#E0E5E9] bg-[#F3F5F7] py-2.5 pl-10 pr-4 text-sm text-[#1C1C1E] placeholder-[#768190]/60 focus:border-[#37BD6B] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#37BD6B] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#37BD6B] disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  "Send Reset Link"
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
