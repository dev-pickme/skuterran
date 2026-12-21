"use client";

import Link from "next/link";
import { ChevronRight, Share2 } from "lucide-react";
import { StatusBadge } from "@/components/trips/StatusBadge";
import type { Trip } from "@/types/database";

interface TripActivityCardProps {
  trip: Trip;
  href: string;
  dateLabel: string;
  title: string;
  distance: string;
  shareLabel: string;
  onShare: () => void;
}

export function TripActivityCard({ trip, href, dateLabel, title, distance, shareLabel, onShare }: TripActivityCardProps) {
  return (
    <article className="relative rounded-[28px] border border-[#282E38] bg-[#15191F] p-4 transition-colors hover:border-[#B8F36B]/40 sm:p-5">
      <Link
        href={href}
        aria-label={`${title}, ${distance}`}
        className="absolute inset-0 z-0 rounded-[28px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B8F36B]"
      />
      <div className="pointer-events-none relative z-10 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-[#929AA5] sm:text-sm">{dateLabel}</p>
          <p className="mt-1 truncate text-base font-semibold text-[#F5F7FA] sm:text-lg">{title}</p>
        </div>
        <div className="pointer-events-auto flex shrink-0 items-center gap-2">
          <StatusBadge status={trip.status} />
          <button
            type="button"
            onClick={onShare}
            aria-label={shareLabel}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#282E38] bg-[#0B0D10] text-[#B8F36B] sm:h-11 sm:w-11"
          >
            <Share2 className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="pointer-events-none relative z-10 mt-4 flex items-center justify-between border-t border-[#282E38] pt-3.5">
        <p className="text-lg font-bold tabular-nums text-[#F5F7FA] sm:text-xl">{distance}</p>
        <ChevronRight className="h-5 w-5 text-[#929AA5]" />
      </div>
    </article>
  );
}
