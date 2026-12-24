"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Sliders,
  Navigation,
  Shield,
  Trash2,
  LogOut,
  Smartphone,
  Download,
  FileText,
  ChevronRight,
  UserCog,
  Bookmark,
  MapPin,
  Sparkles,
} from "lucide-react";
import { useContributor } from "@/hooks/useContributor";
import { useSkuterranAdmin } from "@/hooks/useSkuterranAdmin";
import { useUserSettings } from "@/hooks/useUserSettings";
import { usePwaInstall } from "@/components/pwa/PwaInstallProvider";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/Toast";

export function AccountSettingsPanel() {
  const router = useRouter();
  const contributor = useContributor();
  const { isAdmin } = useSkuterranAdmin();
  const { settings, updateSettings } = useUserSettings();
  const { showToast } = useToast();
  const {
    canInstallAndroid,
    isIosSafari,
    isStandalone,
    promptAndroidInstall,
    openIosGuide,
  } = usePwaInstall();

  const [confirmDeleteHistory, setConfirmDeleteHistory] = useState(false);
  const [canDeleteHistory, setCanDeleteHistory] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!cancelled) {
        setCanDeleteHistory(
          user?.email?.toLowerCase() === "ghffrnyrms@gmail.com"
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleToggle = async (
    key: "keep_screen_active" | "voice_navigation",
    value: boolean
  ) => {
    const ok = await updateSettings({ [key]: value });
    if (ok) showToast("Settings saved.", "success");
  };

  const handleSettingChange = async (
    patch: Parameters<typeof updateSettings>[0],
    message: string
  ) => {
    const ok = await updateSettings(patch);
    if (ok) showToast(message, "success");
  };

  const handleDeleteHistory = async () => {
    setConfirmDeleteHistory(false);
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user || user.email?.toLowerCase() !== "ghffrnyrms@gmail.com") return;
    const { error } = await supabase
      .from("trips")
      .delete()
      .eq("user_id", user.id);
    if (error) {
      showToast(error.message, "error");
      return;
    }
    showToast("All trip history deleted.", "success");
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
    <div className="page-section-stack">
      {/* 1. Account Settings */}
      <section className="rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA] p-4 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#1C1C1E]">
          <Sliders className="h-4 w-4 text-[#37BD6B]" />
          <span>Account Settings</span>
        </div>

        <div className="grid grid-cols-1 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs text-[#768190]">Distance Unit</label>
            <select
              value={settings.distance_unit}
              onChange={(e) => {
                const distance_unit = e.target.value as "km" | "miles";
                void handleSettingChange(
                  { distance_unit },
                  `Distance unit changed to ${
                    distance_unit === "km" ? "Kilometers (KM)" : "Miles (MI)"
                  }.`
                );
              }}
              className="w-full rounded-xl border border-[#E0E5E9] bg-[#F3F5F7] px-3 py-2.5 text-sm text-[#1C1C1E]"
            >
              <option value="km">Kilometers (KM)</option>
              <option value="miles">Miles (MI)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#768190]">Speed Unit</label>
            <select
              value={settings.speed_unit}
              onChange={(e) => {
                const speed_unit = e.target.value as "kmh" | "mph";
                void handleSettingChange(
                  { speed_unit },
                  `Speed unit changed to ${speed_unit.toUpperCase()}.`
                );
              }}
              className="w-full rounded-xl border border-[#E0E5E9] bg-[#F3F5F7] px-3 py-2.5 text-sm text-[#1C1C1E]"
            >
              <option value="kmh">KM/H</option>
              <option value="mph">MPH</option>
            </select>
          </div>
        </div>
      </section>

      {/* 2. Edit Account & Saved Posts */}
      <section className="overflow-hidden rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA] divide-y divide-[#E0E5E9]">
        <Link
          href="/akun/edit"
          className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-[#F3F5F7]"
        >
          <div className="flex items-center gap-2.5">
            <UserCog className="h-4 w-4 shrink-0 text-[#37BD6B]" />
            <div>
              <p className="text-sm font-semibold text-[#1C1C1E]">
                Edit Account
              </p>
              <p className="text-xs text-[#768190]">
                Update username, full name, and password
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#768190]" />
        </Link>

        <Link
          href="/explore/saved"
          className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-[#F3F5F7]"
        >
          <div className="flex items-center gap-2.5">
            <Bookmark className="h-4 w-4 shrink-0 text-[#37BD6B]" />
            <div>
              <p className="text-sm font-semibold text-[#1C1C1E]">
                Saved Posts
              </p>
              <p className="text-xs text-[#768190]">
                View bookmarked posts from Explore
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#768190]" />
        </Link>
      </section>

      {/* 3. Map Settings */}
      <section className="rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA] p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#1C1C1E]">
            <Navigation className="h-4 w-4 text-[#37BD6B]" />
            <span>Map Settings</span>
          </div>
          <Link
            href="/tracking/addresses"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#37BD6B]"
          >
            <MapPin className="h-3.5 w-3.5" />
            <span>Saved Places</span>
          </Link>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs text-[#768190]">
            GPS Accuracy (Filtering)
          </label>
          <select
            value={settings.gps_accuracy_preference}
            onChange={(e) => {
              const gps_accuracy_preference = e.target.value as
                | "high"
                | "balanced";
              void handleSettingChange(
                { gps_accuracy_preference },
                `GPS accuracy changed to ${
                  gps_accuracy_preference === "high"
                    ? "High Accuracy"
                    : "Balanced"
                }.`
              );
            }}
            className="w-full rounded-xl border border-[#E0E5E9] bg-[#F3F5F7] px-3 py-2.5 text-sm text-[#1C1C1E]"
          >
            <option value="high">High Accuracy (Strict ≤ 45m)</option>
            <option value="balanced">Balanced (Filter ≤ 85m)</option>
          </select>
        </div>

        <div className="space-y-2.5 pt-1">
          {(
            [
              {
                key: "keep_screen_active",
                label: "Keep Screen Active",
                desc: "Prevent screen from sleeping during active tracking.",
              },
              {
                key: "voice_navigation",
                label: "Voice Navigation",
                desc: "Voice guidance when using Route mode.",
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
                className="flex w-full items-center justify-between gap-4 rounded-xl border border-[#E0E5E9] bg-[#F3F5F7] p-3.5 text-left transition-colors active:bg-[#E7EAEE]"
              >
                <div>
                  <p className="text-sm font-medium text-[#1C1C1E]">
                    {item.label}
                  </p>
                  <p className="text-xs text-[#768190]">{item.desc}</p>
                </div>
                <span
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    enabled ? "bg-[#37BD6B]" : "bg-[#E0E5E9]"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-[#F3F5F7] transition-transform ${
                      enabled ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. Contributor */}
      <section
        id="contributor"
        className="rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA] p-4 space-y-3"
      >
        <button
          type="button"
          role="switch"
          aria-label="Contributor"
          aria-checked={
            contributor.enabled || contributor.reviewStatus === "pending"
          }
          aria-describedby="contributor-description"
          disabled={
            contributor.loading || contributor.saving || !contributor.userId
          }
          onClick={async () => {
            const enabled = isAdmin
              ? !contributor.enabled
              : contributor.reviewStatus === "pending"
                ? false
                : !contributor.enabled;
            if (await contributor.update(enabled)) {
              showToast(
                enabled
                  ? isAdmin
                    ? "Contributor enabled."
                    : "Contributor request sent for admin approval."
                  : "Contributor access disabled.",
                "success"
              );
            }
          }}
          className="flex w-full items-center justify-between gap-4 text-left disabled:cursor-not-allowed disabled:opacity-50"
        >
          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#37BD6B]" />
            <div>
              <p className="text-sm font-semibold text-[#1C1C1E]">
                Contributor
              </p>
              <p
                id="contributor-description"
                className="mt-0.5 text-xs text-[#768190]"
              >
                Contribute scooter parking locations to Spark.
              </p>
            </div>
          </div>
          <span
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
              contributor.enabled || contributor.reviewStatus === "pending"
                ? "bg-[#37BD6B]"
                : "bg-[#E0E5E9]"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-full bg-[#F3F5F7] transition-transform ${
                contributor.enabled || contributor.reviewStatus === "pending"
                  ? "translate-x-6"
                  : "translate-x-1"
              }`}
            />
          </span>
        </button>
        {contributor.reviewStatus === "pending" && (
          <p className="text-xs font-medium text-[#247C4A]">
            Approval pending. Turn this off to cancel your request.
          </p>
        )}
        {contributor.reviewStatus === "rejected" && (
          <p className="text-xs text-[#C43C3C]">
            Your request was declined. You may submit a new request.
          </p>
        )}
        {contributor.error && (
          <p role="alert" className="text-xs text-[#F06464]">
            {contributor.error}
          </p>
        )}
        {!contributor.loading && !contributor.userId && !contributor.error && (
          <Link
            href="/login"
            className="inline-block text-xs font-semibold text-[#37BD6B]"
          >
            Sign in to become a contributor
          </Link>
        )}
      </section>

      {/* 5. Terms of Service & Privacy Policy */}
      <section className="overflow-hidden rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA] divide-y divide-[#E0E5E9]">
        <Link
          href="/legal?tab=terms"
          className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-[#F3F5F7]"
        >
          <div className="flex items-center gap-2.5">
            <FileText className="h-4 w-4 shrink-0 text-[#37BD6B]" />
            <span className="text-sm font-semibold text-[#1C1C1E]">
              Terms of Service
            </span>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#768190]" />
        </Link>

        <Link
          href="/legal?tab=privacy"
          className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-[#F3F5F7]"
        >
          <div className="flex items-center gap-2.5">
            <Shield className="h-4 w-4 shrink-0 text-[#37BD6B]" />
            <span className="text-sm font-semibold text-[#1C1C1E]">
              Privacy Policy
            </span>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#768190]" />
        </Link>
      </section>

      {/* Install App (PWA iOS & Android) */}
      <section className="rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA] p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#1C1C1E]">
          <Smartphone className="h-4 w-4 text-[#37BD6B]" />
          <span>Install App (iOS & Android)</span>
        </div>
        {isStandalone ? (
          <p className="text-xs text-[#37BD6B]">
            SKUTERRAN is already installed and running as an app.
          </p>
        ) : canInstallAndroid ? (
          <button
            type="button"
            onClick={() => void promptAndroidInstall()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#37BD6B] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#37BD6B]"
          >
            <Download className="h-4 w-4" />
            <span>Install to Home Screen</span>
          </button>
        ) : isIosSafari ? (
          <button
            type="button"
            onClick={openIosGuide}
            className="inline-flex items-center gap-2 rounded-xl bg-[#37BD6B] px-4 py-2.5 text-xs font-bold text-white"
          >
            <Download className="h-4 w-4" />
            <span>How to Install on iPhone / iPad</span>
          </button>
        ) : (
          <p className="text-xs text-[#768190]">
            Open in Chrome (Android) and select <strong>Install App</strong>,
            or in Safari (iOS) and select{" "}
            <strong>Share → Add to Home Screen</strong>.
          </p>
        )}
      </section>

      {/* Privacy & Delete All History (restricted to ghffrnyrms@gmail.com) */}
      {canDeleteHistory && (
        <section className="rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA] p-4 space-y-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#1C1C1E]">
            <Shield className="h-4 w-4 text-[#37BD6B]" />
            <span>Privacy & Location Data</span>
          </div>
          <p className="text-xs text-[#768190]">
            Your GPS location data and trip history are protected by Row Level
            Security (RLS) and can only be accessed by your own account.
          </p>
          <button
            onClick={() => setConfirmDeleteHistory(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#F06464]/40 bg-[#F06464]/10 px-4 py-2.5 text-xs font-semibold text-[#F06464] hover:bg-[#F06464]/20"
          >
            <Trash2 className="h-4 w-4" />
            <span>Delete All Trip History</span>
          </button>
        </section>
      )}

      {/* Logout */}
      <div>
        <button
          onClick={handleLogout}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#F06464]/40 bg-[#F06464]/5 px-4 py-2.5 text-sm font-semibold text-[#C43C3C]"
        >
          <LogOut className="h-4 w-4" />
          <span>Log Out</span>
        </button>
      </div>

      {canDeleteHistory && confirmDeleteHistory && (
        <div className="page-gutter fixed inset-0 z-[1200] flex items-center justify-center bg-black/75 py-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA] p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#1C1C1E]">
              Delete All History?
            </h3>
            <p className="text-sm text-[#768190]">
              This action will permanently delete all your trip history and
              cannot be undone.
            </p>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                onClick={() => setConfirmDeleteHistory(false)}
                className="rounded-xl border border-[#E0E5E9] bg-[#E7EAEE] py-2.5 text-sm font-medium text-[#1C1C1E]"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteHistory}
                className="rounded-xl bg-[#F06464] py-2.5 text-sm font-semibold text-white"
              >
                Delete All
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
