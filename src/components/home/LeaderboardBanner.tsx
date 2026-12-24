import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

interface LeaderboardBannerProps {
  isEn?: boolean;
}

export function LeaderboardBanner({ isEn = true }: LeaderboardBannerProps) {
  return (
    <Link
      href="/peringkat"
      aria-label={isEn ? "Open Skuterran Leaderboard" : "Buka Skuterran Leaderboard"}
      className="group relative flex h-[80px] w-full items-center justify-between overflow-hidden rounded-2xl bg-[#37BD6B] px-4 text-white shadow-[0_6px_18px_rgba(55,189,107,0.28)] transition-transform active:scale-[0.99]"
    >
      {/* Decorative Speed Track Arcs & Ambient Glow */}
      <svg
        aria-hidden="true"
        viewBox="0 0 354 80"
        fill="none"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <defs>
          <radialGradient id="lb-glow" cx="82%" cy="48%" r="36%">
            <stop offset="0%" stopColor="#B6FF29" stopOpacity="0.45" />
            <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#37BD6B" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="lb-sweep" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>

        <circle cx="292" cy="38" r="56" fill="url(#lb-glow)" />

        {/* Subtle podium / speed block shapes */}
        <path
          d="M214 80L246 0H354V80H214Z"
          fill="#2CA95C"
          fillOpacity="0.55"
        />
        <path
          d="M-12 72C48 56 108 62 178 24C214 4 248 -2 276 4"
          stroke="url(#lb-sweep)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M16 86C74 68 128 72 192 38C222 22 252 16 278 20"
          stroke="#FFFFFF"
          strokeOpacity="0.14"
          strokeWidth="1.5"
          strokeLinecap="round"
        />

        {/* Subtle podium silhouette behind trophy */}
        <rect x="262" y="64" width="14" height="16" rx="2" fill="#FFFFFF" fillOpacity="0.14" />
        <rect x="278" y="58" width="22" height="22" rx="2" fill="#FFFFFF" fillOpacity="0.2" />
        <rect x="302" y="67" width="14" height="13" rx="2" fill="#FFFFFF" fillOpacity="0.12" />

        {/* Sparkle stars & floating confetti */}
        <path
          d="M244 16L245.6 20.4L250 22L245.6 23.6L244 28L242.4 23.6L238 22L242.4 20.4L244 16Z"
          fill="#FFE875"
        />
        <path
          d="M328 18L329.1 20.9L332 22L329.1 23.1L328 26L326.9 23.1L324 22L326.9 20.9L328 18Z"
          fill="#FFFFFF"
          fillOpacity="0.9"
        />
        <circle cx="256" cy="48" r="2.2" fill="#B6FF29" />
        <circle cx="334" cy="45" r="2.5" fill="#FFE875" fillOpacity="0.9" />
        <circle cx="234" cy="60" r="1.5" fill="#FFFFFF" fillOpacity="0.65" />
        <circle cx="319" cy="11" r="1.5" fill="#B6FF29" fillOpacity="0.85" />
      </svg>

      {/* Left Content */}
      <div className="relative z-10 min-w-0 flex-1 pr-3">
        <span className="inline-flex items-center gap-1 rounded-full bg-white/18 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
          <span className="h-1.5 w-1.5 rounded-full bg-[#FFE875]" />
          {isEn ? "Monthly Ranking" : "Peringkat Bulanan"}
        </span>
        <h3 className="mt-1 truncate text-[15px] font-bold leading-tight tracking-tight text-white">
          Skuterran Leaderboard
        </h3>
        <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium leading-none text-white/90">
          <span className="truncate">
            {isEn ? "Climb the ranks & beat the pack" : "Kejar peringkat teratas bulan ini"}
          </span>
          <ArrowRight className="h-3 w-3 shrink-0 transition-transform group-hover:translate-x-0.5" />
        </p>
      </div>

      {/* Right Golden Trophy Illustration */}
      <div className="relative z-10 flex h-[68px] w-[72px] shrink-0 items-center justify-center">
        <svg
          aria-hidden="true"
          viewBox="0 0 68 68"
          fill="none"
          className="h-[66px] w-[66px] drop-shadow-[0_4px_10px_rgba(14,72,36,0.28)]"
        >
          <defs>
            <linearGradient id="cup-gold" x1="18" y1="10" x2="50" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFF2A6" />
              <stop offset="45%" stopColor="#FFD23F" />
              <stop offset="100%" stopColor="#E89400" />
            </linearGradient>
            <linearGradient id="cup-rim" x1="16" y1="10" x2="52" y2="16" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFF9D6" />
              <stop offset="100%" stopColor="#FFC82C" />
            </linearGradient>
            <linearGradient id="pedestal-base" x1="20" y1="50" x2="48" y2="62" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#DCF5E6" />
            </linearGradient>
          </defs>

          {/* Left & Right Trophy Handles */}
          <path
            d="M21 17H13.5C11.5 17 10 18.6 10.2 20.6C10.9 27.2 15 31.8 21.5 32.8"
            stroke="#FFD23F"
            strokeWidth="3.6"
            strokeLinecap="round"
          />
          <path
            d="M47 17H54.5C56.5 17 58 18.6 57.8 20.6C57.1 27.2 53 31.8 46.5 32.8"
            stroke="#E89400"
            strokeWidth="3.6"
            strokeLinecap="round"
          />

          {/* Cup Stem */}
          <path d="M30.5 38H37.5L39 48H29L30.5 38Z" fill="#E89400" />
          <rect x="27" y="47" width="14" height="3.5" rx="1.75" fill="#FFD23F" />

          {/* Cup Body */}
          <path
            d="M20 13H48V24.5C48 33.2 41.8 39.5 34 39.5C26.2 39.5 20 33.2 20 24.5V13Z"
            fill="url(#cup-gold)"
          />

          {/* Specular Shine Highlight */}
          <path
            d="M24 17V24.5C24 28.8 26.2 32.3 29.4 34.4"
            stroke="#FFF9D6"
            strokeOpacity="0.85"
            strokeWidth="2.4"
            strokeLinecap="round"
          />

          {/* Top Rim */}
          <rect x="18" y="10.5" width="32" height="4.5" rx="2.25" fill="url(#cup-rim)" />

          {/* Star Badge on Cup */}
          <path
            d="M34 19.5L35.7 23L39.5 23.5L36.7 26.1L37.4 29.9L34 28.1L30.6 29.9L31.3 26.1L28.5 23.5L32.3 23L34 19.5Z"
            fill="#FFFFFF"
            fillOpacity="0.95"
          />

          {/* Pedestal Base */}
          <rect x="22" y="50.5" width="24" height="9.5" rx="2.5" fill="url(#pedestal-base)" />
          <rect x="28" y="53" width="12" height="4.5" rx="1.5" fill="#37BD6B" />
        </svg>
      </div>
    </Link>
  );
}
