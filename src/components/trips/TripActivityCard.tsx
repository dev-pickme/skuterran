"use client";

import Link from "next/link";
import { Trash2 } from "lucide-react";
import { useRef, useState } from "react";

interface TripActivityCardProps {
  href: string;
  title: string;
  distance: string;
  isDraft?: boolean;
  shareLabel: string;
  onShare: () => void;
  onDelete?: () => void;
  deleteLabel?: string;
  swipeToDelete?: boolean;
}

export function TripActivityCard({ href, title, distance, isDraft, shareLabel, onShare, onDelete, deleteLabel, swipeToDelete }: TripActivityCardProps) {
  const [revealed, setRevealed] = useState(false);
  const startX = useRef<number | null>(null);
  const suppressClick = useRef(false);
  const unitStart = distance.lastIndexOf(" ");
  return (
    <div className="relative overflow-hidden rounded-xl">
      {swipeToDelete && onDelete && <>
        <button type="button" tabIndex={revealed ? 0 : -1} onClick={onDelete} aria-label={deleteLabel ?? "Delete trip"} className="absolute inset-y-0 right-0 flex w-[72px] items-center justify-center bg-[#D94343] text-white"><Trash2 className="h-5 w-5" /></button>
      </>}
      <article
        onPointerDown={(event) => { if (swipeToDelete && event.pointerType === "touch") startX.current = event.clientX; }}
        onPointerUp={(event) => {
          if (startX.current === null) return;
          const delta = event.clientX - startX.current;
          startX.current = null;
          if (delta < -40) { setRevealed(true); suppressClick.current = true; window.setTimeout(() => { suppressClick.current = false; }, 350); }
          else if (delta > 40) setRevealed(false);
        }}
        className="relative z-10 flex items-center gap-3 rounded-xl border border-[#E0E5E9] bg-[#FAFAFA] p-3 transition-transform duration-200 touch-pan-y"
        style={{ transform: revealed ? "translateX(-72px)" : undefined }}
      >
      <Link href={href} onClick={(event) => { if (suppressClick.current) { event.preventDefault(); setRevealed(false); } }} aria-label={`${title}, ${distance}${isDraft ? ", Draft" : ""}`} className="min-w-0 flex-1 rounded-lg focus-visible:outline-2 focus-visible:outline-[#37BD6B]">
        <p className="text-base font-bold leading-5 tabular-nums text-[#1C1C1E]">
          {unitStart > 0 ? distance.slice(0, unitStart) : distance}
          {unitStart > 0 && <span className="ml-1 text-xs text-[#37BD6B]">{distance.slice(unitStart + 1)}</span>}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <p className="text-xs leading-4 text-[#1C1C1E]/70">{title}</p>
          {isDraft && <span className="rounded-full border border-amber-400/50 bg-amber-400/10 px-2 py-0.5 text-xs font-semibold text-amber-300">Draft</span>}
        </div>
      </Link>
      <button type="button" onClick={onShare} aria-label={shareLabel} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl hover:bg-[#E7EAEE] focus-visible:outline-2 focus-visible:outline-[#37BD6B]">
        <img src="/figma/latest/191666e0d365b199.svg" alt="" width="20" height="20" />
      </button>
      {onDelete && !swipeToDelete && <button type="button" onClick={onDelete} aria-label={deleteLabel ?? "Delete trip"} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#FF6962] hover:bg-[#E7EAEE] focus-visible:outline-2 focus-visible:outline-[#37BD6B]"><Trash2 className="h-4 w-4" /></button>}
      </article>
    </div>
  );
}
