"use client";

import React, { useEffect, useState } from "react";
import { Check, KeyRound, Loader2, User, X } from "lucide-react";

interface EditProfileModalProps {
  open: boolean;
  initialUsername: string;
  initialFullName: string;
  email: string;
  isSupabaseReady: boolean;
  onClose: () => void;
  onSaveProfile: (data: {
    username: string;
    fullName: string;
  }) => Promise<boolean>;
  onChangePassword: (newPassword: string) => Promise<boolean>;
}

export function EditProfileModal({
  open,
  initialUsername,
  initialFullName,
  email,
  isSupabaseReady,
  onClose,
  onSaveProfile,
  onChangePassword,
}: EditProfileModalProps) {
  const [username, setUsername] = useState(initialUsername);
  const [fullName, setFullName] = useState(initialFullName);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setUsername(initialUsername);
      setFullName(initialFullName);
      setNewPassword("");
      setConfirmPassword("");
      setPasswordError(null);
    }
  }, [open, initialUsername, initialFullName]);

  if (!open) return null;

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const ok = await onSaveProfile({
        username: username.trim(),
        fullName: fullName.trim(),
      });
      if (ok && !newPassword) {
        onClose();
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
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
    setSavingPassword(true);
    try {
      const ok = await onChangePassword(newPassword);
      if (ok) {
        setNewPassword("");
        setConfirmPassword("");
      }
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4">
      <div className="flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-2xl sm:rounded-2xl border border-[#282E38] bg-[#15191F] pb-[env(safe-area-inset-bottom)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#282E38] px-4 py-3.5 sm:px-5">
          <div>
            <h3 className="text-base font-bold text-[#F5F7FA]">
              Ubah Data Diri & Password
            </h3>
            <p className="text-[11px] text-[#929AA5]">
              Perbarui informasi akun dan keamanan Anda
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#929AA5] hover:bg-[#1C222B] hover:text-[#F5F7FA]"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Profile Data Form */}
          <form onSubmit={handleProfileSubmit} className="space-y-3.5">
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
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#B8F36B] py-2.5 text-xs font-bold text-[#0B0D10] hover:bg-[#A6E355] disabled:opacity-50"
            >
              {savingProfile ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              <span>Simpan Data Diri</span>
            </button>
          </form>

          {/* Divider */}
          <div className="border-t border-[#282E38]" />

          {/* Change Password Form */}
          <form onSubmit={handlePasswordSubmit} className="space-y-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#B8F36B]">
              <KeyRound className="h-3.5 w-3.5" />
              <span>Ubah Password</span>
            </div>

            {!isSupabaseReady && (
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
                disabled={!isSupabaseReady}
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
                disabled={!isSupabaseReady}
                placeholder="Ulangi password baru"
                className="w-full rounded-xl border border-[#282E38] bg-[#0B0D10] px-3.5 py-2.5 text-base sm:text-sm text-[#F5F7FA] focus:border-[#B8F36B] focus:outline-none disabled:opacity-50"
              />
            </div>

            {passwordError && (
              <p className="text-xs text-[#F06464]">{passwordError}</p>
            )}

            <button
              type="submit"
              disabled={savingPassword || !isSupabaseReady}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#282E38] bg-[#1C222B] py-2.5 text-xs font-semibold text-[#F5F7FA] hover:border-[#B8F36B] disabled:opacity-50"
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
      </div>
    </div>
  );
}
