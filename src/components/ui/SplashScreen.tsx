"use client";

import React, { useEffect, useState } from "react";

const SPLASH_SESSION_KEY = "skuterran_splash_shown";

export function SplashScreen() {
  const [visible, setVisible] = useState(false);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(SPLASH_SESSION_KEY)) {
        return;
      }
      sessionStorage.setItem(SPLASH_SESSION_KEY, "1");
    } catch {
      // Ignore storage errors and still show splash once on mount
    }

    setVisible(true);
    const fadeTimer = window.setTimeout(() => setFading(true), 650);
    const hideTimer = window.setTimeout(() => setVisible(false), 950);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      style={{ backgroundColor: "#F3F5F7" }}
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-8 transition-opacity duration-300 ${
        fading ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/figma/home-banner.png" alt="SKUTERRAN" className="w-full max-w-[804px] object-contain" />
      <div className="h-1 w-16 overflow-hidden rounded-full bg-[#DCE6DF]" aria-hidden="true">
        <div className="h-full w-1/2 animate-pulse rounded-full bg-[#37BD6B]" />
      </div>
    </div>
  );
}
