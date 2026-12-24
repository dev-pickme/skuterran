"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Trophy } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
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
    <AppShell hideNav>
      <div className="page-section-stack pb-[calc(env(safe-area-inset-bottom)+24px)]">
        <PageHeader
          backHref="/home"
          backLabel={isEn ? "Back to Home" : "Kembali ke Home"}
          title={isEn ? "Leaderboard" : "Peringkat"}
        />
        <div>
        <div className="grid grid-cols-2 rounded-xl border border-[#E6EAEF] bg-white p-1.5 shadow-[0_2px_8px_rgba(28,28,30,0.03)]">
          {(["current", "previous"] as const).map(value => (
            <button key={value} type="button" onClick={() => setScope(value)} aria-pressed={scope === value}
              className={`h-8 rounded-lg px-4 text-xs font-bold transition-colors ${scope === value ? "bg-[#37BD6B] text-white" : "text-[#768190] hover:text-[#1C1C1E]"}`}>
              {value === "current" ? (isEn ? "This Month" : "Bulan Ini") : (isEn ? "Last Month" : "Bulan Lalu")}
            </button>
          ))}
        </div>
        <div className="mb-3 mt-6 flex flex-wrap items-center gap-3 text-xs font-bold leading-[normal]">
          <span className="capitalize text-[#1C1C1E]">{range.label}</span>
          <span className="text-[#37BD6B]">·</span>
          <span className="text-[#37BD6B]">{scope === "current" ? (isEn ? `Reset in ${range.daysUntilReset}d` : `Reset ${range.daysUntilReset} hari lagi`) : (isEn ? "Final Results" : "Hasil Final")}</span>
        </div>
        {errorMsg ? <p className="rounded-xl border border-[#F06464]/40 bg-[#F06464]/10 p-3 text-sm text-[#F06464]">{errorMsg}</p>
          : loading ? <div className="space-y-3">{Array.from({ length: 5 }, (_, i) => <div key={i} className="h-[72px] animate-pulse rounded-xl bg-[#FAFAFA]" />)}</div>
          : entries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E0E5E9] p-6 text-center text-sm text-[#768190]">
              <Trophy className="mx-auto mb-3 h-8 w-8" />
              {isEn ? "No trips recorded this month." : "Belum ada perjalanan bulan ini."}
            </div>
          ) : (
            <div className="space-y-3">
              {entries.map(item => {
                const dist = formatDistance(item.total_distance_m, settings.distance_unit);
                const isMe = item.user_id === currentUserId;
                return (
                  <div key={item.user_id} className="flex min-h-[72px] items-center gap-2.5 rounded-2xl border border-[#E6EAEF] bg-white px-3 py-2.5 shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
                    <span className="w-7 shrink-0 text-sm font-bold tabular-nums text-[#37BD6B]">#{item.rank}</span>
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <p className="truncate text-xs font-bold leading-4 text-[#1C1C1E]">{item.username}</p>
                        {isMe && <span className="shrink-0 rounded-lg border border-[#37BD6B] bg-[#37BD6B]/20 px-1.5 py-0.5 text-[10px] font-bold leading-3 text-[#37BD6B]">{isEn ? "YOU" : "ANDA"}</span>}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs leading-4 text-[#1C1C1E]/70">
                        <span>{item.total_trips} trip</span><span>·</span>
                        <span className="inline-flex items-center gap-0.5"><img src="/figma/latest/7ca53feacc1386f3.svg" alt="" width="12" height="12" />{formatDuration(item.total_duration_seconds)}</span>
                      </div>
                    </div>
                    <p className="shrink-0 whitespace-nowrap text-sm font-bold tabular-nums text-[#1C1C1E]">{dist.value} <span className="text-xs text-[#37BD6B]">{dist.unitLabel}</span></p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
