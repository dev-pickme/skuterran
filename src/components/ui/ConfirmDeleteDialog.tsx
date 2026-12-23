"use client";

interface ConfirmDeleteDialogProps {
  open: boolean;
  title: string;
  message: string;
  cancelLabel: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDeleteDialog({
  open,
  title,
  message,
  cancelLabel,
  confirmLabel,
  onCancel,
  onConfirm,
}: ConfirmDeleteDialogProps) {
  if (!open) return null;
  return (
    <div className="page-gutter fixed inset-0 z-[1300] flex items-center justify-center bg-black/75 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
      <section role="alertdialog" aria-modal="true" aria-labelledby="confirm-delete-title" className="w-full max-w-[354px] rounded-2xl border border-[#E0E5E9] bg-[#FAFAFA] p-4 shadow-2xl">
        <h2 id="confirm-delete-title" className="text-base font-bold text-[#1C1C1E]">{title}</h2>
        <p className="mt-2 text-sm leading-5 text-[#768190]">{message}</p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" onClick={onCancel} className="min-h-11 rounded-xl border border-[#E0E5E9] bg-[#E7EAEE] text-xs font-semibold text-[#1C1C1E]">{cancelLabel}</button>
          <button type="button" onClick={onConfirm} className="min-h-11 rounded-xl bg-[#FF6962] text-xs font-bold text-[#1C1C1E]">{confirmLabel}</button>
        </div>
      </section>
    </div>
  );
}
