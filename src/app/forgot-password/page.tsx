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
      showToast("Supabase belum dikonfigurasi di .env.local.", "error");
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
      showToast("Link reset password telah dikirim ke email Anda.", "success");
    } catch {
      showToast("Gagal mengirim email reset password.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-gutter flex min-h-dvh flex-col items-center justify-center bg-[#F3F5F7] pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-[calc(env(safe-area-inset-bottom)+2.5rem)]">
      <div className="w-full max-w-md space-y-6">
        <div>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 text-sm text-[#768190] hover:text-[#1C1C1E]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Kembali ke Login</span>
          </Link>
        </div>

        <div className="rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA] p-4 space-y-5">
          <div>
            <h1 className="page-title text-[#1C1C1E]">Reset Password</h1>
            <p className="mt-1 text-sm text-[#768190]">
              Masukkan email terdaftar untuk menerima tautan pemulihan password.
            </p>
          </div>

          {sent ? (
            <div className="flex items-start gap-3 rounded-xl border border-[#37BD6B]/30 bg-[#37BD6B]/10 p-4 text-sm text-[#1C1C1E]">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[#37BD6B]" />
              <div>
                Email pemulihan telah dikirim ke{" "}
                <span className="font-semibold">{email}</span>. Periksa kotak
                masuk atau folder spam Anda.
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
                    placeholder="nama@email.com"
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
                  "Kirim Link Reset"
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
