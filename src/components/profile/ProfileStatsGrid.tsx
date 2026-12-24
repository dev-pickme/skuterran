"use client";

import React from "react";
import { Fuel, Leaf, Trophy, Wallet } from "lucide-react";
import { computeEcoStats } from "@/lib/eco-stats";
import {
  formatDistance,
  formatDuration,
  formatSpeed,
} from "@/lib/geo";
import type { DistanceUnit, SpeedUnit } from "@/types/database";

interface ProfileStatsGridProps {
  totalDistM: number;
  totalDurS: number;
  avgSpeedKmh: number;
  maxSpeedKmh: number;
  weekRank: number | null;
  distanceUnit: DistanceUnit;
  speedUnit: SpeedUnit;
}

interface StatCardEntry {
  key: string;
  label: string;
  value: string;
  unit: string;
  svgIcon?: string;
  LucideIcon?: React.ComponentType<{ className?: string }>;
}

export function ProfileStatsGrid({
  totalDistM,
  totalDurS,
  avgSpeedKmh,
  maxSpeedKmh,
  weekRank,
  distanceUnit,
  speedUnit,
}: ProfileStatsGridProps) {
  const distFmt = formatDistance(totalDistM, distanceUnit);
  const avgFmt = formatSpeed(avgSpeedKmh, speedUnit);
  const maxFmt = formatSpeed(maxSpeedKmh, speedUnit);
  const eco = computeEcoStats(totalDistM);

  const stats: StatCardEntry[] = [
    {
      key: "distance",
      label: "Distance",
      value: distFmt.value,
      unit: distFmt.unitLabel,
      svgIcon: "stat-distance",
    },
    {
      key: "avg-speed",
      label: "Avg Speed",
      value: avgFmt.value,
      unit: avgFmt.unitLabel,
      svgIcon: "stat-avg",
    },
    {
      key: "total-time",
      label: "Total Time",
      value: formatDuration(totalDurS),
      unit: "",
      svgIcon: "stat-time",
    },
    {
      key: "max-speed",
      label: "Max Speed",
      value: maxFmt.value,
      unit: maxFmt.unitLabel,
      svgIcon: "stat-max",
    },
    {
      key: "co2-save",
      label: "CO2 Save",
      value: eco.co2Value,
      unit: eco.co2Unit,
      LucideIcon: Leaf,
    },
    {
      key: "fuel-save",
      label: "Fuel Save",
      value: eco.fuelValue,
      unit: eco.fuelUnit,
      LucideIcon: Fuel,
    },
    {
      key: "cost-save",
      label: "Cost Save",
      value: eco.costValue,
      unit: eco.costUnit,
      LucideIcon: Wallet,
    },
    {
      key: "week-rank",
      label: "Week Rank",
      value: weekRank !== null ? `#${weekRank}` : "—",
      unit: weekRank !== null ? "rank" : "",
      LucideIcon: Trophy,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-2.5">
      {stats.map((stat) => {
        const IconComp = stat.LucideIcon;
        return (
          <div
            key={stat.key}
            className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#E6EAEF] bg-white p-3.5 shadow-[0_2px_10px_rgba(28,28,30,0.03)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-[11px] font-semibold text-[#768190]">
                {stat.label}
              </span>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#37BD6B]/12">
                {stat.svgIcon ? (
                  <span
                    aria-hidden="true"
                    className="h-[13px] w-[13px] bg-[#37BD6B]"
                    style={{
                      mask: `url('/figma/${stat.svgIcon}.svg') center / contain no-repeat`,
                      WebkitMask: `url('/figma/${stat.svgIcon}.svg') center / contain no-repeat`,
                    }}
                  />
                ) : IconComp ? (
                  <IconComp className="h-3.5 w-3.5 shrink-0 text-[#37BD6B]" />
                ) : null}
              </span>
            </div>
            <div className="mt-2.5 flex min-w-0 flex-wrap items-baseline gap-x-1 leading-none">
              <span className="text-[19px] font-bold leading-none tabular-nums text-[#1C1C1E]">
                {stat.value}
              </span>
              {stat.unit && (
                <span className="text-[11px] font-bold text-[#37BD6B]">
                  {stat.unit}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
