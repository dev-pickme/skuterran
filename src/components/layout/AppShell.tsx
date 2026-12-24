"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertCircle, LogIn } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { syncUserAvatarToSocialTables } from "@/lib/explore-media";
import { useUserSettings } from "@/hooks/useUserSettings";

const syncedOAuthProfileUsers = new Set<string>();

const NAV_ITEMS_ID = [
  { href: "/home", label: "Home" },
  { href: "/explore", label: "Explore" },
  { href: "/tracking", label: "Tracking" },
  { href: "/history", label: "Activity" },
  { href: "/akun", label: "Account" },
];

const NAV_ITEMS_EN = [
  { href: "/home", label: "Home" },
  { href: "/explore", label: "Explore" },
  { href: "/tracking", label: "Tracking" },
  { href: "/history", label: "Activity" },
  { href: "/akun", label: "Account" },
];

let cachedLoggedIn: boolean | null = null;

export function AppShell({
  children,
  fullBleed = false,
  hideNav = false,
  hideMobileNav = false,
  surface = "default",
}: {
  children: React.ReactNode;
  fullBleed?: boolean;
  hideNav?: boolean;
  hideMobileNav?: boolean;
  surface?: "default" | "white";
}) {
  const pathname = usePathname();
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";
  const navItems = isEn ? NAV_ITEMS_EN : NAV_ITEMS_ID;
  const configured = isSupabaseConfigured();
  const protectedPaths = ["/explore", "/peringkat", "/history", "/akun", "/tracking", "/spark", "/scolist"];
  const requiresLogin = protectedPaths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  const loginHref = `/login?next=${encodeURIComponent(pathname)}`;
  const [authChecked, setAuthChecked] = useState(() => !configured || cachedLoggedIn !== null);
  const [isLoggedIn, setIsLoggedIn] = useState(() => cachedLoggedIn === true);

  useEffect(() => {
    if (!configured) {
      cachedLoggedIn = false;
      setIsLoggedIn(false);
      setAuthChecked(true);
      return;
    }
    let cancelled = false;
    const supabase = createClient();
    const syncOAuthProfileIfNeeded = async (sessionUser: {
      id: string;
      user_metadata?: Record<string, unknown>;
    } | null | undefined) => {
      if (!sessionUser || syncedOAuthProfileUsers.has(sessionUser.id)) return;
      syncedOAuthProfileUsers.add(sessionUser.id);
      const meta = sessionUser.user_metadata ?? {};
      const oauthAvatar =
        (typeof meta.avatar_url === "string" && meta.avatar_url.trim()) ||
        (typeof meta.picture === "string" && meta.picture.trim()) ||
        "";
      const oauthFullName =
        (typeof meta.full_name === "string" && meta.full_name.trim()) ||
        (typeof meta.name === "string" && meta.name.trim()) ||
        "";
      if (!oauthAvatar && !oauthFullName) return;
      try {
        const { data: prof } = await supabase
          .from("profiles")
          .select("avatar_url, full_name")
          .eq("id", sessionUser.id)
          .maybeSingle();
        const patch: { avatar_url?: string; full_name?: string } = {};
        if (oauthAvatar && !prof?.avatar_url) patch.avatar_url = oauthAvatar;
        if (oauthFullName && !prof?.full_name) patch.full_name = oauthFullName;
        if (Object.keys(patch).length > 0) {
          await supabase.from("profiles").update(patch).eq("id", sessionUser.id);
          if (patch.avatar_url) {
            await syncUserAvatarToSocialTables(supabase, sessionUser.id, patch.avatar_url);
          }
        }
      } catch {
        // Non-blocking profile sync
      }
    };

    if (cachedLoggedIn === null) {
      void supabase.auth.getSession().then(({ data }) => {
        if (cancelled) return;
        const loggedIn = Boolean(data.session?.user);
        cachedLoggedIn = loggedIn;
        setIsLoggedIn(loggedIn);
        setAuthChecked(true);
        void syncOAuthProfileIfNeeded(data.session?.user);
      });
    } else {
      setIsLoggedIn(cachedLoggedIn);
      setAuthChecked(true);
      void supabase.auth.getSession().then(({ data }) => {
        if (!cancelled) void syncOAuthProfileIfNeeded(data.session?.user);
      });
    }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const loggedIn = Boolean(session?.user);
      cachedLoggedIn = loggedIn;
      if (!cancelled) {
        setIsLoggedIn(loggedIn);
        setAuthChecked(true);
        void syncOAuthProfileIfNeeded(session?.user);
      }
    });
    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [configured]);

  if (requiresLogin && !authChecked) {
    return <div className="app-shell min-h-dvh bg-[#F3F5F7]" />;
  }

  if (requiresLogin && !isLoggedIn) {
    return (
      <div className="app-shell flex min-h-dvh items-center justify-center bg-[#F3F5F7] px-6 text-[#1C1C1E]">
        <main className="w-full max-w-[354px] rounded-[22px] border border-[#E6EAEF] bg-[#FEFFFF] p-5 text-center shadow-[0_8px_24px_rgba(28,28,30,0.06)]">
          <h1 className="text-base font-bold">{isEn ? "Login required" : "Perlu login"}</h1>
          <p className="mt-2 text-sm leading-5 text-[#768190]">{isEn ? "This menu is only available when you are logged in." : "Menu ini hanya dapat diakses jika kamu login."}</p>
          <Link href={loginHref} className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#37BD6B] px-4 text-sm font-semibold text-white">
            <LogIn className="h-4 w-4" />{isEn ? "Login" : "Login"}
          </Link>
          <Link href="/home" className="mt-3 inline-flex min-h-10 items-center justify-center px-4 text-sm font-medium text-[#768190]">
            {isEn ? "Back to Home" : "Kembali ke Home"}
          </Link>
        </main>
      </div>
    );
  }

  const isWhiteSurface = surface === "white";

  return (
    <div
      className={`app-shell flex min-h-dvh flex-col text-[#1C1C1E] ${
        isWhiteSurface ? "bg-[#FFFFFF]" : "bg-[#F3F5F7]"
      }`}
    >
      {/* Main Content */}
      <div
        className={`flex flex-1 min-w-0 flex-col ${
          fullBleed
            ? ""
            : hideNav || hideMobileNav
              ? "pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-[max(20px,calc(env(safe-area-inset-bottom)+10px))]"
              : "pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-[calc(max(14px,env(safe-area-inset-bottom))+84px)]"
        }`}
      >
        {!configured && !fullBleed && (
          <div className="page-container mb-2">
            <div className="rounded-xl border border-[#E6EAEF] bg-white px-3.5 py-2 text-xs text-[#768190] flex items-center gap-2 shadow-[0_2px_8px_rgba(28,28,30,0.03)]">
              <AlertCircle className="h-3.5 w-3.5 text-[#37BD6B] shrink-0" />
              <span className="truncate">
                {isEn ? (
                  <>
                    Local mode: Fill{" "}
                    <code className="text-[#1C1C1E]">.env.local</code> to sync
                    Supabase.
                  </>
                ) : (
                  <>
                    Mode lokal: Isi{" "}
                    <code className="text-[#1C1C1E]">.env.local</code> untuk
                    sinkronisasi Supabase.
                  </>
                )}
              </span>
            </div>
          </div>
        )}
        <main
          className={
            fullBleed
              ? "relative min-w-0 flex-1"
              : "page-container min-w-0 flex-1"
          }
        >
          {children}
        </main>
      </div>

      {/* Figma Navigation Bar (225:439) anchored to the mobile-vertical shell */}
      {!hideNav && !hideMobileNav && (
        <nav
          aria-label={isEn ? "Main navigation" : "Navigasi utama"}
          className={`pointer-events-none fixed inset-x-0 bottom-0 z-[1100] mx-auto flex w-full max-w-[402px] justify-center bg-gradient-to-b from-transparent to-[34.135%] px-[12px] pb-[max(14px,calc(env(safe-area-inset-bottom)+2px))] pt-6 ${
            isWhiteSurface ? "to-[#FFFFFF]" : "to-[#F3F5F7]"
          }`}
        >
          <div className="pointer-events-auto flex h-[66px] w-full items-center gap-[8px] rounded-[60px] border border-[#F5F7F9] bg-[#FEFEFE] p-[6px] drop-shadow-[0px_4px_2px_rgba(146,154,165,0.2)]">
            {navItems.map((item) => {
              const active = pathname.startsWith(item.href) || (item.href === "/akun" && pathname.startsWith("/setting"));
              if (item.href === "/tracking") {
                return (
                  <div key={item.href} className="relative h-[54px] w-[60px] shrink-0">
                    <Link
                      href={item.href}
                      aria-label={item.label}
                      aria-current={active ? "page" : undefined}
                      className="absolute -top-[24px] left-1/2 -translate-x-1/2 flex h-[60px] w-[60px] items-center justify-center rounded-[50px] bg-[#37BD6B] shadow-[0px_4px_4px_0px_rgba(146,154,165,0.2)] focus-visible:outline-2 focus-visible:outline-[#37BD6B]"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/figma/navbar/tracking.svg" alt="" width={24} height={24} className="h-6 w-6" />
                    </Link>
                  </div>
                );
              }
              const iconMap: Record<string, string> = {
                "/home": "/figma/navbar/home.svg",
                "/explore": "/figma/navbar/explore.svg",
                "/history": "/figma/navbar/activity.svg",
                "/akun": "/figma/navbar/account.svg",
              };
              const iconUrl = iconMap[item.href];
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-label={item.label}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-[54px] min-w-0 flex-1 items-center justify-center overflow-hidden rounded-[50px] transition-colors focus-visible:outline-2 focus-visible:outline-[#37BD6B] ${
                    active ? "bg-[#F3F5F7]" : ""
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-[18px] w-[18px] ${active ? "bg-[#37BD6B]" : "bg-[#929AA5]"}`}
                    style={{
                      mask: `url('${iconUrl}') center / contain no-repeat`,
                      WebkitMask: `url('${iconUrl}') center / contain no-repeat`,
                    }}
                  />
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
