"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Trophy,
  Medal,
  RefreshCw,
  Clock,
  Route as RouteIcon,
  User,
  Calendar,
} from "lucide-react";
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

function AvatarBadge({
  url,
  username,
  highlight = false,
}: {
  url: string | null;
  username: string;
  highlight?: boolean;
}) {
  if (url) {
    return (
      <img
        src={url}
        alt={username}
        className={`h-10 w-10 shrink-0 rounded-xl object-cover border ${
          highlight ? "border-[#B8F36B]" : "border-[#282E38]"
        }`}
      />
    );
  }
  const initial = (username || "R").charAt(0).toUpperCase();
  return (
    <div
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-sm font-bold ${
        highlight
          ? "border-[#B8F36B]/50 bg-[#B8F36B]/15 text-[#B8F36B]"
          : "border-[#282E38] bg-[#1C222B] text-[#F5F7FA]"
      }`}
    >
      {initial || <User className="h-4 w-4" />}
    </div>
  );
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

  const myEntry = useMemo(
    () => entries.find((e) => e.user_id === currentUserId) ?? null,
    [entries, currentUserId]
  );

  const topThree = entries.slice(0, 3);

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header */}
        <div className="sticky top-[calc(env(safe-area-inset-top)+0.25rem)] md:top-0 z-30 -mx-3.5 px-3.5 sm:-mx-6 sm:px-6 py-2 bg-[#0B0D10]/90 backdrop-blur-md flex items-center justify-between gap-3">
          <h1 className="text-xl font-bold tracking-tight text-[#F5F7FA] sm:text-2xl">
            {isEn ? "Leaderboard" : "Peringkat"}
          </h1>

          <button
            onClick={() => void loadLeaderboard()}
            disabled={loading}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#282E38] bg-[#15191F] text-[#929AA5] hover:text-[#F5F7FA] disabled:opacity-50"
            aria-label={isEn ? "Reload leaderboard" : "Muat ulang peringkat"}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {/* Month Switcher + Reset Notice */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="grid grid-cols-2 rounded-xl border border-[#282E38] bg-[#15191F] p-1 sm:w-auto">
            <button
              type="button"
              onClick={() => setScope("current")}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                scope === "current"
                  ? "bg-[#B8F36B] text-[#0B0D10]"
                  : "text-[#929AA5] hover:text-[#F5F7FA]"
              }`}
            >
              {isEn ? "This Month" : "Bulan Ini"}
            </button>
            <button
              type="button"
              onClick={() => setScope("previous")}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                scope === "previous"
                  ? "bg-[#B8F36B] text-[#0B0D10]"
                  : "text-[#929AA5] hover:text-[#F5F7FA]"
              }`}
            >
              {isEn ? "Last Month" : "Bulan Lalu"}
            </button>
          </div>

          <div className="inline-flex items-center gap-2 self-start rounded-xl border border-[#282E38] bg-[#15191F] px-3 py-2 text-xs text-[#929AA5]">
            <Calendar className="h-3.5 w-3.5 text-[#B8F36B]" />
            <span className="font-medium text-[#F5F7FA] capitalize">
              {range.label}
            </span>
            {scope === "current" ? (
              <span className="text-[11px] text-[#B8F36B]">
                • {isEn ? `Resets in ${range.daysUntilReset}d` : `Reset ${range.daysUntilReset} hari lagi`}
              </span>
            ) : (
              <span className="text-[11px] text-[#929AA5]">
                • {isEn ? "Final Results" : "Hasil Final"}
              </span>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-2xl border border-[#F06464]/40 bg-[#F06464]/10 p-3.5 text-xs text-[#F06464]">
            {errorMsg}
          </div>
        )}

        {/* Current User Position */}
        {!loading && !errorMsg && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#B8F36B]/30 bg-[#15191F] p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#B8F36B]/15 text-base font-bold tabular-nums text-[#B8F36B]">
                {myEntry ? `#${myEntry.rank}` : "—"}
              </div>
              <div>
                <p className="text-xs text-[#929AA5]">
                  {isEn ? "Your Rank" : "Posisi Anda"} (
                  {scope === "current"
                    ? isEn
                      ? "This Month"
                      : "Bulan Ini"
                    : isEn
                      ? "Last Month"
                      : "Bulan Lalu"}
                  )
                </p>
                <p className="text-sm font-bold text-[#F5F7FA]">
                  {myEntry
                    ? isEn
                      ? `${myEntry.total_trips} trips recorded`
                      : `${myEntry.total_trips} trip tercatat`
                    : isEn
                      ? "No completed trips yet"
                      : "Belum ada trip selesai"}
                </p>
              </div>
            </div>

            <div className="text-right">
              <p className="text-[11px] text-[#929AA5]">
                {isEn ? "Distance" : "Total Jarak"}
              </p>
              <p className="text-base font-bold tabular-nums text-[#B8F36B]">
                {
                  formatDistance(
                    myEntry?.total_distance_m ?? 0,
                    settings.distance_unit
                  ).value
                }{" "}
                {
                  formatDistance(
                    myEntry?.total_distance_m ?? 0,
                    settings.distance_unit
                  ).unitLabel
                }
              </p>
            </div>
          </div>
        )}

        {/* Content */}
        {loading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-16 animate-pulse rounded-2xl border border-[#282E38] bg-[#15191F]"
              />
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#282E38] bg-[#15191F]/60 p-8 text-center">
            <Trophy className="mx-auto h-8 w-8 text-[#929AA5]" />
            <p className="mt-3 text-sm font-semibold text-[#F5F7FA]">
              {isEn
                ? `No leaderboard data for ${range.label}`
                : `Belum ada data peringkat untuk ${range.label}`}
            </p>
            <p className="mt-1 text-xs text-[#929AA5]">
              {isEn
                ? "Complete a trip to appear on this month's leaderboard."
                : "Selesaikan perjalanan di menu Tracking untuk masuk papan peringkat bulan ini."}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Top 3 Podium */}
            {topThree.length > 0 && (
              <div className="grid gap-2.5 sm:grid-cols-3">
                {topThree.map((item) => {
                  const dist = formatDistance(
                    item.total_distance_m,
                    settings.distance_unit
                  );
                  const isMe = item.user_id === currentUserId;
                  const medalColor =
                    item.rank === 1
                      ? "text-[#B8F36B] border-[#B8F36B]/40"
                      : item.rank === 2
                        ? "text-slate-300 border-slate-400/30"
                        : "text-amber-400 border-amber-400/30";

                  return (
                    <div
                      key={item.user_id}
                      className={`flex sm:flex-col items-center sm:items-start justify-between gap-3 rounded-2xl border bg-[#15191F] p-3.5 sm:p-4 ${medalColor}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative">
                          <AvatarBadge
                            url={item.avatar_url}
                            username={item.username}
                            highlight={item.rank === 1}
                          />
                          <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#0B0D10] border border-[#282E38] text-[10px] font-bold">
                            {item.rank}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#F5F7FA]">
                            {item.username}
                            {isMe && (
                              <span className="ml-1.5 rounded bg-[#B8F36B]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#B8F36B]">
                                {isEn ? "You" : "Anda"}
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-[#929AA5]">
                            {item.total_trips} trip •{" "}
                            {formatDuration(item.total_duration_seconds)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 sm:w-full sm:justify-between sm:border-t sm:border-[#282E38] sm:pt-2.5">
                        <Medal className="h-4 w-4 shrink-0" />
                        <span className="text-sm sm:text-base font-bold tabular-nums text-[#F5F7FA]">
                          {dist.value}{" "}
                          <span className="text-[11px] text-[#B8F36B]">
                            {dist.unitLabel}
                          </span>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Full List */}
            <div className="space-y-2">
              {entries.map((item) => {
                const dist = formatDistance(
                  item.total_distance_m,
                  settings.distance_unit
                );
                const isMe = item.user_id === currentUserId;

                return (
                  <div
                    key={item.user_id}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition-colors ${
                      isMe
                        ? "border-[#B8F36B]/40 bg-[#B8F36B]/10"
                        : "border-[#282E38] bg-[#15191F]"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 text-center text-sm font-bold tabular-nums ${
                          item.rank <= 3 ? "text-[#B8F36B]" : "text-[#929AA5]"
                        }`}
                      >
                        #{item.rank}
                      </span>
                      <AvatarBadge
                        url={item.avatar_url}
                        username={item.username}
                        highlight={isMe}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#F5F7FA]">
                          {item.username}
                          {isMe && (
                            <span className="ml-1.5 rounded bg-[#B8F36B]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#B8F36B]">
                              {isEn ? "You" : "Anda"}
                            </span>
                          )}
                        </p>
                        <div className="flex items-center gap-2 text-[11px] text-[#929AA5]">
                          <span>{item.total_trips} trip</span>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {formatDuration(item.total_duration_seconds)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 text-right">
                      <RouteIcon className="hidden sm:block h-3.5 w-3.5 text-[#B8F36B]" />
                      <span className="text-sm font-bold tabular-nums text-[#F5F7FA]">
                        {dist.value}{" "}
                        <span className="text-[11px] text-[#B8F36B]">
                          {dist.unitLabel}
                        </span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
