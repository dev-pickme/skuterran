"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, MapPin, Navigation } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useToast } from "@/components/ui/Toast";
import {
  readLockScreenKeepAlive,
  writeLockScreenKeepAlive,
} from "@/lib/background-keepalive";

export default function MapSettingsPage() {
  const { settings, updateSettings } = useUserSettings();
  const { showToast } = useToast();
  const [lockKeepAlive, setLockKeepAlive] = useState(true);

  useEffect(() => {
    setLockKeepAlive(readLockScreenKeepAlive());
  }, []);

  const handleToggleLockKeepAlive = () => {
    const next = !lockKeepAlive;
    setLockKeepAlive(next);
    writeLockScreenKeepAlive(next);
    showToast("Settings saved.", "success");
  };

  const handleToggle = async (
    key: "keep_screen_active" | "voice_navigation",
    value: boolean
  ) => {
    const ok = await updateSettings({ [key]: value });
    if (ok) showToast("Settings saved.", "success");
  };

  const handleAccuracyChange = async (
    gps_accuracy_preference: "high" | "balanced"
  ) => {
    const ok = await updateSettings({ gps_accuracy_preference });
    if (ok) {
      showToast(
        `GPS accuracy changed to ${
          gps_accuracy_preference === "high" ? "High Accuracy" : "Balanced"
        }.`,
        "success"
      );
    }
  };

  return (
    <AppShell hideNav>
      <div className="space-y-4">
        <PageHeader
          backHref="/setting"
          backLabel="Back to Settings"
          title="Map Settings"
        />

        <section className="rounded-2xl border border-[#E6EAEF] bg-white p-4 space-y-4 shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#1C1C1E]">
            <Navigation className="h-4 w-4 text-[#37BD6B]" />
            <span>GPS & Navigation</span>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#768190]">
              GPS Accuracy (Filtering)
            </label>
            <select
              value={settings.gps_accuracy_preference}
              onChange={(e) =>
                void handleAccuracyChange(
                  e.target.value as "high" | "balanced"
                )
              }
              className="w-full rounded-xl border border-[#E6EAEF] bg-[#F3F5F7] px-3 py-2.5 text-sm text-[#1C1C1E] focus:border-[#37BD6B] focus:bg-white focus:outline-none"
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
                  onClick={() => void handleToggle(item.key, !enabled)}
                  className="flex w-full items-center justify-between gap-4 rounded-xl border border-[#E6EAEF] bg-[#F3F5F7] p-3.5 text-left transition-colors active:bg-[#E7EAEE]"
                >
                  <div>
                    <p className="text-sm font-medium text-[#1C1C1E]">
                      {item.label}
                    </p>
                    <p className="text-xs text-[#768190]">{item.desc}</p>
                  </div>
                  <span
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      enabled ? "bg-[#37BD6B]" : "bg-[#D0D6DD]"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                        enabled ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              role="switch"
              aria-checked={lockKeepAlive}
              onClick={handleToggleLockKeepAlive}
              className="flex w-full items-center justify-between gap-4 rounded-xl border border-[#E6EAEF] bg-[#F3F5F7] p-3.5 text-left transition-colors active:bg-[#E7EAEE]"
            >
              <div>
                <p className="text-sm font-medium text-[#1C1C1E]">
                  Lock-Screen Keep-Alive
                </p>
                <p className="text-xs text-[#768190]">
                  Run a silent media session during rides to keep tracking alive on Android/desktop when the screen locks (may pause other music). On iOS Safari, keeping the screen unlocked helps prevent OS GPS sleep.
                </p>
              </div>
              <span
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  lockKeepAlive ? "bg-[#37BD6B]" : "bg-[#D0D6DD]"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                    lockKeepAlive ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </span>
            </button>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-[#E6EAEF] bg-white shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
          <Link
            href="/tracking/addresses?from=setting-map"
            className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-[#F3F5F7]"
          >
            <div className="flex items-center gap-2.5">
              <MapPin className="h-4 w-4 shrink-0 text-[#37BD6B]" />
              <div>
                <p className="text-sm font-semibold text-[#1C1C1E]">
                  Saved Places
                </p>
                <p className="text-xs text-[#768190]">
                  Manage saved destination addresses
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-[#768190]" />
          </Link>
        </section>
      </div>
    </AppShell>
  );
}
