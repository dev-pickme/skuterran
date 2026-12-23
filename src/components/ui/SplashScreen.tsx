"use client";

import React, { useEffect, useState } from "react";

const SPLASH_SESSION_KEY = "skuterran_splash_shown_v2";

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
    const fadeTimer = window.setTimeout(() => setFading(true), 250);
    const hideTimer = window.setTimeout(() => setVisible(false), 400);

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
      className={`fixed inset-0 z-[9999] flex items-center justify-center transition-opacity duration-300 ${
        fading ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt="" width="88" height="85" className="h-[85px] w-[88px] object-contain" />
    </div>
  );
}
