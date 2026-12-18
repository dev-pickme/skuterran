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
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#0B0D10] px-4 pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-[calc(env(safe-area-inset-bottom)+2.5rem)]">
      <div className="w-full max-w-md space-y-6">
        <div>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 text-sm text-[#929AA5] hover:text-[#F5F7FA]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Kembali ke Login</span>
          </Link>
        </div>

        <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-6 sm:p-8 space-y-5">
          <div>
            <h1 className="text-xl font-bold text-[#F5F7FA]">Reset Password</h1>
            <p className="mt-1 text-sm text-[#929AA5]">
              Masukkan email terdaftar untuk menerima tautan pemulihan password.
            </p>
          </div>

          {sent ? (
            <div className="flex items-start gap-3 rounded-xl border border-[#B8F36B]/30 bg-[#B8F36B]/10 p-4 text-sm text-[#F5F7FA]">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[#B8F36B]" />
              <div>
                Email pemulihan telah dikirim ke{" "}
                <span className="font-semibold">{email}</span>. Periksa kotak
                masuk atau folder spam Anda.
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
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
                    className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] py-2.5 pl-10 pr-4 text-sm text-[#F5F7FA] placeholder-[#929AA5]/60 focus:border-[#B8F36B] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#B8F36B] px-4 py-3 text-sm font-semibold text-[#0B0D10] transition-colors hover:bg-[#A6E355] disabled:opacity-60"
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
