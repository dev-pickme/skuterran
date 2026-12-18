"use client";

import React from "react";
import { Trophy, Globe, Calendar, Award, Lock } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";

const PLANNED_RANKINGS = [
  {
    icon: Globe,
    title: "Global Ranking",
    desc: "Peringkat jarak tempuh seluruh pengendara SKUTERRAN.",
  },
  {
    icon: Calendar,
    title: "Weekly & Monthly Ranking",
    desc: "Kompetisi jarak tempuh mingguan dan bulanan.",
  },
  {
    icon: Award,
    title: "User Position & Profile Preview",
    desc: "Pantau posisi Anda dan lihat profil rider teratas.",
  },
];

export default function PeringkatPage() {
  return (
    <AppShell>
      <div className="space-y-8">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-[#B8F36B]">
            Komunitas & Kompetisi
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F5F7FA] sm:text-3xl">
            Peringkat
          </h1>
        </div>

        <div className="relative overflow-hidden rounded-3xl border border-[#B8F36B]/30 bg-[#15191F] p-8 sm:p-10 text-center">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#B8F36B]/15 text-[#B8F36B] border border-[#B8F36B]/30">
            <Trophy className="h-8 w-8" />
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B8F36B]/40 bg-[#B8F36B]/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-widest text-[#B8F36B]">
            <Lock className="h-3 w-3" />
            Coming Soon — Online
          </span>

          <h2 className="mt-4 text-xl font-bold text-[#F5F7FA] sm:text-2xl">
            Leaderboard Segera Hadir
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#929AA5]">
            Bandingkan total jarak perjalanan dan konsistensi berkendara Anda
            bersama pengguna SKUTERRAN lainnya setelah fitur online aktif.
          </p>

          <div className="mt-8 grid gap-4 text-left sm:grid-cols-3">
            {PLANNED_RANKINGS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-[#282E38] bg-[#0B0D10] p-4"
                >
                  <Icon className="h-5 w-5 text-[#B8F36B]" />
                  <h3 className="mt-3 text-sm font-semibold text-[#F5F7FA]">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-xs text-[#929AA5]">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
