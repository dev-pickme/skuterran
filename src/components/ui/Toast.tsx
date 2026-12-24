"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";

type ToastType = "success" | "error" | "info";

interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = "info") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
      setTimeout(() => dismiss(id), 4000);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+54px)] z-[9999] mx-auto flex w-full max-w-[402px] flex-col items-center gap-2 px-6">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto flex w-full max-w-[354px] items-center gap-2.5 rounded-full border border-[#E6EAEF] bg-[#FEFFFF]/95 px-4 py-2.5 text-xs font-medium text-[#1C1C1E] shadow-[0_12px_30px_rgba(28,28,30,0.14)] backdrop-blur-xl transition-all"
          >
            {t.type === "success" && (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#37BD6B]" />
            )}
            {t.type === "error" && (
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#F06464]" />
            )}
            {t.type === "info" && (
              <Info className="h-4 w-4 shrink-0 text-[#768190]" />
            )}
            <span className="flex-1 text-center leading-snug">{t.message}</span>
            <button
              onClick={() => dismiss(t.id)}
              className="shrink-0 text-[#768190] hover:text-[#1C1C1E]"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
