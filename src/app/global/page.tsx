"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  User,
  UserCheck,
  UserPlus,
  Users,
  X,
  Loader2,
  Route as RouteIcon,
  LogIn,
  Search,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useUserPresence } from "@/components/presence/UserPresenceProvider";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useUserSettings } from "@/hooks/useUserSettings";
import { useToast } from "@/components/ui/Toast";
import { formatDistance } from "@/lib/geo";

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
  monthly_distance_m: number;
  proximity_m: number | null;
  is_following: boolean;
}

export default function GlobalPage() {
  const { settings } = useUserSettings();
  const { showToast } = useToast();
  const { isUserOnline } = useUserPresence();
  const isEn = settings.language === "en";

  const [query, setQuery] = useState("");
  const [riders, setRiders] = useState<GlobalRider[]>([]);
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [position, setPosition] = useState<{ lat: number; lon: number } | null>(null);
  const hasLoaded = useRef(false);
  const requestId = useRef(0);

  useEffect(() => {
    navigator.geolocation?.getCurrentPosition(p => setPosition({ lat: p.coords.latitude, lon: p.coords.longitude }), () => {}, { enableHighAccuracy: false, timeout: 8000 });
  }, []);

  const loadRiders = useCallback(async (search: string) => {
    const request = ++requestId.current;
    if (!isSupabaseConfigured()) {
      setErrorMsg(
        isEn
          ? "Supabase is not configured."
          : "Supabase belum dikonfigurasi."
      );
      setLoading(false);
      return;
    }

    if (!hasLoaded.current) setLoading(true);
    try {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user) {
        if (request !== requestId.current) return;
        setAuthRequired(true);
        setErrorMsg(null);
        setRiders([]);
        return;
      }
      if (request !== requestId.current) return;
      setAuthRequired(false);
      setCurrentUserId(session.user.id);

      const cleanSearch = search.trim().replace(/^@+/, "");
      const { data, error } = await supabase.rpc("search_riders", {
        search_query: cleanSearch,
        viewer_lat: position?.lat ?? null,
        viewer_lon: position?.lon ?? null,
      });

      if (request !== requestId.current) return;
      if (error) {
        setErrorMsg(error.message);
        setRiders([]);
      } else {
        setRiders((data as GlobalRider[]) ?? []);
        setErrorMsg(null);
      }
    } catch (error) {
      if (request === requestId.current) setErrorMsg(error instanceof Error ? error.message : "Gagal memuat rider.");
    } finally {
      if (request === requestId.current) {
        hasLoaded.current = true;
        setLoading(false);
      }
    }
  }, [isEn, position]);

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
      <div className="page-section-stack">
        <header className="page-header-surface flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h1 className="page-title tracking-tight text-[#1C1C1E]">
              Global
            </h1>
          </div>
        </header>

        {/* Search by username */}
        <div className="relative mx-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#37BD6B]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isEn
                ? "Search by username or name"
                : "Cari username atau nama"
            }
            className="h-[46px] w-full rounded-full border border-[#E6EAEF] bg-white pl-10 pr-10 text-xs font-medium text-[#1C1C1E] placeholder-[#768190]/75 shadow-[0_2px_8px_rgba(28,28,30,0.03)] focus:border-[#37BD6B] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-3.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-[#F3F5F7] text-[#768190] hover:text-[#1C1C1E]"
              aria-label={isEn ? "Clear search" : "Hapus pencarian"}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {errorMsg && !authRequired && (
          <div className="rounded-2xl border border-[#F06464]/40 bg-[#F06464]/10 p-3.5 text-xs text-[#F06464]">
            {errorMsg}
          </div>
        )}

        {/* Riders List */}
        {authRequired ? (
          <section className="mt-3 rounded-2xl border border-[#E6EAEF] bg-white p-5 text-center shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#E7EAEE] text-[#768190]">
              <Users className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-semibold text-[#1C1C1E]">
              {isEn ? "Sign in to view riders" : "Login untuk melihat rider"}
            </p>
            <p className="mt-1 text-xs leading-4 text-[#768190]">
              {isEn
                ? "Please sign in to search and follow riders."
                : "Silakan login untuk mencari dan mengikuti rider."}
            </p>
            <Link href="/login?next=%2Fglobal" className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#37BD6B] px-4 text-xs font-bold text-white">
              <LogIn className="h-4 w-4" />
              <span>{isEn ? "Login" : "Login"}</span>
            </Link>
          </section>
        ) : loading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-20 animate-pulse rounded-2xl border border-[#E6EAEF] bg-white"
              />
            ))}
          </div>
        ) : riders.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#E6EAEF] bg-white p-8 text-center shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
            <Users className="mx-auto h-7 w-7 text-[#768190]" />
            <p className="mt-2 text-sm font-medium text-[#1C1C1E]">
              {isEn ? "No riders found" : "Rider tidak ditemukan"}
            </p>
            <p className="mt-1 text-xs text-[#768190]">
              {isEn
                ? "Try searching another username."
                : "Coba cari menggunakan username lain."}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {riders.map((rider) => {
              const dist = formatDistance(
                Number(rider.monthly_distance_m) || 0,
                settings.distance_unit
              );
              const isBusy = togglingId === rider.id;
              const isOnline = isUserOnline(rider.id);

              return (
                <div
                  key={rider.id}
                  className="flex items-center gap-3 rounded-2xl border border-[#E6EAEF] bg-white p-3.5 shadow-[0_2px_10px_rgba(28,28,30,0.03)] transition-colors hover:border-[#37BD6B]/50"
                >
                  <Link
                    href={`/global/${rider.id}?from=global`}
                    className="flex flex-1 min-w-0 items-center gap-3"
                  >
                    <div className="relative shrink-0">
                      {rider.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={rider.avatar_url}
                          alt={rider.username}
                          className="h-11 w-11 rounded-full border border-[#E6EAEF] object-cover"
                        />
                      ) : (
                        <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#E6EAEF] bg-[#F3F5F7] text-[#37BD6B]">
                          <User className="h-5 w-5" />
                        </div>
                      )}
                      {isOnline && (
                        <span
                          aria-label="Online"
                          className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-[#37BD6B] ring-2 ring-white"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="truncate text-sm font-bold text-[#1C1C1E]">
                        @{rider.username}
                      </p>
                      {rider.full_name?.trim() && (
                        <p className="truncate text-xs font-medium text-[#768190]">
                          {rider.full_name}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#768190]">
                        <span className="inline-flex items-center gap-1.5">
                          <RouteIcon className="h-3 w-3 text-[#37BD6B]" />
                          {dist.value} {dist.unitLabel}
                        </span>
                      </div>
                    </div>
                  </Link>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleToggleFollow(rider)}
                    className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      rider.is_following
                        ? "border border-[#E6EAEF] bg-[#F3F5F7] text-[#1C1C1E] hover:border-[#F06464]/45 hover:text-[#F06464]"
                        : "bg-[#37BD6B] text-white hover:bg-[#2EA65D]"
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
