"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Trophy } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useUserSettings } from "@/hooks/useUserSettings";
import { formatDistance, formatDuration } from "@/lib/geo";
import type { LeaderboardEntry } from "@/types/database";

type MonthScope = "current" | "previous";

function getMonthRange(scope: MonthScope, isEn: boolean): {
  startIso: string;
  endIso: string;
  label: string;
  daysUntilReset: number;
} {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();

  const start =
    scope === "current"
      ? new Date(year, month, 1, 0, 0, 0, 0)
      : new Date(year, month - 1, 1, 0, 0, 0, 0);

  const end =
    scope === "current"
      ? new Date(year, month + 1, 1, 0, 0, 0, 0)
      : new Date(year, month, 1, 0, 0, 0, 0);

  const label = start.toLocaleDateString(isEn ? "en-US" : "id-ID", {
    month: "long",
    year: "numeric",
  });

  const nextReset = new Date(year, month + 1, 1, 0, 0, 0, 0);
  const daysUntilReset = Math.max(
    1,
    Math.ceil((nextReset.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
  );

  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
    label,
    daysUntilReset,
  };
}

export default function PeringkatPage() {
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";
  const [scope, setScope] = useState<MonthScope>("current");
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const range = useMemo(() => getMonthRange(scope, isEn), [scope, isEn]);

  const loadLeaderboard = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setErrorMsg(
        isEn
          ? "Supabase is not configured in environment variables."
          : "Supabase belum dikonfigurasi pada environment variables."
      );
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const supabase = createClient();
      const [{ data: { session } }, { data, error }] = await Promise.all([
        supabase.auth.getSession(),
        supabase.rpc("get_monthly_leaderboard", { p_start: range.startIso, p_end: range.endIso }),
      ]);
      setCurrentUserId(session?.user.id ?? null);

      if (error) {
        setErrorMsg(
          isEn
            ? `Failed to load leaderboard: ${error.message}`
            : `Gagal memuat peringkat: ${error.message}. Pastikan migrasi 0003_leaderboard_rpc.sql sudah dijalankan di Supabase.`
        );
        setEntries([]);
      } else {
        setEntries((data as LeaderboardEntry[]) || []);
      }
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "Gagal memuat peringkat.");
    } finally {
      setLoading(false);
    }
  }, [range.startIso, range.endIso, isEn]);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  return (
    <AppShell fullBleed>
      <div className="mx-auto w-full max-w-[402px] px-6 pb-[calc(env(safe-area-inset-bottom)+9rem)] pt-[calc(env(safe-area-inset-top)+44px)]">
        <header className="mb-3 flex h-[50px] items-center">
          <h1 className="text-[19px] font-bold text-[#FEFFFF]">{isEn ? "Leaderboard" : "Peringkat"}</h1>
        </header>
        <div className="grid grid-cols-2 rounded-xl bg-[#14181E] p-1.5">
          {(["current", "previous"] as const).map(value => (
            <button key={value} type="button" onClick={() => setScope(value)} aria-pressed={scope === value}
              className={`h-8 rounded-lg px-4 text-xs font-bold ${scope === value ? "bg-[#B6FF29] text-[#14181E]" : "text-[#FEFFFF]/70"}`}>
              {value === "current" ? (isEn ? "This Month" : "Bulan Ini") : (isEn ? "Last Month" : "Bulan Lalu")}
            </button>
          ))}
        </div>
        <div className="mb-3 mt-6 flex flex-wrap items-center gap-3 text-xs font-bold leading-[normal]">
          <span className="capitalize text-[#FEFFFF]">{range.label}</span>
          <span className="text-[#B6FF29]">·</span>
          <span className="text-[#B6FF29]">{scope === "current" ? (isEn ? `Reset in ${range.daysUntilReset}d` : `Reset ${range.daysUntilReset} hari lagi`) : (isEn ? "Final Results" : "Hasil Final")}</span>
        </div>
        {errorMsg ? <p className="rounded-xl border border-[#F06464]/40 bg-[#F06464]/10 p-3 text-sm text-[#F06464]">{errorMsg}</p>
          : loading ? <div className="space-y-3">{Array.from({ length: 5 }, (_, i) => <div key={i} className="h-[72px] animate-pulse rounded-xl bg-[#14181E]" />)}</div>
          : entries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#282E38] p-6 text-center text-sm text-[#929AA5]">
              <Trophy className="mx-auto mb-3 h-8 w-8" />
              {isEn ? "No trips recorded this month." : "Belum ada perjalanan bulan ini."}
            </div>
          ) : (
            <div className="space-y-3">
              {entries.map(item => {
                const dist = formatDistance(item.total_distance_m, settings.distance_unit);
                const isMe = item.user_id === currentUserId;
                return (
                  <div key={item.user_id} className="flex min-h-[72px] items-center gap-3 rounded-xl border border-[#282E38] bg-[#14181E] p-3">
                    <span className="shrink-0 text-base font-bold text-[#B6FF29]">#{item.rank}</span>
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-base font-bold leading-5 text-[#FEFFFF]">{item.username}</p>
                        {isMe && <span className="shrink-0 rounded-xl border border-[#B6FF29] bg-[#B6FF29]/20 px-2 py-0.5 text-[10px] font-bold leading-[normal] text-[#B6FF29]">{isEn ? "YOU" : "ANDA"}</span>}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs leading-[normal] text-[#FEFFFF]/70">
                        <span>{item.total_trips} trip</span><span>·</span>
                        <span className="inline-flex items-center gap-0.5"><img src="/figma/latest/7ca53feacc1386f3.svg" alt="" width="12" height="12" />{formatDuration(item.total_duration_seconds)}</span>
                      </div>
                    </div>
                    <p className="shrink-0 text-base font-bold text-[#FEFFFF]">{dist.value} <span className="text-xs text-[#B6FF29]">{dist.unitLabel}</span></p>
                  </div>
                );
              })}
            </div>
          )}
      </div>
    </AppShell>
  );
}
