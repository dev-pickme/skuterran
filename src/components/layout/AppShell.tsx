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
import { AppLogo } from "@/components/ui/AppLogo";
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
    <div className="flex min-h-dvh flex-col bg-[#0B0D10] text-[#F5F7FA]">
      {/* Desktop Left Vertical Sidebar */}
      {!hideNav && (
        <aside className="fixed inset-y-0 left-0 z-[1100] hidden w-16 flex-col items-center justify-between border-r border-[#282E38] bg-[#15191F] py-5 md:flex">
        <Link
          href="/home"
          aria-label="SKUTERRAN"
          className="flex items-center justify-center"
        >
          <AppLogo className="h-7 w-7 object-contain shrink-0" />
        </Link>

        <nav className="flex flex-col items-center gap-3">
          {navItems.map((item) => {
            const active =
              pathname.startsWith(item.href) ||
              (item.href === "/akun" && pathname.startsWith("/setting"));
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.label}
                title={item.label}
                className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
                  active
                    ? "bg-[#0B0D10]/85 text-[#B8F36B]"
                    : "text-[#929AA5] hover:bg-[#1C222B] hover:text-[#F5F7FA]"
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
              </Link>
            );
          })}
        </nav>

        <div className="h-7 w-7" aria-hidden="true" />
      </aside>
      )}

      {/* Main Content */}
      <div
        className={`flex flex-1 min-w-0 flex-col ${hideNav ? "" : "md:pl-16"} ${
          fullBleed
            ? ""
            : hideNav
              ? "pt-[calc(env(safe-area-inset-top)+2rem)] pb-[calc(env(safe-area-inset-bottom)+5.5rem)] md:pt-6 md:pb-8"
              : "pt-[calc(env(safe-area-inset-top)+2rem)] pb-[calc(env(safe-area-inset-bottom)+8rem)] md:pt-6 md:pb-8"
        }`}
      >
        {!configured && !fullBleed && (
          <div className="mx-auto mb-2 w-full max-w-4xl px-6">
            <div className="rounded-xl border border-[#282E38] bg-[#15191F] px-3.5 py-2 text-xs text-[#929AA5] flex items-center gap-2">
              <AlertCircle className="h-3.5 w-3.5 text-[#B8F36B] shrink-0" />
              <span className="truncate">
                {isEn ? (
                  <>
                    Local mode: Fill{" "}
                    <code className="text-[#F5F7FA]">.env.local</code> to sync
                    Supabase.
                  </>
                ) : (
                  <>
                    Mode lokal: Isi{" "}
                    <code className="text-[#F5F7FA]">.env.local</code> untuk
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
              ? "flex-1 min-w-0 relative"
              : "flex-1 min-w-0 mx-auto w-full max-w-4xl px-6 py-2 sm:py-4"
          }
        >
          {children}
        </main>
      </div>

      {/* Mobile Rounded Floating Bottom Navbar */}
      {!hideNav && !hideMobileNav && (
        <nav className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+2rem)] z-[1100] flex justify-center px-6 md:hidden">
          <div className="pointer-events-auto grid w-full max-w-[354px] grid-cols-5 gap-3 rounded-[60px] border border-[#282E38] bg-[#14181E] p-[6px] shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
            {navItems.map((item) => {
              const active =
                pathname.startsWith(item.href) ||
                (item.href === "/akun" && pathname.startsWith("/setting"));
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-label={item.label}
                  title={item.label}
                  className={`flex h-[42px] min-w-0 items-center justify-center rounded-full transition-colors ${item.href === "/tracking" ? "bg-[#B6FF29] text-[#0B0D10]" : active ? "bg-[#0C0E12] text-[#B6FF29]" : "text-[#929AA5] active:bg-[#1C222B]"}`}
                >
                  {item.href === "/tracking" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src="/figma/nav-tracking.svg" alt="" width="24" height="24" />
                  ) : item.href === "/home" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={active ? "/figma/nav-home.svg" : "/figma/nav-home-inactive.svg"} alt="" width="18" height="18" />
                  ) : item.href === "/history" || item.href === "/akun" || !active ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.href === "/peringkat" ? "/figma/nav-trophy.svg" : item.href === "/history" ? active ? "/figma/nav-activity-active.svg" : "/figma/nav-activity.svg" : active ? "/figma/nav-account-active.svg" : "/figma/nav-account.svg"} alt="" width="56" height="42" />
                  ) : (
                    <Icon className="h-5 w-5" />
                  )}
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
