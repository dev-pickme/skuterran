"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Sliders,
  Navigation,
  Shield,
  LogOut,
  Smartphone,
  Download,
  FileText,
  ChevronRight,
  UserCog,
  Bookmark,
  Sparkles,
  Lock,
} from "lucide-react";
import { useContributor } from "@/hooks/useContributor";
import { useSkuterranAdmin } from "@/hooks/useSkuterranAdmin";
import { usePwaInstall } from "@/components/pwa/PwaInstallProvider";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/Toast";

export function AccountSettingsPanel() {
  const router = useRouter();
  const contributor = useContributor();
  const { isAdmin } = useSkuterranAdmin();
  const { showToast } = useToast();
  const {
    canInstallAndroid,
    isIosSafari,
    isStandalone,
    promptAndroidInstall,
    openIosGuide,
  } = usePwaInstall();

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
      {/* Account */}
      <div className="space-y-2">
        <p className="px-1 text-xs font-semibold uppercase tracking-wider text-[#768190]">
          Account
        </p>
        <section className="overflow-hidden rounded-2xl border border-[#E6EAEF] bg-white shadow-[0_2px_10px_rgba(28,28,30,0.03)] divide-y divide-[#E6EAEF]">
          <Link
            href="/setting/account"
            className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-[#F3F5F7]"
          >
            <div className="flex items-center gap-2.5">
              <Sliders className="h-4 w-4 shrink-0 text-[#37BD6B]" />
              <div>
                <p className="text-sm font-semibold text-[#1C1C1E]">
                  Account Settings
                </p>
                <p className="text-xs text-[#768190]">
                  Distance and speed display units
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-[#768190]" />
          </Link>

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
      </div>

      {/* Preferences */}
      <div className="space-y-2">
        <p className="px-1 text-xs font-semibold uppercase tracking-wider text-[#768190]">
          Preferences
        </p>
        <section className="overflow-hidden rounded-2xl border border-[#E6EAEF] bg-white shadow-[0_2px_10px_rgba(28,28,30,0.03)] divide-y divide-[#E6EAEF]">
          <Link
            href="/setting/map"
            className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-[#F3F5F7]"
          >
            <div className="flex items-center gap-2.5">
              <Navigation className="h-4 w-4 shrink-0 text-[#37BD6B]" />
              <div>
                <p className="text-sm font-semibold text-[#1C1C1E]">
                  Map Settings
                </p>
                <p className="text-xs text-[#768190]">
                  GPS accuracy, navigation, and saved places
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-[#768190]" />
          </Link>

          <div id="contributor" className="p-4 space-y-2">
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
            {!contributor.loading &&
              !contributor.userId &&
              !contributor.error && (
                <Link
                  href="/login"
                  className="inline-block text-xs font-semibold text-[#37BD6B]"
                >
                  Sign in to become a contributor
                </Link>
              )}
          </div>
        </section>
      </div>

      {/* Privacy & Legal */}
      <div className="space-y-2">
        <p className="px-1 text-xs font-semibold uppercase tracking-wider text-[#768190]">
          Privacy & Legal
        </p>
        <section className="overflow-hidden rounded-2xl border border-[#E6EAEF] bg-white shadow-[0_2px_10px_rgba(28,28,30,0.03)] divide-y divide-[#E6EAEF]">
          {canDeleteHistory && (
            <Link
              href="/setting/privacy"
              className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-[#F3F5F7]"
            >
              <div className="flex items-center gap-2.5">
                <Lock className="h-4 w-4 shrink-0 text-[#37BD6B]" />
                <div>
                  <p className="text-sm font-semibold text-[#1C1C1E]">
                    Privacy & Location
                  </p>
                  <p className="text-xs text-[#768190]">
                    Location data protection and trip history
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#768190]" />
            </Link>
          )}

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
      </div>

      {/* Install App (PWA iOS & Android) */}
      <section className="rounded-2xl border border-[#E6EAEF] bg-white p-4 space-y-3 shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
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
    </div>
  );
}
