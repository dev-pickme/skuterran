"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Navigation,
  Trophy,
  User,
  Settings,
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
  { href: "/setting", label: "Setting", icon: Settings },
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
    <div className="flex min-h-screen bg-[#0B0D10] text-[#F5F7FA]">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-[#282E38] bg-[#15191F]">
        <div className="flex h-16 items-center gap-3 border-b border-[#282E38] px-6">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#B8F36B] text-[#0B0D10]">
            <Zap className="h-5 w-5 fill-current" />
          </div>
          <div>
            <span className="text-base font-bold tracking-wider text-[#F5F7FA]">
              SKUTERRAN
            </span>
            <p className="text-[11px] uppercase tracking-widest text-[#929AA5]">
              E-Scooter Kick
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5 px-3 py-5">
          {NAV_ITEMS.map((item) => {
            const active = pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#B8F36B]/12 text-[#B8F36B] border border-[#B8F36B]/30"
                    : "text-[#929AA5] hover:bg-[#1C222B] hover:text-[#F5F7FA] border border-transparent"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[#282E38] p-3">
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#929AA5] transition-colors hover:bg-[#1C222B] hover:text-[#F06464]"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col md:pl-64 pb-20 md:pb-0">
        {!configured && (
          <div className="border-b border-[#282E38] bg-[#1C222B] px-4 py-2 text-xs text-[#929AA5] flex items-center gap-2">
            <AlertCircle className="h-3.5 w-3.5 text-[#B8F36B] shrink-0" />
            <span>
              Mode lokal: Isi <code className="text-[#F5F7FA]">.env.local</code>{" "}
              dengan kredensial Supabase untuk sinkronisasi cloud & autentikasi.
            </span>
          </div>
        )}
        <main
          className={
            fullBleed
              ? "flex-1 relative"
              : "flex-1 mx-auto w-full max-w-5xl px-4 py-5 sm:px-6 sm:py-7"
          }
        >
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-40 flex md:hidden items-center justify-around border-t border-[#282E38] bg-[#15191F]/95 px-2 py-2 backdrop-blur-md">
        {NAV_ITEMS.map((item) => {
          const active = pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-medium transition-colors ${
                active ? "text-[#B8F36B]" : "text-[#929AA5] hover:text-[#F5F7FA]"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
