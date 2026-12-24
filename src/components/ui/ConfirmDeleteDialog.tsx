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
      className="fixed inset-0 z-[1450] flex items-center justify-center bg-black/40 px-6 backdrop-blur-[6px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-desc"
        className="w-full max-w-[280px] overflow-hidden rounded-[22px] border border-[#E6EAEF] bg-[#FEFFFF] text-center shadow-[0_20px_50px_rgba(28,28,30,0.16)]"
      >
        <div className="px-5 pt-5 pb-4">
          <h2
            id="confirm-dialog-title"
            className="text-[16px] font-bold leading-[22px] tracking-tight text-[#1C1C1E]"
          >
            {title}
          </h2>
          <p
            id="confirm-dialog-desc"
            className="mt-1.5 text-[13px] leading-[18px] text-[#768190]"
          >
            {message}
          </p>
        </div>

        <div className="grid grid-cols-2 divide-x divide-[#E6EAEF] border-t border-[#E6EAEF]">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="flex h-11 items-center justify-center text-[14px] font-semibold text-[#768190] transition-colors hover:bg-[#F3F5F7] active:bg-[#E7EAEE] disabled:opacity-45"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`flex h-11 items-center justify-center gap-1.5 text-[14px] font-bold transition-colors disabled:opacity-55 ${
              tone === "danger"
                ? "text-[#F06464] hover:bg-[#F06464]/5 active:bg-[#F06464]/10"
                : "text-[#37BD6B] hover:bg-[#37BD6B]/5 active:bg-[#37BD6B]/10"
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
