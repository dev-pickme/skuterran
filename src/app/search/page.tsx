"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Clock,
  Loader2,
  LogIn,
  Route as RouteIcon,
  Search,
  User,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useUserPresence } from "@/components/presence/UserPresenceProvider";
import { useToast } from "@/components/ui/Toast";
import { useUserSettings } from "@/hooks/useUserSettings";
import { formatDistance } from "@/lib/geo";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

interface SearchRider {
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

interface RecentSearchEntry {
  id: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
}

const RECENT_STORAGE_KEY = "skuterran_recent_rider_searches_v1";
const MAX_RECENT = 6;

function readRecentSearches(): RecentSearchEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is RecentSearchEntry =>
          Boolean(item) &&
          typeof item.id === "string" &&
          typeof item.username === "string"
      )
      .slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

function persistRecentSearches(entries: RecentSearchEntry[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export default function SearchPage() {
  const router = useRouter();
  const { settings } = useUserSettings();
  const { showToast } = useToast();
  const { isUserOnline } = useUserPresence();
  const isEn = settings.language === "en";

  const [query, setQuery] = useState("");
  const [queryReady, setQueryReady] = useState(false);
  const [riders, setRiders] = useState<SearchRider[]>([]);
  const [recentSearches, setRecentSearches] = useState<RecentSearchEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const hasLoaded = useRef(false);
  const requestId = useRef(0);

  // Restore initial ?q= param (when returning from a rider profile) and recent searches
  useEffect(() => {
    setRecentSearches(readRecentSearches());
    if (typeof window !== "undefined") {
      const initialQ = new URLSearchParams(window.location.search).get("q") ?? "";
      if (initialQ) setQuery(initialQ);
    }
    setQueryReady(true);
  }, []);

  // Keep URL ?q= in sync without jarring router navigation
  useEffect(() => {
    if (!queryReady || typeof window === "undefined") return;
    const trimmed = query.trim();
    const targetUrl = trimmed
      ? `/search?q=${encodeURIComponent(trimmed)}`
      : "/search";
    const current = window.location.pathname + window.location.search;
    if (current !== targetUrl) {
      window.history.replaceState(null, "", targetUrl);
    }
  }, [query, queryReady]);

  const loadRiders = useCallback(async (rawSearch: string) => {
    const request = ++requestId.current;
    const cleanSearch = rawSearch.trim().replace(/^@+/, "");

    if (!isSupabaseConfigured()) {
      setErrorMsg(
        isEn ? "Supabase is not configured." : "Supabase belum dikonfigurasi."
      );
      setLoading(false);
      setSearching(false);
      return;
    }

    if (!hasLoaded.current) {
      setLoading(true);
    } else {
      setSearching(true);
    }

    try {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (request !== requestId.current) return;

      if (!session?.user) {
        setAuthRequired(true);
        setErrorMsg(null);
        setRiders([]);
        return;
      }

      setAuthRequired(false);
      setCurrentUserId(session.user.id);

      const { data, error } = await supabase.rpc("search_riders", {
        search_query: cleanSearch,
        viewer_lat: null,
        viewer_lon: null,
      });

      if (request !== requestId.current) return;
      if (error) {
        setErrorMsg(error.message);
        setRiders([]);
      } else {
        setRiders((data as SearchRider[]) ?? []);
        setErrorMsg(null);
      }
    } catch (error) {
      if (request === requestId.current) {
        setErrorMsg(
          error instanceof Error ? error.message : "Failed to load riders."
        );
      }
    } finally {
      if (request === requestId.current) {
        hasLoaded.current = true;
        setLoading(false);
        setSearching(false);
      }
    }
  }, [isEn]);

  useEffect(() => {
    if (!queryReady) return;
    const delay = query.trim() ? 180 : 0;
    const timer = window.setTimeout(() => {
      void loadRiders(query);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [query, queryReady, loadRiders]);

  const recordRecentRider = (rider: {
    id: string;
    username: string;
    full_name: string | null;
    avatar_url: string | null;
  }) => {
    setRecentSearches((prev) => {
      const next = [
        {
          id: rider.id,
          username: rider.username,
          full_name: rider.full_name,
          avatar_url: rider.avatar_url,
        },
        ...prev.filter((item) => item.id !== rider.id),
      ].slice(0, MAX_RECENT);
      persistRecentSearches(next);
      return next;
    });
  };

  const removeRecentItem = (id: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((item) => item.id !== id);
      persistRecentSearches(next);
      return next;
    });
  };

  const clearAllRecents = () => {
    setRecentSearches([]);
    persistRecentSearches([]);
  };

  const handleOpenProfile = (rider: {
    id: string;
    username: string;
    full_name: string | null;
    avatar_url: string | null;
  }) => {
    recordRecentRider(rider);
    const trimmed = query.trim();
    const href = trimmed
      ? `/global/${rider.id}?from=search&q=${encodeURIComponent(trimmed)}`
      : `/global/${rider.id}?from=search`;
    router.push(href);
  };

  const handleToggleFollow = async (rider: SearchRider) => {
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

  const trimmedQuery = query.trim();
  const normalizedDisplayQuery = trimmedQuery.replace(/^@+/, "");

  return (
    <AppShell fullBleed hideMobileNav>
      <div className="mx-auto flex min-h-dvh w-full max-w-[402px] flex-col bg-[#F3F5F7] text-[#1C1C1E]">
        {/* Sticky White Search Header matching Home Hero & Instagram Search Flow */}
        <header className="sticky top-0 z-30 border-b border-[#EFEFEF] bg-white px-4 pb-3 pt-[calc(env(safe-area-inset-top)+24px)]">
          <div className="flex items-center gap-2.5">
            <div className="relative flex h-11 min-w-0 flex-1 items-center rounded-full border border-[#E6EAEF] bg-[#F3F5F7] transition-colors focus-within:border-[#37BD6B] focus-within:bg-white">
              <Search className="pointer-events-none ml-3.5 h-4 w-4 shrink-0 text-[#37BD6B]" />
              <input
                ref={inputRef}
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    if (query) {
                      setQuery("");
                    } else {
                      router.push("/home");
                    }
                  }
                }}
                placeholder={
                  isEn
                    ? "Search by username or name..."
                    : "Cari username atau nama..."
                }
                aria-label={isEn ? "Search by username" : "Cari username"}
                className="min-w-0 flex-1 bg-transparent px-2.5 text-[13px] font-medium text-[#1C1C1E] placeholder-[#768190]/80 focus:outline-none"
              />
              {searching ? (
                <Loader2 className="mr-3 h-4 w-4 shrink-0 animate-spin text-[#37BD6B]" />
              ) : query.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    inputRef.current?.focus();
                  }}
                  aria-label={isEn ? "Clear search" : "Hapus pencarian"}
                  className="mr-2 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E6EAEF] text-[#768190] transition-colors hover:bg-[#D0D6DD] hover:text-[#1C1C1E]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>

            <Link
              href="/home"
              className="shrink-0 px-1 py-2 text-[13px] font-semibold text-[#1C1C1E] transition-colors hover:text-[#37BD6B]"
            >
              {isEn ? "Cancel" : "Batal"}
            </Link>
          </div>
        </header>

        <main className="flex-1 space-y-5 px-4 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-4">
          {errorMsg && !authRequired && (
            <div className="rounded-2xl border border-[#F06464]/40 bg-[#F06464]/10 p-3.5 text-xs text-[#F06464]">
              {errorMsg}
            </div>
          )}

          {authRequired ? (
            <section className="rounded-2xl border border-[#E6EAEF] bg-white p-6 text-center shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#37BD6B]/12 text-[#37BD6B]">
                <Users className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-bold text-[#1C1C1E]">
                {isEn ? "Sign in to find riders" : "Masuk untuk mencari rider"}
              </p>
              <p className="mt-1 text-xs leading-5 text-[#768190]">
                {isEn
                  ? "Sign in to search riders by username and follow friends."
                  : "Silakan login untuk mencari rider berdasarkan username dan mengikuti teman."}
              </p>
              <Link
                href={`/login?next=${encodeURIComponent("/search")}`}
                className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#37BD6B] px-4 text-xs font-bold text-white transition-colors hover:bg-[#2EA65D]"
              >
                <LogIn className="h-4 w-4" />
                <span>{isEn ? "Sign In" : "Masuk"}</span>
              </Link>
            </section>
          ) : (
            <>
              {/* Recent Searches (only shown before typing) */}
              {!trimmedQuery && recentSearches.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between px-0.5">
                    <h2 className="section-title text-[#768190]">
                      {isEn ? "Recent" : "Terakhir Dicari"}
                    </h2>
                    <button
                      type="button"
                      onClick={clearAllRecents}
                      className="text-xs font-semibold text-[#37BD6B] transition-opacity hover:opacity-80"
                    >
                      {isEn ? "Clear all" : "Hapus semua"}
                    </button>
                  </div>

                  <div className="divide-y divide-[#F0F2F5] overflow-hidden rounded-2xl border border-[#E6EAEF] bg-white shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
                    {recentSearches.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-2.5 px-3.5 py-2.5 transition-colors hover:bg-[#F8FAFC]"
                      >
                        <button
                          type="button"
                          onClick={() => handleOpenProfile(item)}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          {item.avatar_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.avatar_url}
                              alt={item.username}
                              className="h-10 w-10 shrink-0 rounded-full border border-[#E6EAEF] object-cover"
                            />
                          ) : (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#E6EAEF] bg-[#F3F5F7] text-[#37BD6B]">
                              <Clock className="h-4 w-4" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[13px] font-bold text-[#1C1C1E]">
                              @{item.username}
                            </p>
                            {item.full_name?.trim() && (
                              <p className="truncate text-xs text-[#768190]">
                                {item.full_name}
                              </p>
                            )}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeRecentItem(item.id)}
                          aria-label={`Remove @${item.username} from recent searches`}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#929AA5] transition-colors hover:bg-[#F3F5F7] hover:text-[#1C1C1E]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Discover Suggested Riders or Active Search Results */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between px-0.5">
                  <h2 className="section-title text-[#768190]">
                    {trimmedQuery
                      ? isEn
                        ? `Results (${riders.length})`
                        : `Hasil (${riders.length})`
                      : isEn
                      ? "Suggested Riders"
                      : "Rekomendasi Rider"}
                  </h2>
                  {!trimmedQuery && (
                    <Link
                      href="/global"
                      className="text-xs font-semibold text-[#37BD6B] hover:underline"
                    >
                      {isEn ? "View all" : "Lihat semua"}
                    </Link>
                  )}
                </div>

                {loading ? (
                  <div className="space-y-2.5">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div
                        key={i}
                        className="h-[72px] animate-pulse rounded-2xl border border-[#E6EAEF] bg-white"
                      />
                    ))}
                  </div>
                ) : riders.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#E6EAEF] bg-white p-8 text-center shadow-[0_2px_10px_rgba(28,28,30,0.03)]">
                    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#F3F5F7] text-[#768190]">
                      <Users className="h-5 w-5" />
                    </div>
                    <p className="mt-2.5 text-sm font-bold text-[#1C1C1E]">
                      {trimmedQuery
                        ? isEn
                          ? `No riders found for "@${normalizedDisplayQuery}"`
                          : `Rider "@${normalizedDisplayQuery}" tidak ditemukan`
                        : isEn
                        ? "No riders available yet"
                        : "Belum ada rider lain"}
                    </p>
                    <p className="mt-1 text-xs text-[#768190]">
                      {trimmedQuery
                        ? isEn
                          ? "Check the spelling or try searching another username."
                          : "Periksa ejaan atau coba username lain."
                        : isEn
                        ? "Invite friends to join Skuterran."
                        : "Ajak teman bergabung di Skuterran."}
                    </p>
                    {trimmedQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuery("");
                          inputRef.current?.focus();
                        }}
                        className="mt-4 inline-flex h-9 items-center justify-center rounded-xl border border-[#E6EAEF] bg-[#F3F5F7] px-4 text-xs font-semibold text-[#1C1C1E] transition-colors hover:bg-[#E7EAEE]"
                      >
                        {isEn ? "Clear search" : "Reset pencarian"}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {riders.map((rider) => {
                      const dist = formatDistance(
                        Number(rider.total_distance_m) || 0,
                        settings.distance_unit
                      );
                      const isBusy = togglingId === rider.id;
                      const isOnline = isUserOnline(rider.id);
                      const tripCount = Number(rider.total_trips) || 0;

                      return (
                        <div
                          key={rider.id}
                          className="flex items-center gap-3 rounded-2xl border border-[#E6EAEF] bg-white p-3.5 shadow-[0_2px_10px_rgba(28,28,30,0.03)] transition-colors hover:border-[#37BD6B]/50"
                        >
                          <button
                            type="button"
                            onClick={() => handleOpenProfile(rider)}
                            className="flex min-w-0 flex-1 items-center gap-3 text-left"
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
                              <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#768190]">
                                <RouteIcon className="h-3 w-3 shrink-0 text-[#37BD6B]" />
                                <span className="tabular-nums">
                                  {dist.value} {dist.unitLabel}
                                </span>
                                <span aria-hidden="true">•</span>
                                <span className="tabular-nums">
                                  {tripCount} {tripCount === 1 ? "trip" : "trips"}
                                </span>
                              </p>
                            </div>
                          </button>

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
              </section>
            </>
          )}
        </main>
      </div>
    </AppShell>
  );
}
