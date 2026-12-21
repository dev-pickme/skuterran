"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { Download, Share, PlusSquare, X } from "lucide-react";
import {
  applyThemePreference,
  readCachedSettings,
} from "@/hooks/useUserSettings";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface PwaInstallContextValue {
  canInstallAndroid: boolean;
  isIosSafari: boolean;
  isStandalone: boolean;
  promptAndroidInstall: () => Promise<void>;
  openIosGuide: () => void;
}

const PwaInstallContext = createContext<PwaInstallContextValue>({
  canInstallAndroid: false,
  isIosSafari: false,
  isStandalone: false,
  promptAndroidInstall: async () => {},
  openIosGuide: () => {},
});

export function usePwaInstall() {
  return useContext(PwaInstallContext);
}

const DISMISS_KEY = "skuterran_pwa_banner_dismissed_at";

export function PwaInstallProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isIosSafari, setIsIosSafari] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [showBanner, setShowBanner] = useState(false);
  const [showIosModal, setShowIosModal] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    applyThemePreference(readCachedSettings().theme);

    // Register Service Worker for PWA installability
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((window.navigator as { standalone?: boolean }).standalone);
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua);
    setIsIosSafari(isIos && !standalone);

    // Check if user recently dismissed banner
    let dismissedRecently = false;
    try {
      const ts = Number(localStorage.getItem(DISMISS_KEY) || "0");
      if (ts && Date.now() - ts < 7 * 86400 * 1000) {
        dismissedRecently = true;
      }
    } catch {
      // Ignore
    }

    if (isIos && !standalone && !dismissedRecently) {
      setShowBanner(true);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      if (!dismissedRecently) {
        setShowBanner(true);
      }
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setShowBanner(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const dismissBanner = useCallback(() => {
    setShowBanner(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Ignore
    }
  }, []);

  const promptAndroidInstall = useCallback(async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
      setShowBanner(false);
    }
  }, [deferredPrompt]);

  const openIosGuide = useCallback(() => {
    setShowIosModal(true);
  }, []);

  return (
    <PwaInstallContext.Provider
      value={{
        canInstallAndroid: Boolean(deferredPrompt),
        isIosSafari,
        isStandalone,
        promptAndroidInstall,
        openIosGuide,
      }}
    >
      {children}

      {/* Lightweight non-intrusive install banner on mobile web */}
      {showBanner && !isStandalone && (deferredPrompt || isIosSafari) && (
        <div className="fixed bottom-[calc(env(safe-area-inset-bottom)+6.75rem)] inset-x-3.5 z-[1120] mx-auto w-full max-w-[354px] overflow-hidden rounded-[18px] border border-[#282E38] bg-[#14181E] shadow-lg">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/figma/pwa-install-banner.png"
            alt="Skuterran electric scooter"
            className="h-[100px] w-full object-cover object-[center_72%]"
          />
          <div className="flex items-center justify-between gap-2 px-3 py-2.5">
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#F5F7FA]">Install SKUTERRAN</p>
              <p className="truncate text-xs text-[#929AA5]">
                {deferredPrompt ? "Pasang ke layar utama." : "Tambahkan ke Home Screen."}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                onClick={deferredPrompt ? promptAndroidInstall : () => setShowIosModal(true)}
                className="inline-flex h-9 items-center gap-1 rounded-xl bg-[#B6FF29] px-3 text-xs font-bold text-[#0B0D10]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Install</span>
              </button>
              <button
                onClick={dismissBanner}
                className="flex h-9 w-8 items-center justify-center text-[#929AA5] hover:text-[#F5F7FA]"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* iOS Add to Home Screen Instructions Modal */}
      {showIosModal && (
        <div className="page-gutter fixed inset-0 z-[1200] flex items-center justify-center bg-black/80 py-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#282E38] bg-[#15191F] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#F5F7FA]">
                Install di iOS (Safari)
              </h3>
              <button
                onClick={() => setShowIosModal(false)}
                className="text-[#929AA5] hover:text-[#F5F7FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ol className="space-y-3 text-xs text-[#929AA5]">
              <li className="flex items-start gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#1C222B] text-[#B6FF29]">
                  <Share className="h-3.5 w-3.5" />
                </span>
                <span>
                  Ketuk tombol <strong className="text-[#F5F7FA]">Share</strong>{" "}
                  di bar bawah Safari.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#1C222B] text-[#B6FF29]">
                  <PlusSquare className="h-3.5 w-3.5" />
                </span>
                <span>
                  Pilih{" "}
                  <strong className="text-[#F5F7FA]">Add to Home Screen</strong>{" "}
                  lalu ketuk <strong className="text-[#F5F7FA]">Add</strong>.
                </span>
              </li>
            </ol>

            <button
              onClick={() => setShowIosModal(false)}
              className="w-full rounded-xl bg-[#B6FF29] py-2.5 text-xs font-bold text-[#0B0D10]"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </PwaInstallContext.Provider>
  );
}
