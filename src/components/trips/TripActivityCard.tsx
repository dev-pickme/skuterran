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

const REVEAL_WIDTH = 72;

export function TripActivityCard({
  href,
  title,
  distance,
  isDraft,
  shareLabel,
  onShare,
  onDelete,
  deleteLabel,
  swipeToDelete,
}: TripActivityCardProps) {
  const [revealed, setRevealed] = useState(false);
  const [dragOffset, setDragOffset] = useState<number | null>(null);
  const startX = useRef<number | null>(null);
  const startY = useRef<number | null>(null);
  const baseOffset = useRef(0);
  const draggingHorizontal = useRef(false);
  const suppressClick = useRef(false);
  const unitStart = distance.lastIndexOf(" ");

  const swipeEnabled = Boolean(swipeToDelete && onDelete);
  const translateX =
    dragOffset !== null ? dragOffset : revealed ? -REVEAL_WIDTH : 0;

  const finishGesture = (clientX: number) => {
    if (startX.current === null) return;
    const dx = clientX - startX.current;
    startX.current = null;
    startY.current = null;

    if (draggingHorizontal.current) {
      const finalOffset = baseOffset.current + dx;
      setRevealed(finalOffset <= -REVEAL_WIDTH * 0.45);
      draggingHorizontal.current = false;
      setDragOffset(null);
      window.setTimeout(() => {
        suppressClick.current = false;
      }, 250);
    } else {
      setDragOffset(null);
    }
  };

  const revealProgress = Math.min(1, Math.max(0, -translateX / 24));

  return (
    <div className="relative overflow-hidden rounded-2xl">
      {swipeEnabled && onDelete && (
        <button
          type="button"
          tabIndex={revealed ? 0 : -1}
          aria-hidden={!revealed}
          onClick={() => {
            setRevealed(false);
            onDelete();
          }}
          aria-label={deleteLabel ?? "Delete trip"}
          style={{ opacity: revealProgress }}
          className={`absolute inset-y-0 right-0 flex w-[72px] items-center justify-center bg-[#F06464] text-white transition-colors hover:bg-[#E05353] ${
            revealProgress === 0 ? "pointer-events-none" : ""
          }`}
        >
          <Trash2 className="h-5 w-5" />
        </button>
      )}
      <article
        onPointerDown={(event) => {
          if (!swipeEnabled) return;
          if (event.pointerType === "mouse" && event.button !== 0) return;
          startX.current = event.clientX;
          startY.current = event.clientY;
          baseOffset.current = revealed ? -REVEAL_WIDTH : 0;
          draggingHorizontal.current = false;
        }}
        onPointerMove={(event) => {
          if (!swipeEnabled || startX.current === null || startY.current === null) {
            return;
          }
          const dx = event.clientX - startX.current;
          const dy = event.clientY - startY.current;
          if (!draggingHorizontal.current) {
            if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
              startX.current = null;
              startY.current = null;
              return;
            }
            if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) {
              draggingHorizontal.current = true;
              suppressClick.current = true;
              try {
                event.currentTarget.setPointerCapture?.(event.pointerId);
              } catch {
                // Ignore pointer capture rejection on unsupported targets.
              }
            }
          }
          if (draggingHorizontal.current) {
            const nextOffset = Math.max(
              -84,
              Math.min(0, baseOffset.current + dx)
            );
            setDragOffset(nextOffset);
          }
        }}
        onPointerUp={(event) => finishGesture(event.clientX)}
        onPointerCancel={(event) => finishGesture(event.clientX)}
        onDragStart={(event) => {
          if (swipeEnabled) event.preventDefault();
        }}
        className={`relative z-10 flex items-center gap-3 rounded-2xl border border-[#E6EAEF] bg-white p-3.5 shadow-[0_2px_10px_rgba(28,28,30,0.03)] touch-pan-y ${
          swipeEnabled ? "select-none" : ""
        } ${
          dragOffset !== null ? "transition-none" : "transition-transform duration-200 ease-out"
        }`}
        style={{
          transform: translateX !== 0 ? `translateX(${translateX}px)` : undefined,
        }}
      >
        <Link
          href={href}
          draggable={!swipeEnabled}
          onClick={(event) => {
            if (suppressClick.current || revealed) {
              event.preventDefault();
              setRevealed(false);
            }
          }}
          aria-label={`${title}, ${distance}${isDraft ? ", Draft" : ""}`}
          className="min-w-0 flex-1 rounded-lg focus-visible:outline-2 focus-visible:outline-[#37BD6B]"
        >
          <p className="text-base font-bold leading-5 tabular-nums text-[#1C1C1E]">
            {unitStart > 0 ? distance.slice(0, unitStart) : distance}
            {unitStart > 0 && (
              <span className="ml-1 text-xs text-[#37BD6B]">
                {distance.slice(unitStart + 1)}
              </span>
            )}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <p className="text-xs leading-4 text-[#1C1C1E]/70">{title}</p>
            {isDraft && (
              <span className="rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-700">
                Draft
              </span>
            )}
          </div>
        </Link>
        <button
          type="button"
          onClick={() => {
            if (revealed) {
              setRevealed(false);
              return;
            }
            onShare();
          }}
          aria-label={shareLabel}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl hover:bg-[#E7EAEE] focus-visible:outline-2 focus-visible:outline-[#37BD6B]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/figma/latest/191666e0d365b199.svg" alt="" width="20" height="20" />
        </button>
        {onDelete && !swipeToDelete && (
          <button
            type="button"
            onClick={onDelete}
            aria-label={deleteLabel ?? "Delete trip"}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#FF6962] hover:bg-[#E7EAEE] focus-visible:outline-2 focus-visible:outline-[#37BD6B]"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </article>
    </div>
  );
}
