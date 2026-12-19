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
    const fadeTimer = window.setTimeout(() => setFading(true), 950);
    const hideTimer = window.setTimeout(() => setVisible(false), 1350);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      style={{ backgroundColor: "#0B0D10" }}
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center transition-opacity duration-400 ${
        fading ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <div className="relative flex items-center justify-center">
        {/* Neon ambient glow */}
        <div
          style={{ backgroundColor: "rgba(182, 255, 41, 0.2)" }}
          className="absolute h-36 w-36 rounded-full blur-3xl animate-pulse"
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logo.png"
          alt="SKUTERRAN"
          className="relative h-24 w-auto object-contain drop-shadow-[0_0_24px_rgba(182,255,41,0.55)] transition-transform duration-500"
        />
      </div>
    </div>
  );
}
