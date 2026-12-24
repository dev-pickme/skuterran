"use client";

import React, { useEffect, useState } from "react";
import { Download, Loader2, Share2, Trophy, X } from "lucide-react";
import { formatDistance, formatDuration } from "@/lib/geo";
import { useToast } from "@/components/ui/Toast";
import type { LeaderboardEntry } from "@/types/database";

export type LeaderboardPeriod = "weekly" | "monthly" | "last_month";
type CardTemplate = "dark" | "light" | "transparent";

interface ScopeRangeMeta {
  label: string;
  periodTitle: string;
  filenameSlug: string;
}

interface ShareLeaderboardModalProps {
  initialScope: LeaderboardPeriod;
  currentUserId: string | null;
  entriesByScope: Partial<Record<LeaderboardPeriod, LeaderboardEntry[]>>;
  rangeByScope: Record<LeaderboardPeriod, ScopeRangeMeta>;
  distanceUnit: "km" | "miles";
  isEn: boolean;
  onFetchScope: (scope: LeaderboardPeriod) => Promise<LeaderboardEntry[]>;
  onClose: () => void;
}

const CANVAS_W = 1080;
const CANVAS_H = 1350;

function loadTintedLogo(color: string): Promise<HTMLCanvasElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth || 128;
      c.height = img.naturalHeight || 128;
      const ctx = c.getContext("2d");
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.drawImage(img, 0, 0, c.width, c.height);
      ctx.globalCompositeOperation = "source-in";
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, c.width, c.height);
      resolve(c);
    };
    img.onerror = () => resolve(null);
    img.src = "/logo.png";
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}...`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}...`;
}

function getRankColor(rank: number, isLight: boolean): string {
  if (rank === 1) return "#F59E0B";
  if (rank === 2) return isLight ? "#64748B" : "#CBD5E1";
  if (rank === 3) return "#D97706";
  return "#37BD6B";
}

function renderLeaderboardPng(params: {
  entries: LeaderboardEntry[];
  currentUserId: string | null;
  periodTitle: string;
  periodLabel: string;
  template: CardTemplate;
  distanceUnit: "km" | "miles";
  isEn: boolean;
  logo: HTMLCanvasElement | null;
}): string {
  const {
    entries,
    currentUserId,
    periodTitle,
    periodLabel,
    template,
    distanceUnit,
    isEn,
    logo,
  } = params;

  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

  const isLight = template === "light";
  const isTransparent = template === "transparent";

  // Background fill for Card modes
  if (template === "dark") {
    const bg = ctx.createLinearGradient(0, 0, CANVAS_W, CANVAS_H);
    bg.addColorStop(0, "#0F1B15");
    bg.addColorStop(0.45, "#15231C");
    bg.addColorStop(1, "#0B110E");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    const glow = ctx.createRadialGradient(540, 140, 20, 540, 140, 600);
    glow.addColorStop(0, "rgba(55, 189, 107, 0.24)");
    glow.addColorStop(1, "rgba(55, 189, 107, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  } else if (isLight) {
    const bg = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    bg.addColorStop(0, "#FFFFFF");
    bg.addColorStop(1, "#EEF3F0");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    const glow = ctx.createRadialGradient(540, 90, 20, 540, 90, 560);
    glow.addColorStop(0, "rgba(55, 189, 107, 0.14)");
    glow.addColorStop(1, "rgba(55, 189, 107, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }

  const textPrimary = isLight ? "#1C1C1E" : "#FFFFFF";
  const textSecondary = isLight ? "#64748B" : "rgba(255, 255, 255, 0.72)";
  const rowBg = isLight
    ? "#FFFFFF"
    : isTransparent
      ? "rgba(20, 24, 22, 0.62)"
      : "rgba(255, 255, 255, 0.06)";
  const rowBorder = isLight
    ? "#E6EAEF"
    : isTransparent
      ? "rgba(255, 255, 255, 0.22)"
      : "rgba(255, 255, 255, 0.11)";

  const padX = 72;
  const contentW = CANVAS_W - padX * 2;

  ctx.save();
  if (isTransparent) {
    ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
    ctx.shadowBlur = 16;
  }

  // Header Badge & Period Title
  const badgeText = periodTitle.toUpperCase();
  ctx.font = "800 22px Inter, system-ui, sans-serif";
  const badgeW = ctx.measureText(badgeText).width + 52;
  drawRoundedRect(ctx, padX, 76, badgeW, 52, 26);
  ctx.fillStyle = isLight ? "rgba(55, 189, 107, 0.14)" : "rgba(55, 189, 107, 0.22)";
  ctx.fill();
  ctx.fillStyle = "#37BD6B";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(badgeText, padX + 26, 103);

  // Main Headline + Date Range
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = textPrimary;
  ctx.font = "800 54px Inter, system-ui, sans-serif";
  ctx.fillText(
    isEn ? "Leaderboard" : "Peringkat",
    padX,
    196
  );

  ctx.fillStyle = textSecondary;
  ctx.font = "600 30px Inter, system-ui, sans-serif";
  ctx.fillText(periodLabel, padX, 244);
  ctx.restore();

  // Check Current User Entry
  const myEntry = currentUserId
    ? entries.find((e) => e.user_id === currentUserId) ?? null
    : null;

  let cursorY = 290;

  if (myEntry) {
    const myDist = formatDistance(myEntry.total_distance_m, distanceUnit);
    const boxH = 166;
    ctx.save();
    drawRoundedRect(ctx, padX, cursorY, contentW, boxH, 32);
    ctx.fillStyle = isLight ? "#ECFDF3" : "rgba(55, 189, 107, 0.18)";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#37BD6B";
    ctx.stroke();

    ctx.fillStyle = "#37BD6B";
    ctx.font = "800 20px Inter, system-ui, sans-serif";
    ctx.fillText(
      isEn ? "YOUR STANDING" : "PERINGKAT ANDA",
      padX + 34,
      cursorY + 46
    );

    ctx.fillStyle = textPrimary;
    ctx.font = "800 56px Inter, system-ui, sans-serif";
    const rankStr = `#${myEntry.rank}`;
    ctx.fillText(rankStr, padX + 34, cursorY + 122);

    const rankW = ctx.measureText(rankStr).width;
    const nameX = padX + 34 + rankW + 26;
    const rightColW = 300;
    ctx.font = "700 32px Inter, system-ui, sans-serif";
    const safeMyName = truncateCanvasText(
      ctx,
      `@${myEntry.username}`,
      contentW - (nameX - padX) - rightColW - 24
    );
    ctx.fillText(safeMyName, nameX, cursorY + 102);

    ctx.fillStyle = textSecondary;
    ctx.font = "600 24px Inter, system-ui, sans-serif";
    ctx.fillText(
      `${myEntry.total_trips} ${Number(myEntry.total_trips) === 1 ? "trip" : "trips"} · ${formatDuration(myEntry.total_duration_seconds)}`,
      nameX,
      cursorY + 138
    );

    ctx.textAlign = "right";
    ctx.fillStyle = textPrimary;
    ctx.font = "800 44px Inter, system-ui, sans-serif";
    ctx.fillText(myDist.value, CANVAS_W - padX - 34, cursorY + 108);
    ctx.fillStyle = "#37BD6B";
    ctx.font = "800 24px Inter, system-ui, sans-serif";
    ctx.fillText(myDist.unitLabel, CANVAS_W - padX - 34, cursorY + 140);
    ctx.restore();

    cursorY += boxH + 34;
  }

  // Standings Section Label
  ctx.save();
  if (isTransparent) {
    ctx.shadowColor = "rgba(0, 0, 0, 0.5)";
    ctx.shadowBlur = 10;
  }
  ctx.fillStyle = textSecondary;
  ctx.font = "700 22px Inter, system-ui, sans-serif";
  ctx.fillText(
    isEn ? "TOP RIDERS" : "PERINGKAT TERATAS",
    padX,
    cursorY + 16
  );
  ctx.restore();

  cursorY += 42;

  const topEntries = entries.slice(0, myEntry && Number(myEntry.rank) > 5 ? 4 : 5);
  const showUserAppendRow = Boolean(myEntry && Number(myEntry.rank) > 5);
  const rowsToRender: Array<{ entry: LeaderboardEntry; isGapAfter?: boolean }> =
    topEntries.map((entry, idx) => ({
      entry,
      isGapAfter: showUserAppendRow && idx === topEntries.length - 1,
    }));
  if (showUserAppendRow && myEntry) {
    rowsToRender.push({ entry: myEntry });
  }

  const rowH = 116;
  const rowGap = 18;

  rowsToRender.forEach(({ entry, isGapAfter }) => {
    const isMe = Boolean(currentUserId && entry.user_id === currentUserId);
    const dist = formatDistance(entry.total_distance_m, distanceUnit);
    const rankNum = Number(entry.rank);

    ctx.save();
    drawRoundedRect(ctx, padX, cursorY, contentW, rowH, 28);
    ctx.fillStyle = isMe
      ? isLight
        ? "#ECFDF3"
        : "rgba(55, 189, 107, 0.2)"
      : rowBg;
    ctx.fill();
    ctx.lineWidth = isMe ? 2.5 : 1.5;
    ctx.strokeStyle = isMe ? "#37BD6B" : rowBorder;
    ctx.stroke();

    // Rank Circle / Number
    const badgeCx = padX + 54;
    const badgeCy = cursorY + rowH / 2;
    const rankColor = getRankColor(rankNum, isLight);
    ctx.beginPath();
    ctx.arc(badgeCx, badgeCy, 28, 0, Math.PI * 2);
    ctx.fillStyle =
      rankNum <= 3
        ? `${rankColor}26`
        : isLight
          ? "#F3F5F7"
          : "rgba(255,255,255,0.08)";
    ctx.fill();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = rankColor;
    ctx.font = "800 26px Inter, system-ui, sans-serif";
    ctx.fillText(`#${rankNum}`, badgeCx, badgeCy + 1);

    // Rider Name & Trips
    const textX = padX + 104;
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillStyle = textPrimary;
    ctx.font = "700 30px Inter, system-ui, sans-serif";
    const youSuffix = isMe ? (isEn ? " (YOU)" : " (ANDA)") : "";
    const displayName = truncateCanvasText(
      ctx,
      `${entry.username}${youSuffix}`,
      contentW - 360
    );
    ctx.fillText(displayName, textX, cursorY + 52);

    ctx.fillStyle = textSecondary;
    ctx.font = "600 22px Inter, system-ui, sans-serif";
    ctx.fillText(
      `${entry.total_trips} ${Number(entry.total_trips) === 1 ? "trip" : "trips"} · ${formatDuration(entry.total_duration_seconds)}`,
      textX,
      cursorY + 86
    );

    // Distance on Right
    ctx.textAlign = "right";
    ctx.fillStyle = textPrimary;
    ctx.font = "800 34px Inter, system-ui, sans-serif";
    const rightValX = CANVAS_W - padX - 30;
    const unitWidth = ctx.measureText(` ${dist.unitLabel}`).width;
    ctx.fillText(dist.value, rightValX - unitWidth, cursorY + 69);

    ctx.fillStyle = "#37BD6B";
    ctx.font = "800 24px Inter, system-ui, sans-serif";
    ctx.fillText(dist.unitLabel, rightValX, cursorY + 69);
    ctx.restore();

    cursorY += rowH + rowGap;

    if (isGapAfter) {
      ctx.save();
      ctx.fillStyle = textSecondary;
      ctx.textAlign = "center";
      ctx.font = "800 28px Inter, system-ui, sans-serif";
      ctx.fillText("• • •", CANVAS_W / 2, cursorY + 8);
      ctx.restore();
      cursorY += 28;
    }
  });

  // Footer Brand Mark
  ctx.save();
  if (isTransparent) {
    ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
    ctx.shadowBlur = 14;
  }
  const brandText = "skuterran.";
  ctx.font = "800 36px Inter, system-ui, sans-serif";
  const textWidth = ctx.measureText(brandText).width;
  const logoH = 44;
  const logoW = logo ? Math.round((logo.width / logo.height) * logoH) : 0;
  const gap = logo ? 14 : 0;
  const totalW = logoW + gap + textWidth;
  const startX = (CANVAS_W - totalW) / 2;
  const brandY = CANVAS_H - 64;

  if (logo) {
    ctx.drawImage(logo, startX, brandY - logoH + 8, logoW, logoH);
  }
  ctx.textAlign = "left";
  ctx.fillStyle = textPrimary;
  ctx.fillText(brandText, startX + logoW + gap, brandY);
  ctx.restore();

  return canvas.toDataURL("image/png");
}

export function ShareLeaderboardModal({
  initialScope,
  currentUserId,
  entriesByScope,
  rangeByScope,
  distanceUnit,
  isEn,
  onFetchScope,
  onClose,
}: ShareLeaderboardModalProps) {
  const { showToast } = useToast();
  const [scope, setScope] = useState<LeaderboardPeriod>(initialScope);
  const [template, setTemplate] = useState<CardTemplate>("dark");
  const [localEntriesMap, setLocalEntriesMap] =
    useState<Partial<Record<LeaderboardPeriod, LeaderboardEntry[]>>>(entriesByScope);
  const [loadingScope, setLoadingScope] = useState(false);
  const [darkLogo, setDarkLogo] = useState<HTMLCanvasElement | null>(null);
  const [whiteLogo, setWhiteLogo] = useState<HTMLCanvasElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");

  useEffect(() => {
    void loadTintedLogo("#FFFFFF").then(setWhiteLogo);
    void loadTintedLogo("#37BD6B").then(setDarkLogo);
  }, []);

  useEffect(() => {
    setLocalEntriesMap((prev) => ({ ...prev, ...entriesByScope }));
  }, [entriesByScope]);

  useEffect(() => {
    if (localEntriesMap[scope]) return;
    let cancelled = false;
    setLoadingScope(true);
    void onFetchScope(scope)
      .then((fetched) => {
        if (!cancelled) {
          setLocalEntriesMap((prev) => ({ ...prev, [scope]: fetched }));
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingScope(false);
      });
    return () => {
      cancelled = true;
    };
  }, [scope, localEntriesMap, onFetchScope]);

  const activeEntries = localEntriesMap[scope] ?? [];
  const activeMeta = rangeByScope[scope];

  useEffect(() => {
    if (loadingScope) return;
    const url = renderLeaderboardPng({
      entries: activeEntries,
      currentUserId,
      periodTitle: activeMeta.periodTitle,
      periodLabel: activeMeta.label,
      template,
      distanceUnit,
      isEn,
      logo: template === "light" ? darkLogo : whiteLogo,
    });
    setPreviewUrl(url);
  }, [
    loadingScope,
    activeEntries,
    currentUserId,
    activeMeta.periodTitle,
    activeMeta.label,
    template,
    distanceUnit,
    isEn,
    darkLogo,
    whiteLogo,
  ]);

  const handleSaveImage = () => {
    if (!previewUrl) return;
    const link = document.createElement("a");
    link.href = previewUrl;
    link.download = `skuterran-leaderboard-${activeMeta.filenameSlug}.png`;
    link.click();
    showToast(
      isEn ? "Leaderboard image saved." : "Gambar leaderboard berhasil disimpan.",
      "success"
    );
  };

  const handleShare = async () => {
    if (!previewUrl) return;
    try {
      const res = await fetch(previewUrl);
      const blob = await res.blob();
      const file = new File(
        [blob],
        `skuterran-leaderboard-${activeMeta.filenameSlug}.png`,
        { type: "image/png" }
      );
      if (
        typeof navigator !== "undefined" &&
        navigator.share &&
        (!navigator.canShare || navigator.canShare({ files: [file] }))
      ) {
        await navigator.share({
          title: `SKUTERRAN — ${activeMeta.periodTitle}`,
          files: [file],
        });
        return;
      }
      handleSaveImage();
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        handleSaveImage();
      }
    }
  };

  return (
    <div className="page-gutter fixed inset-0 z-[1300] flex items-center justify-center bg-black/40 py-4 backdrop-blur-[6px]">
      <div className="w-full max-w-[354px] space-y-3.5 rounded-[22px] border border-[#E6EAEF] bg-[#FEFFFF] p-5 shadow-[0_20px_50px_rgba(28,28,30,0.16)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#37BD6B]/12 text-[#37BD6B]">
              <Trophy className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h3 className="truncate text-base font-bold text-[#1C1C1E]">
                {isEn ? "Share Leaderboard" : "Bagikan Peringkat"}
              </h3>
              <p className="truncate text-xs text-[#768190]">
                {activeMeta.label}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? "Close" : "Tutup"}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#768190] hover:bg-[#F3F5F7] hover:text-[#1C1C1E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Period Switcher inside Share Modal (Weekly / This Month / Last Month) */}
        <div className="grid grid-cols-3 rounded-xl border border-[#E6EAEF] bg-[#F3F5F7] p-1">
          {(
            [
              { id: "weekly" as const, label: isEn ? "Weekly" : "Mingguan" },
              { id: "monthly" as const, label: isEn ? "This Month" : "Bulan Ini" },
              { id: "last_month" as const, label: isEn ? "Last Month" : "Bulan Lalu" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setScope(tab.id)}
              aria-pressed={scope === tab.id}
              className={`h-7 rounded-lg px-2 text-[11px] font-bold transition-colors ${
                scope === tab.id
                  ? "bg-white text-[#1C1C1E] shadow-xs"
                  : "text-[#768190] hover:text-[#1C1C1E]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Card Style Switcher: Dark Card / Light Card / Transparent PNG Sticker */}
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: "dark" as const, label: isEn ? "Dark Card" : "Kartu Gelap" },
              { id: "light" as const, label: isEn ? "Light Card" : "Kartu Terang" },
              { id: "transparent" as const, label: "Sticker PNG" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTemplate(item.id)}
              aria-pressed={template === item.id}
              className={`h-8 rounded-xl border text-[11px] font-semibold transition-colors ${
                template === item.id
                  ? "border-[#37BD6B] bg-[#37BD6B]/10 text-[#37BD6B]"
                  : "border-[#E6EAEF] bg-[#F3F5F7] text-[#768190] hover:text-[#1C1C1E]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* High-res PNG Image Preview */}
        <div
          className={`relative flex aspect-[4/5] max-h-[340px] w-full items-center justify-center overflow-hidden rounded-2xl border ${
            template === "transparent"
              ? "border-[#2A332E] bg-[#161D19] bg-[radial-gradient(#29362F_1px,transparent_1px)] [background-size:14px_14px]"
              : "border-[#E6EAEF] bg-[#F3F5F7] bg-[radial-gradient(#D5DBE1_1px,transparent_1px)] [background-size:14px_14px]"
          }`}
        >
          {loadingScope ? (
            <Loader2 className="h-6 w-6 animate-spin text-[#37BD6B]" />
          ) : activeEntries.length === 0 ? (
            <p className="px-6 text-center text-xs text-[#768190]">
              {isEn
                ? "No trips recorded for this period yet."
                : "Belum ada perjalanan pada periode ini."}
            </p>
          ) : previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt="Leaderboard share card preview"
              className="h-full w-full object-contain"
            />
          ) : null}
        </div>

        {/* Save Image & Share Action Buttons (always visible on mobile & desktop) */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleSaveImage}
            disabled={!previewUrl || loadingScope || activeEntries.length === 0}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#E6EAEF] bg-[#F3F5F7] text-xs font-bold text-[#1C1C1E] transition-colors hover:bg-[#E7EAEE] disabled:opacity-40"
          >
            <Download className="h-4 w-4 text-[#37BD6B]" />
            <span>{isEn ? "Save Image" : "Simpan Gambar"}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            disabled={!previewUrl || loadingScope || activeEntries.length === 0}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#37BD6B] text-xs font-bold text-white transition-colors hover:bg-[#2EA65D] disabled:opacity-40"
          >
            <Share2 className="h-4 w-4" />
            <span>{isEn ? "Share" : "Bagikan"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
