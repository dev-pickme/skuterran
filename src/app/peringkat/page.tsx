"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Share2, Trophy } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  ShareLeaderboardModal,
  type LeaderboardPeriod,
} from "@/components/peringkat/ShareLeaderboardModal";
import { getCurrentWeekRange } from "@/lib/eco-stats";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useUserSettings } from "@/hooks/useUserSettings";
import { formatDistance, formatDuration } from "@/lib/geo";
import type { LeaderboardEntry } from "@/types/database";

interface PeriodRangeMeta {
  startIso: string;
  endIso: string;
  label: string;
  periodTitle: string;
  filenameSlug: string;
  daysUntilReset: number;
  isFinal: boolean;
}

function getPeriodRange(scope: LeaderboardPeriod, isEn: boolean): PeriodRangeMeta {
  const now = new Date();
  const locale = isEn ? "en-US" : "id-ID";

  if (scope === "weekly") {
    const { startIso, endIso } = getCurrentWeekRange();
    const start = new Date(startIso);
    const endInclusive = new Date(new Date(endIso).getTime() - 1);
    const startFmt = start.toLocaleDateString(locale, {
      month: "short",
      day: "numeric",
    });
    const endFmt = endInclusive.toLocaleDateString(locale, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    const daysUntilReset = Math.max(
      1,
      Math.ceil((new Date(endIso).getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
    );
    return {
      startIso,
      endIso,
      label: `${startFmt} – ${endFmt}`,
      periodTitle: isEn ? "Weekly Ranking" : "Peringkat Mingguan",
      filenameSlug: `weekly-${start.toISOString().slice(0, 10)}`,
      daysUntilReset,
      isFinal: false,
    };
  }

  const year = now.getFullYear();
  const month = now.getMonth();
  const start =
    scope === "monthly"
      ? new Date(year, month, 1, 0, 0, 0, 0)
      : new Date(year, month - 1, 1, 0, 0, 0, 0);
  const end =
    scope === "monthly"
      ? new Date(year, month + 1, 1, 0, 0, 0, 0)
      : new Date(year, month, 1, 0, 0, 0, 0);

  const label = start.toLocaleDateString(locale, {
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
    periodTitle: isEn ? "Monthly Ranking" : "Peringkat Bulanan",
    filenameSlug: `monthly-${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}`,
    daysUntilReset,
    isFinal: scope === "last_month",
  };
}

function getRankBadgeClass(rank: number): string {
  if (rank === 1) return "bg-amber-500/15 text-amber-600";
  if (rank === 2) return "bg-slate-400/15 text-slate-600";
  if (rank === 3) return "bg-orange-500/15 text-orange-600";
  return "bg-[#37BD6B]/12 text-[#37BD6B]";
}

export default function PeringkatPage() {
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";

  const [scope, setScope] = useState<LeaderboardPeriod>("weekly");
  const [entriesMap, setEntriesMap] = useState<
    Partial<Record<LeaderboardPeriod, LeaderboardEntry[]>>
  >({});
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  const rangeByScope = useMemo(
    () => ({
      weekly: getPeriodRange("weekly", isEn),
      monthly: getPeriodRange("monthly", isEn),
      last_month: getPeriodRange("last_month", isEn),
    }),
    [isEn]
  );

  const range = rangeByScope[scope];

  const fetchScopeEntries = useCallback(
    async (targetScope: LeaderboardPeriod): Promise<LeaderboardEntry[]> => {
      if (!isSupabaseConfigured()) return [];
      const targetRange = rangeByScope[targetScope];
      const supabase = createClient();
      const { data, error } = await supabase.rpc("get_monthly_leaderboard", {
        p_start: targetRange.startIso,
        p_end: targetRange.endIso,
      });
      if (error) {
        throw new Error(error.message);
      }
      const list = (data as LeaderboardEntry[]) || [];
      setEntriesMap((prev) => ({ ...prev, [targetScope]: list }));
      return list;
    },
    [rangeByScope]
  );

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
      const [{ data: { session } }, list] = await Promise.all([
        supabase.auth.getSession(),
        fetchScopeEntries(scope),
      ]);
      setCurrentUserId(session?.user.id ?? null);
      setEntriesMap((prev) => ({ ...prev, [scope]: list }));
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : "Failed to load leaderboard.";
      setErrorMsg(
        isEn
          ? `Failed to load leaderboard: ${msg}`
          : `Gagal memuat peringkat: ${msg}`
      );
    } finally {
      setLoading(false);
    }
  }, [fetchScopeEntries, scope, isEn]);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  const entries = entriesMap[scope] ?? [];

  return (
    <AppShell hideNav>
      <div className="page-section-stack">
        <PageHeader
          backHref="/home"
          backLabel={isEn ? "Back to Home" : "Kembali ke Home"}
          title={isEn ? "Leaderboard" : "Peringkat"}
          right={
            <button
              type="button"
              disabled={loading || entries.length === 0}
              onClick={() => setShareOpen(true)}
              aria-label={isEn ? "Share leaderboard image" : "Bagikan gambar peringkat"}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#37BD6B] px-3 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#2EA65D] disabled:opacity-40"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>{isEn ? "Share" : "Bagikan"}</span>
            </button>
          }
        />

        <div>
          <div className="grid grid-cols-3 rounded-xl border border-[#E6EAEF] bg-white p-1.5 shadow-[0_2px_8px_rgba(28,28,30,0.03)]">
            {(
              [
                { id: "weekly" as const, label: isEn ? "Weekly" : "Mingguan" },
                { id: "monthly" as const, label: isEn ? "This Month" : "Bulan Ini" },
                { id: "last_month" as const, label: isEn ? "Last Month" : "Bulan Lalu" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setScope(item.id)}
                aria-pressed={scope === item.id}
                className={`h-8 rounded-lg px-2 text-xs font-bold transition-colors ${
                  scope === item.id
                    ? "bg-[#37BD6B] text-white"
                    : "text-[#768190] hover:text-[#1C1C1E]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="mb-3 mt-5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold leading-[normal]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="capitalize text-[#1C1C1E]">{range.label}</span>
              <span className="text-[#37BD6B]">·</span>
              <span className="text-[#37BD6B]">
                {range.isFinal
                  ? isEn
                    ? "Final Results"
                    : "Hasil Final"
                  : isEn
                  ? `Reset in ${range.daysUntilReset}d`
                  : `Reset ${range.daysUntilReset} hari lagi`}
              </span>
            </div>
          </div>

          {errorMsg ? (
            <p className="rounded-2xl border border-[#F06464]/40 bg-[#F06464]/10 p-3.5 text-sm text-[#F06464]">
              {errorMsg}
            </p>
          ) : loading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }, (_, i) => (
                <div
                  key={i}
                  className="h-[72px] animate-pulse rounded-2xl border border-[#E6EAEF] bg-white"
                />
              ))}
            </div>
          ) : entries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#E6EAEF] bg-white p-8 text-center text-sm text-[#768190] shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
              <Trophy className="mx-auto mb-3 h-8 w-8 text-[#768190]" />
              {scope === "weekly"
                ? isEn
                  ? "No trips recorded this week."
                  : "Belum ada perjalanan minggu ini."
                : isEn
                ? "No trips recorded this month."
                : "Belum ada perjalanan bulan ini."}
            </div>
          ) : (
            <div className="space-y-3">
              {entries.map((item) => {
                const dist = formatDistance(
                  item.total_distance_m,
                  settings.distance_unit
                );
                const isMe = item.user_id === currentUserId;
                const rankNum = Number(item.rank);
                return (
                  <div
                    key={item.user_id}
                    className={`flex min-h-[72px] items-center gap-3 rounded-2xl border px-3.5 py-2.5 shadow-[0_2px_10px_rgba(28,28,30,0.03)] ${
                      isMe
                        ? "border-[#37BD6B]/50 bg-[#37BD6B]/[0.05]"
                        : "border-[#E6EAEF] bg-white"
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold tabular-nums ${getRankBadgeClass(
                        rankNum
                      )}`}
                    >
                      #{rankNum}
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <p className="truncate text-xs font-bold leading-4 text-[#1C1C1E]">
                          {item.username}
                        </p>
                        {isMe && (
                          <span className="shrink-0 rounded-md border border-[#37BD6B] bg-[#37BD6B]/15 px-1.5 py-0.5 text-[10px] font-bold leading-3 text-[#248A4D]">
                            {isEn ? "YOU" : "ANDA"}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs leading-4 text-[#768190]">
                        <span>
                          {item.total_trips}{" "}
                          {Number(item.total_trips) === 1 ? "trip" : "trips"}
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src="/figma/latest/7ca53feacc1386f3.svg"
                            alt=""
                            width="12"
                            height="12"
                          />
                          {formatDuration(item.total_duration_seconds)}
                        </span>
                      </div>
                    </div>
                    <p className="shrink-0 whitespace-nowrap text-sm font-bold tabular-nums text-[#1C1C1E]">
                      {dist.value}{" "}
                      <span className="text-xs text-[#37BD6B]">
                        {dist.unitLabel}
                      </span>
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {shareOpen && (
        <ShareLeaderboardModal
          initialScope={scope}
          currentUserId={currentUserId}
          entriesByScope={entriesMap}
          rangeByScope={rangeByScope}
          distanceUnit={settings.distance_unit}
          isEn={isEn}
          onFetchScope={fetchScopeEntries}
          onClose={() => setShareOpen(false)}
        />
      )}
    </AppShell>
  );
}
