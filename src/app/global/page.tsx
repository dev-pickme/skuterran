"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  User,
  UserCheck,
  UserPlus,
  Users,
  X,
  Loader2,
  Route as RouteIcon,
  LogIn,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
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
  const isSearchPage = usePathname() === "/search";
  const { settings } = useUserSettings();
  const { showToast } = useToast();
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
    if (isSearchPage) return;
    navigator.geolocation?.getCurrentPosition(p => setPosition({ lat: p.coords.latitude, lon: p.coords.longitude }), () => {}, { enableHighAccuracy: false, timeout: 8000 });
  }, [isSearchPage]);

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

      const { data, error } = await supabase.rpc("search_riders", {
        search_query: search.trim(),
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
    if (isSearchPage && !query.trim()) {
      requestId.current += 1;
      setRiders([]);
      setErrorMsg(null);
      setAuthRequired(false);
      setLoading(false);
      return;
    }
    const timer = setTimeout(() => {
      void loadRiders(query);
    }, 250);
    return () => clearTimeout(timer);
  }, [query, loadRiders, isSearchPage]);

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
    <AppShell fullBleed={isSearchPage} hideMobileNav={isSearchPage}>
      <div className={isSearchPage ? "page-container page-container--search min-h-dvh pb-12 pt-[calc(env(safe-area-inset-top)+44px)]" : "page-section-stack"}>
        {!isSearchPage && <header className="page-header-surface flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h1 className="page-title tracking-tight text-[#1C1C1E]">
              Global
            </h1>
          </div>
        </header>}

        {/* Search by username */}
        <div className={isSearchPage ? "flex h-[42px] w-full items-stretch gap-3" : "relative mx-1"}>
          <div className={isSearchPage ? "relative min-w-0 flex-1 rounded-3xl" : "contents"}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={isSearchPage ? "/figma/latest/search-control-icon.svg" : "/figma/search.svg"} alt="" width="24" height="24" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            autoFocus={isSearchPage}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isSearchPage ? "" : isEn
                ? "Search by username"
                : "Cari berdasarkan username"
            }
            className={`${isSearchPage ? `h-[42px] pl-[42px] pr-3 ${query ? "border-[#E6EAEF]" : "border-[#37BD6B]"}` : "h-[50px] pl-11 pr-9 border-[#E6EAEF]"} w-full rounded-3xl border bg-white text-xs text-[#1C1C1E] placeholder-[#768190]/70 shadow-[0_2px_8px_rgba(28,28,30,0.03)] focus:border-[#37BD6B] focus:outline-none`}
          />
          {query && !isSearchPage && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#768190] hover:text-[#1C1C1E]"
              aria-label={isEn ? "Clear search" : "Hapus pencarian"}
            >
              <X className="h-4 w-4" />
            </button>
          )}
          </div>
          {isSearchPage && <Link href="/home" className="flex shrink-0 items-center justify-center self-stretch rounded-full border border-[#E0E5E9]/70 px-6 py-2 text-xs font-normal leading-[normal] text-[#1C1C1E]/70">Close</Link>}
        </div>

        {errorMsg && (!isSearchPage || query.trim()) && !authRequired && (
          <div className="rounded-2xl border border-[#F06464]/40 bg-[#F06464]/10 p-3.5 text-xs text-[#F06464]">
            {errorMsg}
          </div>
        )}

        {/* Riders List */}
        {isSearchPage && !query.trim() ? null : authRequired && isSearchPage ? (
          <section className="mt-3 rounded-2xl border border-[#E6EAEF] bg-white p-5 text-center shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#E7EAEE] text-[#768190]">
              <Users className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-semibold text-[#1C1C1E]">
              {isEn ? "Sign in to search riders" : "Login untuk mencari rider"}
            </p>
            <p className="mt-1 text-xs leading-4 text-[#768190]">
              {isEn
                ? "Please sign in to search and follow riders."
                : "Silakan login untuk mencari dan mengikuti rider."}
            </p>
            <Link href={`/login?next=${encodeURIComponent("/search")}`} className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#37BD6B] px-4 text-xs font-bold text-white">
              <LogIn className="h-4 w-4" />
              {isEn ? "Login" : "Login"}
            </Link>
          </section>
        ) : loading ? (
          <div className={`${isSearchPage ? "mt-10 space-y-3" : "space-y-2.5"}`}>
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className={`${isSearchPage ? "h-[70px] rounded-xl" : "h-20 rounded-2xl"} animate-pulse border border-[#E6EAEF] bg-white`}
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
          <div className={isSearchPage ? "mt-10 space-y-3" : "space-y-2.5"}>
            {riders.map((rider) => {
              const dist = formatDistance(
                Number(isSearchPage ? rider.total_distance_m : rider.monthly_distance_m) || 0,
                "km"
              );
              const isBusy = togglingId === rider.id;

              return (
                <div
                  key={rider.id}
                  className="flex items-center gap-3 rounded-2xl border border-[#E6EAEF] bg-white p-3.5 shadow-[0_2px_10px_rgba(28,28,30,0.03)] transition-colors hover:border-[#37BD6B]/50"
                >
                  <Link
                    href={`/global/${rider.id}?from=${isSearchPage ? "search" : "global"}`}
                    className="flex flex-1 min-w-0 items-center gap-3"
                  >
                    {rider.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={rider.avatar_url}
                        alt={rider.username}
                        className="h-11 w-11 shrink-0 rounded-full border border-[#E0E5E9] object-cover"
                      />
                    ) : isSearchPage ? (
                      <img src="/figma/latest/search-result-avatar.svg" alt="" width="44" height="44" className="h-11 w-11 shrink-0" />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#E0E5E9] bg-[#E7EAEE] text-[#37BD6B]">
                        <User className="h-5 w-5" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-base font-bold text-[#1C1C1E]">
                          @{rider.username}
                        </p>
                      </div>
                      <div className={`flex flex-wrap items-center text-[#1C1C1E]/70 ${isSearchPage ? "gap-1.5 text-xs" : "gap-1.5 text-xs text-[#768190]"}`}>
                        <span className="inline-flex items-center gap-1.5">
                          {!isSearchPage && <RouteIcon className="h-3 w-3" />}
                          {isSearchPage ? "Total Distance" : ""} {dist.value} {dist.unitLabel}
                        </span>
                      </div>
                    </div>
                  </Link>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleToggleFollow(rider)}
                    className={`inline-flex ${isSearchPage ? "h-[30px]" : "h-8"} shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-normal transition-colors disabled:opacity-50 ${
                      rider.is_following
                        ? isSearchPage ? "border-[#E0E5E9]/70 text-[#1C1C1E]/70 hover:border-[#F06464]/50 hover:text-[#F06464]" : "border-[#929AA5] text-[#768190] hover:border-[#F06464]/50 hover:text-[#F06464]"
                        : "border-[#37BD6B] text-[#37BD6B] hover:bg-[#37BD6B]/10"
                    }`}
                  >
                    {isBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : !isSearchPage && rider.is_following ? (
                      <UserCheck className="h-3.5 w-3.5" />
                    ) : !isSearchPage ? (
                      <UserPlus className="h-3.5 w-3.5" />
                    ) : null}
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
