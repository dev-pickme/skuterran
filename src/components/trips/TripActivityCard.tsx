"use client";

import Link from "next/link";
import { Share2 } from "lucide-react";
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
  const unitStart = distance.lastIndexOf(" ");
  return (
    <article className="relative rounded-xl border border-[#282E38] bg-[#14181E] p-3 transition-colors hover:border-[#B6FF29]/40">
      <Link
        href={href}
        aria-label={`${title}, ${distance}`}
        className="absolute inset-0 z-0 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B6FF29]"
      />
      <div className="pointer-events-none relative z-10 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-[#FEFFFF]/70">{dateLabel}</p>
          <p className="mt-2 truncate text-base font-bold text-[#FEFFFF]">{title}</p>
        </div>
        <div className="pointer-events-auto flex shrink-0 items-center gap-3">
          <StatusBadge status={trip.status} />
          <button
            type="button"
            onClick={onShare}
            aria-label={shareLabel}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[#B6FF29]"
          >
            <Share2 className="h-5 w-5" />
          </button>
        </div>
      </div>
      <div className="pointer-events-none relative z-10 mt-[13px] border-t border-[#282E38] pt-[13px]">
        <p className="text-base font-bold tabular-nums text-[#FEFFFF]">{unitStart > 0 ? distance.slice(0, unitStart) : distance}{unitStart > 0 && <span className="ml-1 text-xs text-[#B6FF29]">{distance.slice(unitStart + 1)}</span>}</p>
      </div>
    </article>
  );
}
