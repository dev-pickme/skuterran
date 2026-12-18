"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Navigation,
  History,
  Trophy,
  User,
  LogOut,
  Zap,
  AlertCircle,
} from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/Toast";
import { AppLogo } from "@/components/ui/AppLogo";
import { useUserSettings } from "@/hooks/useUserSettings";

const NAV_ITEMS_ID = [
  { href: "/result", label: "Skuterran", icon: LayoutDashboard },
  { href: "/tracking", label: "Lacak", icon: Navigation },
  { href: "/history", label: "Riwayat", icon: History },
  { href: "/peringkat", label: "Peringkat", icon: Trophy },
  { href: "/akun", label: "Akun", icon: User },
];

const NAV_ITEMS_EN = [
  { href: "/result", label: "Skuterran", icon: LayoutDashboard },
  { href: "/tracking", label: "Tracking", icon: Navigation },
  { href: "/history", label: "History", icon: History },
  { href: "/peringkat", label: "Leaderboard", icon: Trophy },
  { href: "/akun", label: "Account", icon: User },
];

export function AppShell({
  children,
  fullBleed = false,
}: {
  children: React.ReactNode;
  fullBleed?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { showToast } = useToast();
  const { settings } = useUserSettings();
  const isEn = settings.language === "en";
  const navItems = isEn ? NAV_ITEMS_EN : NAV_ITEMS_ID;
  const configured = isSupabaseConfigured();

  const handleLogout = async () => {
    if (!configured) {
      router.push("/login");
      return;
    }
    const supabase = createClient();
    await supabase.auth.signOut();
    showToast(
      isEn ? "Signed out successfully." : "Berhasil keluar dari akun.",
      "info"
    );
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[#0B0D10] text-[#F5F7FA]">
      {/* Desktop Floating Top Navbar */}
      <header className="pointer-events-none fixed inset-x-0 top-3 z-[1100] hidden md:flex justify-center px-4">
        <div className="pointer-events-auto flex w-full max-w-4xl items-center justify-between gap-4 rounded-2xl border border-[#282E38] bg-[#15191F]/95 px-3.5 py-2 shadow-lg">
          <Link href="/result" className="flex items-center gap-2.5 pl-1">
            <AppLogo className="h-8 w-8 object-contain shrink-0" />
            <span className="text-sm font-bold tracking-wider text-[#F5F7FA]">
              SKUTERRAN
            </span>
          </Link>

          <nav className="flex items-center gap-1">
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
                  className={`flex h-9 w-11 items-center justify-center rounded-xl transition-colors ${
                    active
                      ? "bg-[#B8F36B] text-[#0B0D10]"
                      : "text-[#929AA5] hover:bg-[#1C222B] hover:text-[#F5F7FA]"
                  }`}
                >
                  {item.href === "/result" ? (
                    active ? (
                      <img
                        src="/logo-light.png"
                        alt={item.label}
                        className="h-5 w-5 object-contain"
                      />
                    ) : (
                      <img
                        src="/nav-skuterran.png"
                        alt={item.label}
                        className="h-5 w-5 object-contain"
                      />
                    )
                  ) : (
                    <Icon className="h-[18px] w-[18px] shrink-0" />
                  )}
                </Link>
              );
            })}
          </nav>

          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 rounded-xl border border-transparent px-3 py-2 text-xs font-medium text-[#929AA5] transition-colors hover:border-[#282E38] hover:bg-[#1C222B] hover:text-[#F06464]"
            aria-label={isEn ? "Log out" : "Keluar"}
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{isEn ? "Log out" : "Keluar"}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div
        className={`flex flex-1 min-w-0 flex-col ${
          fullBleed
            ? ""
            : "pt-[calc(env(safe-area-inset-top)+2rem)] pb-[calc(env(safe-area-inset-bottom)+8rem)] md:pt-20 md:pb-8"
        }`}
      >
        {!configured && !fullBleed && (
          <div className="mx-auto mb-2 w-full max-w-4xl px-3.5 sm:px-6">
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
              : "flex-1 min-w-0 mx-auto w-full max-w-4xl px-3.5 py-2 sm:px-6 sm:py-4"
          }
        >
          {children}
        </main>
      </div>

      {/* Mobile Rounded Floating Bottom Navbar */}
      <nav className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+1.5rem)] z-[1100] flex md:hidden justify-center px-3.5">
        <div className="pointer-events-auto grid w-full max-w-xs grid-cols-5 gap-1 rounded-full border border-[#282E38]/90 bg-[#15191F]/90 p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-xl">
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
                className={`flex items-center justify-center rounded-full py-2.5 transition-colors ${
                  active
                    ? "bg-[#B8F36B]/18 text-[#B8F36B]"
                    : "text-[#929AA5] active:bg-[#1C222B] active:text-[#F5F7FA]"
                }`}
              >
                {item.href === "/result" ? (
                  active ? (
                    <AppLogo className="h-5 w-5 object-contain" />
                  ) : (
                    <img
                      src="/nav-skuterran.png"
                      alt={item.label}
                      className="h-5 w-5 object-contain"
                    />
                  )
                ) : (
                  <Icon className="h-5 w-5" />
                )}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
