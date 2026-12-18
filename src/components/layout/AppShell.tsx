"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Navigation,
  Trophy,
  User,
  LogOut,
  Zap,
  AlertCircle,
} from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/Toast";

const NAV_ITEMS = [
  { href: "/result", label: "Result", icon: LayoutDashboard },
  { href: "/tracking", label: "Tracking", icon: Navigation },
  { href: "/peringkat", label: "Peringkat", icon: Trophy },
  { href: "/akun", label: "Akun", icon: User },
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
  const configured = isSupabaseConfigured();

  const handleLogout = async () => {
    if (!configured) {
      router.push("/login");
      return;
    }
    const supabase = createClient();
    await supabase.auth.signOut();
    showToast("Berhasil keluar dari akun.", "info");
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[#0B0D10] text-[#F5F7FA]">
      {/* Desktop Floating Top Navbar */}
      <header className="pointer-events-none fixed inset-x-0 top-3 z-[600] hidden md:flex justify-center px-4">
        <div className="pointer-events-auto flex w-full max-w-4xl items-center justify-between gap-4 rounded-2xl border border-[#282E38] bg-[#15191F]/95 px-3.5 py-2 shadow-lg">
          <Link href="/result" className="flex items-center gap-2.5 pl-1">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#B8F36B] text-[#0B0D10]">
              <Zap className="h-4 w-4 fill-current" />
            </div>
            <span className="text-sm font-bold tracking-wider text-[#F5F7FA]">
              SKUTERRAN
            </span>
          </Link>

          <nav className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const active =
                pathname.startsWith(item.href) ||
                (item.href === "/akun" && pathname.startsWith("/setting"));
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-[#B8F36B] text-[#0B0D10]"
                      : "text-[#929AA5] hover:bg-[#1C222B] hover:text-[#F5F7FA]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 rounded-xl border border-transparent px-3 py-2 text-xs font-medium text-[#929AA5] transition-colors hover:border-[#282E38] hover:bg-[#1C222B] hover:text-[#F06464]"
            aria-label="Keluar"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div
        className={`flex flex-1 flex-col ${
          fullBleed
            ? ""
            : "pt-[calc(env(safe-area-inset-top)+1rem)] pb-[calc(env(safe-area-inset-bottom)+6.25rem)] md:pt-20 md:pb-8"
        }`}
      >
        {!configured && !fullBleed && (
          <div className="mx-auto mb-2 w-full max-w-4xl px-3.5 sm:px-6">
            <div className="rounded-xl border border-[#282E38] bg-[#15191F] px-3.5 py-2 text-xs text-[#929AA5] flex items-center gap-2">
              <AlertCircle className="h-3.5 w-3.5 text-[#B8F36B] shrink-0" />
              <span className="truncate">
                Mode lokal: Isi{" "}
                <code className="text-[#F5F7FA]">.env.local</code> untuk sync
                Supabase.
              </span>
            </div>
          </div>
        )}
        <main
          className={
            fullBleed
              ? "flex-1 relative"
              : "flex-1 mx-auto w-full max-w-4xl px-3.5 py-2 sm:px-6 sm:py-4"
          }
        >
          {children}
        </main>
      </div>

      {/* Mobile Floating Bottom Navbar */}
      <nav className="pointer-events-none fixed inset-x-0 bottom-[max(0.75rem,calc(env(safe-area-inset-bottom)+0.375rem))] z-[600] flex md:hidden justify-center px-3.5">
        <div className="pointer-events-auto grid w-full max-w-md grid-cols-4 gap-1 rounded-2xl border border-[#282E38] bg-[#15191F]/95 p-1.5 shadow-xl backdrop-blur-md">
          {NAV_ITEMS.map((item) => {
            const active =
              pathname.startsWith(item.href) ||
              (item.href === "/akun" && pathname.startsWith("/setting"));
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[10px] font-semibold transition-colors ${
                  active
                    ? "bg-[#B8F36B]/15 text-[#B8F36B]"
                    : "text-[#929AA5] active:bg-[#1C222B] active:text-[#F5F7FA]"
                }`}
              >
                <Icon className="h-[18px] w-[18px]" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
