"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Leaf, Share2, X } from "lucide-react";
import { computeEcoStats } from "@/lib/eco-stats";
import { formatDistance, formatDuration, formatSpeed } from "@/lib/geo";
import type { DistanceUnit, SpeedUnit, Trip } from "@/types/database";

interface TripCompletedModalProps {
  trip: Trip;
  distanceUnit: DistanceUnit;
  speedUnit: SpeedUnit;
  isEn: boolean;
  onShare: () => void;
  onClose: () => void;
}

export function TripCompletedModal({
  trip,
  distanceUnit,
  speedUnit,
  isEn,
  onShare,
  onClose,
}: TripCompletedModalProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const isRouteTrip = trip.trip_type === "route" && Boolean(trip.destination_name);
  const tripSubtitle = isRouteTrip
    ? (trip.destination_name as string)
    : new Date(trip.end_time || trip.start_time).toLocaleString(
        isEn ? "en-US" : "id-ID",
        {
          weekday: "short",
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }
      );

  const distFmt = formatDistance(trip.total_distance_m, distanceUnit);
  const avgFmt = formatSpeed(trip.average_speed_kmh, speedUnit);
  const maxFmt = formatSpeed(trip.max_speed_kmh, speedUnit);
  const timeValue = formatDuration(trip.total_duration_seconds);
  const eco = computeEcoStats(trip.total_distance_m);

  const metrics = [
    {
      key: "distance",
      label: isEn ? "Distance" : "Jarak",
      value: distFmt.value,
      unit: distFmt.unitLabel,
      icon: "stat-distance",
      highlight: true,
    },
    {
      key: "time",
      label: isEn ? "Time" : "Waktu Tempuh",
      value: timeValue,
      unit: "",
      icon: "stat-time",
      highlight: false,
    },
    {
      key: "avg",
      label: isEn ? "Avg Speed" : "Rata-rata",
      value: avgFmt.value,
      unit: avgFmt.unitLabel,
      icon: "stat-avg",
      highlight: false,
    },
    {
      key: "max",
      label: isEn ? "Max Speed" : "Kecepatan Maks",
      value: maxFmt.value,
      unit: maxFmt.unitLabel,
      icon: "stat-max",
      highlight: false,
    },
  ];

  return (
    <div
      className="page-gutter fixed inset-0 z-[1200] flex items-center justify-center bg-black/40 py-4 backdrop-blur-[6px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="trip-completed-title"
        className="relative w-full max-w-[354px] space-y-4 rounded-[24px] border border-[#E6EAEF] bg-[#FEFFFF] p-5 shadow-[0_20px_50px_rgba(28,28,30,0.16)]"
      >
        {/* Top-right subtle dismiss button */}
        <button
          type="button"
          onClick={onClose}
          aria-label={isEn ? "Close" : "Tutup"}
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-[#768190] transition-colors hover:bg-[#F3F5F7] hover:text-[#1C1C1E]"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Centered iOS-minimalist Celebration Header */}
        <header className="flex flex-col items-center px-6 pt-1 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#37BD6B]/12 text-[#37BD6B] ring-4 ring-[#37BD6B]/[0.07]">
            <CheckCircle2 className="h-6 w-6" />
          </span>

          <span className="mt-3 inline-flex items-center rounded-full bg-[#37BD6B]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#37BD6B]">
            {isRouteTrip
              ? isEn
                ? "Route Ride"
                : "Rute"
              : "Free Drive"}
          </span>

          <h3
            id="trip-completed-title"
            className="mt-1.5 text-[18px] font-bold leading-6 tracking-tight text-[#1C1C1E]"
          >
            {isEn ? "Trip Completed" : "Perjalanan Selesai"}
          </h3>

          <p className="mt-0.5 max-w-full truncate text-xs text-[#768190]">
            {tripSubtitle}
          </p>
        </header>

        {/* 2x2 Bento Stat Cards matching Skuterran Telemetry UI */}
        <div className="grid grid-cols-2 gap-2.5">
          {metrics.map((stat) => (
            <div
              key={stat.key}
              className={`flex min-w-0 flex-col justify-between rounded-2xl border p-3.5 ${
                stat.highlight
                  ? "border-[#37BD6B]/35 bg-[#37BD6B]/[0.06]"
                  : "border-[#E6EAEF] bg-[#F8FAFB]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-[11px] font-semibold text-[#768190]">
                  {stat.label}
                </span>
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${
                    stat.highlight ? "bg-[#37BD6B]/15" : "bg-[#37BD6B]/12"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-[13px] w-[13px] bg-[#37BD6B]"
                    style={{
                      mask: `url('/figma/${stat.icon}.svg') center / contain no-repeat`,
                      WebkitMask: `url('/figma/${stat.icon}.svg') center / contain no-repeat`,
                    }}
                  />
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
          ))}
        </div>

        {/* Compact Eco Impact Summary */}
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#37BD6B]/20 bg-[#37BD6B]/[0.06] px-3 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#248A4D]">
            <Leaf className="h-3.5 w-3.5 shrink-0 text-[#37BD6B]" />
            <span>{isEn ? "Eco Saved" : "Hemat Eco"}</span>
          </span>
          <span className="truncate font-bold tabular-nums text-[#1C1C1E]">
            {eco.co2Value} {eco.co2Unit} CO2 · {eco.costValue} {eco.costUnit}
          </span>
        </div>

        {/* Actions */}
        <div className="space-y-2.5 pt-0.5">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[42px] items-center justify-center rounded-xl border border-[#E6EAEF] bg-[#F3F5F7] text-xs font-bold text-[#1C1C1E] transition-colors hover:bg-[#E7EAEE]"
            >
              {isEn ? "Done" : "Selesai"}
            </button>
            <button
              type="button"
              onClick={onShare}
              className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#37BD6B] text-xs font-bold text-white shadow-[0_6px_16px_rgba(55,189,107,0.25)] transition-colors hover:bg-[#2EA65D]"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>{isEn ? "Share" : "Bagikan"}</span>
            </button>
          </div>

          <div className="text-center">
            <Link
              href={`/home/${trip.id}?from=history`}
              onClick={onClose}
              className="inline-flex items-center gap-1 py-0.5 text-xs font-semibold text-[#768190] transition-colors hover:text-[#37BD6B]"
            >
              <span>{isEn ? "View Trip Details" : "Lihat Detail Perjalanan"}</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
