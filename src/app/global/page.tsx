"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Globe,
  Search,
  User,
  UserCheck,
  UserPlus,
  Users,
  X,
  Loader2,
  Route as RouteIcon,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useToast } from "@/components/ui/Toast";
import { formatDistance } from "@/lib/geo";
import { getScooterById } from "@/data/scooters";

interface GlobalRider {
  id: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  scooter_id: string | null;
  followers_count: number;
  following_count: number;
  total_trips: number;
  total_distance_m: number;
  is_following: boolean;
}

export default function GlobalPage() {
  const { settings } = useUserSettings();
  const { showToast } = useToast();
  const isEn = settings.language === "en";

  const [query, setQuery] = useState("");
  const [riders, setRiders] = useState<GlobalRider[]>([]);
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadRiders = useCallback(async (search: string) => {
    if (!isSupabaseConfigured()) {
      setErrorMsg(
        isEn
          ? "Supabase is not configured."
          : "Supabase belum dikonfigurasi."
      );
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setErrorMsg(
          isEn
            ? "Please sign in to search and follow riders."
            : "Silakan login untuk mencari dan mengikuti rider."
        );
        setLoading(false);
        return;
      }
      setCurrentUserId(user.id);

      const { data, error } = await supabase.rpc("search_riders", {
        search_query: search.trim(),
      });

      if (error) {
        setErrorMsg(error.message);
        setRiders([]);
      } else {
        setRiders((data as GlobalRider[]) ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [isEn]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadRiders(query);
    }, 250);
    return () => clearTimeout(timer);
  }, [query, loadRiders]);

  const handleToggleFollow = async (rider: GlobalRider) => {
    if (!isSupabaseConfigured() || !currentUserId) return;
    setTogglingId(rider.id);
    try {
      const supabase = createClient();
      if (rider.is_following) {
        const { error } = await supabase
          .from("user_follows")
          .delete()
          .eq("follower_id", currentUserId)
          .eq("following_id", rider.id);
        if (error) {
          showToast(error.message, "error");
          return;
        }
        setRiders((prev) =>
          prev.map((r) =>
            r.id === rider.id
              ? {
                  ...r,
                  is_following: false,
                  followers_count: Math.max(0, Number(r.followers_count) - 1),
                }
              : r
          )
        );
        showToast(
          isEn
            ? `Unfollowed @${rider.username}`
            : `Berhenti mengikuti @${rider.username}`,
          "info"
        );
      } else {
        const { error } = await supabase.from("user_follows").insert({
          follower_id: currentUserId,
          following_id: rider.id,
        });
        if (error) {
          showToast(error.message, "error");
          return;
        }
        setRiders((prev) =>
          prev.map((r) =>
            r.id === rider.id
              ? {
                  ...r,
                  is_following: true,
                  followers_count: Number(r.followers_count) + 1,
                }
              : r
          )
        );
        showToast(
          isEn
            ? `Following @${rider.username}`
            : `Mengikuti @${rider.username}`,
          "success"
        );
      }
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="sticky top-[calc(env(safe-area-inset-top)+0.25rem)] z-30 -mx-3.5 px-3.5 sm:-mx-6 sm:px-6 py-2 bg-[#0B0D10]/90 backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Globe className="h-5 w-5 text-[#B8F36B]" />
            <h1 className="text-xl font-bold tracking-tight text-[#F5F7FA] sm:text-2xl">
              Global
            </h1>
          </div>
        </div>

        {/* Search by username */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#929AA5]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isEn
                ? "Search friend by username..."
                : "Cari teman berdasarkan username..."
            }
            className="w-full rounded-xl border border-[#282E38] bg-[#15191F] py-3 pl-10 pr-9 text-base sm:text-sm text-[#F5F7FA] placeholder-[#929AA5] focus:border-[#B8F36B] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#929AA5] hover:text-[#F5F7FA]"
              aria-label={isEn ? "Clear search" : "Hapus pencarian"}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {errorMsg && (
          <div className="rounded-2xl border border-[#F06464]/40 bg-[#F06464]/10 p-3.5 text-xs text-[#F06464]">
            {errorMsg}
          </div>
        )}

        {/* Riders List */}
        {loading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-20 animate-pulse rounded-2xl border border-[#282E38] bg-[#15191F]"
              />
            ))}
          </div>
        ) : riders.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#282E38] bg-[#15191F]/60 p-8 text-center">
            <Users className="mx-auto h-7 w-7 text-[#929AA5]" />
            <p className="mt-2 text-sm font-medium text-[#F5F7FA]">
              {isEn ? "No riders found" : "Rider tidak ditemukan"}
            </p>
            <p className="mt-1 text-xs text-[#929AA5]">
              {isEn
                ? "Try searching another username."
                : "Coba cari menggunakan username lain."}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {riders.map((rider) => {
              const dist = formatDistance(
                Number(rider.total_distance_m) || 0,
                settings.distance_unit
              );
              const scooter = getScooterById(rider.scooter_id);
              const isBusy = togglingId === rider.id;

              return (
                <div
                  key={rider.id}
                  className="flex items-center gap-3 rounded-2xl border border-[#282E38] bg-[#15191F] p-3.5 sm:p-4 transition-colors hover:border-[#3A4250]"
                >
                  <Link
                    href={`/global/${rider.id}`}
                    className="flex flex-1 min-w-0 items-center gap-3"
                  >
                    {rider.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={rider.avatar_url}
                        alt={rider.username}
                        className="h-12 w-12 shrink-0 rounded-full border border-[#B8F36B]/40 object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#282E38] bg-[#1C222B] text-[#B8F36B]">
                        <User className="h-5 w-5" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-bold text-[#F5F7FA]">
                          @{rider.username}
                        </p>
                        {scooter && (
                          <span className="hidden sm:inline-block truncate max-w-[140px] rounded-md bg-[#1C222B] px-1.5 py-0.5 text-[10px] font-semibold text-[#B8F36B]">
                            {scooter.brand}
                          </span>
                        )}
                      </div>
                      {rider.full_name && (
                        <p className="truncate text-xs text-[#929AA5]">
                          {rider.full_name}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-[#929AA5]">
                        <span>
                          <strong className="text-[#F5F7FA]">
                            {rider.followers_count}
                          </strong>{" "}
                          {isEn ? "Followers" : "Pengikut"}
                        </span>
                        <span>
                          <strong className="text-[#F5F7FA]">
                            {rider.following_count}
                          </strong>{" "}
                          {isEn ? "Following" : "Mengikuti"}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#B8F36B]">
                          <RouteIcon className="h-3 w-3" />
                          {dist.value} {dist.unitLabel}
                        </span>
                      </div>
                    </div>
                  </Link>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleToggleFollow(rider)}
                    className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-colors disabled:opacity-50 ${
                      rider.is_following
                        ? "border border-[#282E38] bg-[#0B0D10] text-[#F5F7FA] hover:border-[#F06464]/50 hover:text-[#F06464]"
                        : "bg-[#B8F36B] text-[#0B0D10] hover:bg-[#A6E355]"
                    }`}
                  >
                    {isBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : rider.is_following ? (
                      <UserCheck className="h-3.5 w-3.5" />
                    ) : (
                      <UserPlus className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {rider.is_following
                        ? isEn
                          ? "Following"
                          : "Mengikuti"
                        : isEn
                          ? "Follow"
                          : "Ikuti"}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
