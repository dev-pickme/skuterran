"use client";

import React from "react";
import { Sliders } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useToast } from "@/components/ui/Toast";

export default function AccountUnitSettingsPage() {
  const { settings, updateSettings } = useUserSettings();
  const { showToast } = useToast();

  const handleSettingChange = async (
    patch: Parameters<typeof updateSettings>[0],
    message: string
  ) => {
    const ok = await updateSettings(patch);
    if (ok) showToast(message, "success");
  };

  return (
    <AppShell hideNav>
      <div className="space-y-4">
        <PageHeader
          backHref="/setting"
          backLabel="Back to Settings"
          title="Account Settings"
        />

        <section className="rounded-2xl border border-[#E6EAEF] bg-white p-4 space-y-4 shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#1C1C1E]">
            <Sliders className="h-4 w-4 text-[#37BD6B]" />
            <span>Units & Display</span>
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
                className="w-full rounded-xl border border-[#E6EAEF] bg-[#F3F5F7] px-3 py-2.5 text-sm text-[#1C1C1E] focus:border-[#37BD6B] focus:bg-white focus:outline-none"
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
                className="w-full rounded-xl border border-[#E6EAEF] bg-[#F3F5F7] px-3 py-2.5 text-sm text-[#1C1C1E] focus:border-[#37BD6B] focus:bg-white focus:outline-none"
              >
                <option value="kmh">KM/H</option>
                <option value="mph">MPH</option>
              </select>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
