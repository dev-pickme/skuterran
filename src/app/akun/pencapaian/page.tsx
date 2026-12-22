"use client";

import React, { useEffect, useState } from "react";
import { Award, CheckCircle2, Lock } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useUserSettings } from "@/hooks/useUserSettings";
import { getAchievements } from "@/lib/achievements";
import type { Trip } from "@/types/database";

export default function PencapaianPage() {
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";

  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadTrips = async () => {
      if (!isSupabaseConfigured()) {
        setLoading(false);
        return;
      }
      try {
        const supabase = createClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const user = session?.user;
        if (!user) return;

        const { data } = await supabase
          .from("trips")
          .select("*")
          .eq("user_id", user.id)
          .eq("status", "completed");

        if (data) setTrips(data as Trip[]);
      } finally {
        setLoading(false);
      }
    };
    void loadTrips();
  }, []);

  const totalDistM = trips.reduce((acc, t) => acc + (t.total_distance_m || 0), 0);
  const totalDurS = trips.reduce(
    (acc, t) => acc + (t.total_duration_seconds || 0),
    0
  );
  const maxSpeedKmh = trips.reduce(
    (max, t) => Math.max(max, t.max_speed_kmh || 0),
    0
  );

  const achievements = getAchievements({
    totalDistM,
    totalDurS,
    tripCount: trips.length,
    maxSpeedKmh,
    isEn,
  });
  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const overallPct = Math.round((unlockedCount / achievements.length) * 100);

  return (
    <AppShell hideNav>
      <div className="page-section-stack">
        <PageHeader
          backHref="/akun"
          backLabel={isEn ? "Back to Account" : "Kembali ke Akun"}
          title={isEn ? "Achievements" : "Pencapaian"}
        />

        {/* Overall Progress Card */}
        <div className="rounded-2xl border border-[#282E38] bg-[#15191F] p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#F5F7FA]">
              {isEn ? "Total Progress" : "Progres Keseluruhan"}
            </span>
            <span className="font-bold text-[#B6FF29]">
              {unlockedCount}/{achievements.length}{" "}
              {isEn ? "Unlocked" : "Terbuka"}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#0B0D10]">
            <div
              className="h-full rounded-full bg-[#B6FF29] transition-all"
              style={{ width: `${overallPct}%` }}
            />
          </div>
        </div>

        {/* Detailed List */}
        {loading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-2xl border border-[#282E38] bg-[#15191F]"
              />
            ))}
          </div>
        ) : (
          <div className="space-y-2.5">
            {achievements.map((ach) => (
              <div
                key={ach.id}
                className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                  ach.unlocked
                    ? "border-[#B6FF29]/40 bg-[#B6FF29]/10"
                    : "border-[#282E38] bg-[#15191F]"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        ach.unlocked
                          ? "bg-[#B6FF29] text-[#0B0D10]"
                          : "bg-[#1C222B] text-[#929AA5]"
                      }`}
                    >
                      <Award className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#F5F7FA]">
                        {ach.title}
                      </p>
                      <p className="text-xs text-[#929AA5]">{ach.desc}</p>
                    </div>
                  </div>

                  {ach.unlocked ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#B6FF29] px-2.5 py-0.5 text-xs font-bold text-[#0B0D10]">
                      <CheckCircle2 className="h-3 w-3" />
                      <span>{isEn ? "Unlocked" : "Terbuka"}</span>
                    </span>
                  ) : (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#282E38] bg-[#0B0D10] px-2.5 py-0.5 text-xs font-medium text-[#929AA5]">
                      <Lock className="h-3 w-3" />
                      <span>{isEn ? "Locked" : "Terkunci"}</span>
                    </span>
                  )}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs text-[#929AA5]">
                    <span>{ach.progressText}</span>
                    <span className="tabular-nums font-semibold">
                      {ach.progressPct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0B0D10]">
                    <div
                      className={`h-full rounded-full transition-all ${
                        ach.unlocked ? "bg-[#B6FF29]" : "bg-[#929AA5]/40"
                      }`}
                      style={{ width: `${ach.progressPct}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
