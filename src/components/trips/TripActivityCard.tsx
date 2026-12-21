"use client";

import Link from "next/link";
import { Trash2 } from "lucide-react";

interface TripActivityCardProps {
  href: string;
  title: string;
  distance: string;
  isDraft?: boolean;
  shareLabel: string;
  onShare: () => void;
  onDelete?: () => void;
  deleteLabel?: string;
}

export function TripActivityCard({ href, title, distance, isDraft, shareLabel, onShare, onDelete, deleteLabel }: TripActivityCardProps) {
  const unitStart = distance.lastIndexOf(" ");
  return (
    <article className="relative flex items-center gap-3 rounded-xl border border-[#282E38] bg-[#14181E] p-3">
      <Link href={href} aria-label={`${title}, ${distance}${isDraft ? ", Draft" : ""}`} className="min-w-0 flex-1 rounded-lg focus-visible:outline-2 focus-visible:outline-[#B6FF29]">
        <p className="text-base font-bold leading-5 tabular-nums text-[#FEFFFF]">
          {unitStart > 0 ? distance.slice(0, unitStart) : distance}
          {unitStart > 0 && <span className="ml-1 text-xs text-[#B6FF29]">{distance.slice(unitStart + 1)}</span>}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <p className="text-xs leading-4 text-[#FEFFFF]/70">{title}</p>
          {isDraft && <span className="rounded-full border border-amber-400/50 bg-amber-400/10 px-2 py-0.5 text-xs font-semibold text-amber-300">Draft</span>}
        </div>
      </Link>
      <button type="button" onClick={onShare} aria-label={shareLabel} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl hover:bg-[#1C222B] focus-visible:outline-2 focus-visible:outline-[#B6FF29]">
        <img src="/figma/latest/191666e0d365b199.svg" alt="" width="20" height="20" />
      </button>
      {onDelete && <button type="button" onClick={onDelete} aria-label={deleteLabel ?? "Delete trip"} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#FF6962] hover:bg-[#1C222B] focus-visible:outline-2 focus-visible:outline-[#B6FF29]"><Trash2 className="h-4 w-4" /></button>}
    </article>
  );
}
