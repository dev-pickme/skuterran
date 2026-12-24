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
    <div className="grid grid-cols-2 gap-3">
      {stats.map((stat) => {
        const IconComp = stat.LucideIcon;
        return (
          <div
            key={stat.key}
            className="flex min-h-[78px] min-w-0 flex-col justify-between gap-2 rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] p-3"
          >
            <div className="flex items-center justify-between gap-2 text-xs leading-4 text-[#1C1C1E]/70">
              <span>{stat.label}</span>
              {stat.svgIcon ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/figma/${stat.svgIcon}.svg`}
                  alt=""
                  width="12"
                  height="12"
                />
              ) : IconComp ? (
                <IconComp className="h-3.5 w-3.5 shrink-0 text-[#37BD6B]" />
              ) : null}
            </div>
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-1 gap-y-1 leading-none">
              <span className="text-lg font-bold tabular-nums text-[#1C1C1E]">
                {stat.value}
              </span>
              {stat.unit && (
                <span className="text-xs text-[#37BD6B]/70">{stat.unit}</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
