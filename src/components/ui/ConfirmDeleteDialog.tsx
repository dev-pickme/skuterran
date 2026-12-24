"use client";

import { useEffect } from "react";
import { Loader2 } from "lucide-react";

interface ConfirmDeleteDialogProps {
  open: boolean;
  title: string;
  message: string;
  cancelLabel: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
  busy?: boolean;
  tone?: "danger" | "primary";
}

export function ConfirmDeleteDialog({
  open,
  title,
  message,
  cancelLabel,
  confirmLabel,
  onCancel,
  onConfirm,
  busy = false,
  tone = "danger",
}: ConfirmDeleteDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[1450] flex items-center justify-center bg-black/35 px-6 backdrop-blur-[6px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-desc"
        className="w-full max-w-[274px] overflow-hidden rounded-[20px] bg-white/95 text-center shadow-[0_20px_50px_rgba(0,0,0,0.18)] backdrop-blur-2xl"
      >
        <div className="px-5 pt-5 pb-4">
          <h2
            id="confirm-dialog-title"
            className="text-[16px] font-semibold leading-[22px] tracking-[-0.015em] text-[#1C1C1E]"
          >
            {title}
          </h2>
          <p
            id="confirm-dialog-desc"
            className="mt-1.5 text-[13px] leading-[18px] text-[#3C3C43]/80"
          >
            {message}
          </p>
        </div>

        <div className="grid grid-cols-2 divide-x divide-[#E5E5EA] border-t border-[#E5E5EA]">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="flex h-[44px] items-center justify-center text-[15px] font-normal text-[#1C1C1E]/80 transition-colors hover:bg-black/[0.03] active:bg-black/[0.06] disabled:opacity-45"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`flex h-[44px] items-center justify-center gap-1.5 text-[15px] font-semibold transition-colors hover:bg-black/[0.03] active:bg-black/[0.06] disabled:opacity-55 ${
              tone === "danger" ? "text-[#FF3B30]" : "text-[#37BD6B]"
            }`}
          >
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
