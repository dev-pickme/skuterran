"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  History,
  Trophy,
  User,
  Navigation,
  AlertCircle,
} from "lucide-react";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { useUserSettings } from "@/hooks/useUserSettings";

const NAV_ITEMS_ID = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/peringkat", label: "Peringkat", icon: Trophy },
  { href: "/tracking", label: "Tracking", icon: Navigation },
  { href: "/history", label: "Activity", icon: History },
  { href: "/akun", label: "Akun", icon: User },
];

const NAV_ITEMS_EN = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/peringkat", label: "Leaderboard", icon: Trophy },
  { href: "/tracking", label: "Tracking", icon: Navigation },
  { href: "/history", label: "Activity", icon: History },
  { href: "/akun", label: "Account", icon: User },
];

export function AppShell({
  children,
  fullBleed = false,
  hideNav = false,
  hideMobileNav = false,
}: {
  children: React.ReactNode;
  fullBleed?: boolean;
  hideNav?: boolean;
  hideMobileNav?: boolean;
}) {
  const pathname = usePathname();
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";
  const navItems = isEn ? NAV_ITEMS_EN : NAV_ITEMS_ID;
  const configured = isSupabaseConfigured();

  return (
    <div className="app-shell flex min-h-dvh flex-col bg-[#F3F5F7] text-[#1C1C1E]">
      {/* Main Content */}
      <div
        className={`flex flex-1 min-w-0 flex-col ${
          fullBleed
            ? ""
            : hideNav
              ? "pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-[calc(env(safe-area-inset-bottom)+5.5rem)]"
              : "pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-[calc(env(safe-area-inset-bottom)+8rem)]"
        }`}
      >
        {!configured && !fullBleed && (
          <div className="page-container mb-2">
            <div className="rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] px-3.5 py-2 text-xs text-[#768190] flex items-center gap-2">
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

      {/* Figma navigation with a raised tracking action. */}
      {!hideNav && !hideMobileNav && (
        <nav aria-label={isEn ? "Main navigation" : "Navigasi utama"} className="pointer-events-none fixed inset-x-0 bottom-0 z-[1100] mx-auto flex w-full max-w-[402px] justify-center bg-gradient-to-b from-transparent to-[#F3F5F7] to-[34.135%] px-[10px] pb-[calc(env(safe-area-inset-bottom)+32px)] pt-8">
          <div className="pointer-events-auto flex h-[66px] w-full max-w-[354px] items-center gap-2 rounded-[60px] border border-[#E0E5E9] bg-[#FAFAFA] p-[6px]">
            {navItems.map((item) => {
              const active = pathname.startsWith(item.href) || (item.href === "/akun" && pathname.startsWith("/setting"));
              if (item.href === "/tracking") return (
                <div key={item.href} className="relative h-[54px] w-[60px] shrink-0">
                    <Link href={item.href} aria-label={item.label} aria-current={active ? "page" : undefined} className="absolute -top-6 left-0 flex h-[60px] w-[60px] items-center justify-center rounded-[50px] bg-[#37BD6B] focus-visible:outline-2 focus-visible:outline-[#37BD6B]">
                      <span aria-hidden="true" className="h-6 w-6 bg-white" style={{ mask: "url('/figma/latest/e0dfc15a1b89de04.svg') center / contain no-repeat", WebkitMask: "url('/figma/latest/e0dfc15a1b89de04.svg') center / contain no-repeat" }} />
                  </Link>
                </div>
              );
              const icons: Record<string, [string, string]> = {
                "/home": ["f51337204afcbd9f.svg", "336622612acbc0fb.svg"],
                "/peringkat": ["346973b9d85f7bd0.svg", "e6768dc702b1f0ec.svg"],
                "/history": ["a77f5d64bf275e35.svg", "dc8cbc69ed08e1f5.svg"],
                "/akun": ["cf6f5135e3598cce.svg", "cf6f5135e3598cce.svg"],
              };
              return (
                <Link key={item.href} href={item.href} aria-label={item.label} aria-current={active ? "page" : undefined}
                  className={`flex h-[54px] min-w-0 flex-1 items-center justify-center overflow-hidden rounded-[50px] transition-colors focus-visible:outline-2 focus-visible:outline-[#37BD6B] ${active ? "bg-[#E7EAEE]" : ""}`}>
                  <span aria-hidden="true" className={`h-[18px] w-[18px] ${active ? "bg-[#37BD6B]" : "bg-[#929AA5]"}`} style={{ mask: `url('/figma/latest/${icons[item.href][active ? 1 : 0]}') center / contain no-repeat`, WebkitMask: `url('/figma/latest/${icons[item.href][active ? 1 : 0]}') center / contain no-repeat` }} />
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
