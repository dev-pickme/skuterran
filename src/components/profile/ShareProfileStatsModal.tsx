"use client";

import React, { useEffect, useState } from "react";
import { BarChart3, Download, Share2, X } from "lucide-react";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { useToast } from "@/components/ui/Toast";
import { computeEcoStats } from "@/lib/eco-stats";
import { formatDistance, formatDuration, formatSpeed } from "@/lib/geo";
import {
  drawRoundedRect,
  drawShareBrandFooter,
  getShareCardPalette,
  loadTintedLogo,
  paintShareCardBackground,
  SHARE_CANVAS_H,
  SHARE_CANVAS_W,
  truncateCanvasText,
  type ShareCardTheme,
} from "@/lib/share-canvas";
import type { DistanceUnit, SpeedUnit } from "@/types/database";

type StatsShareScope = "all" | "ride";

interface ShareProfileStatsModalProps {
  username: string;
  displayName: string;
  tripCount: number;
  scooterName: string | null;
  totalDistM: number;
  totalDurS: number;
  avgSpeedKmh: number;
  maxSpeedKmh: number;
  weekRank: number | null;
  distanceUnit: DistanceUnit;
  speedUnit: SpeedUnit;
  isEn: boolean;
  onClose: () => void;
}

interface StatCardRenderItem {
  key: string;
  label: string;
  value: string;
  unit: string;
  highlight?: boolean;
}

function drawStatGlyph(
  ctx: CanvasRenderingContext2D,
  key: string,
  cx: number,
  cy: number
) {
  ctx.save();
  ctx.strokeStyle = "#37BD6B";
  ctx.fillStyle = "#37BD6B";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  switch (key) {
    case "distance": {
      ctx.beginPath();
      ctx.arc(cx - 7, cy + 5, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + 7, cy - 6, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - 4, cy + 5);
      ctx.bezierCurveTo(cx + 4, cy + 5, cx - 4, cy - 6, cx + 4, cy - 6);
      ctx.stroke();
      break;
    }
    case "avg-speed":
    case "max-speed": {
      ctx.beginPath();
      ctx.arc(cx, cy + 3, 10, Math.PI * 0.85, Math.PI * 2.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy + 3);
      ctx.lineTo(key === "max-speed" ? cx + 6 : cx - 4, cy - 4);
      ctx.stroke();
      break;
    }
    case "total-time": {
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy - 5);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + 4, cy + 3);
      ctx.stroke();
      break;
    }
    case "co2-save": {
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy + 7);
      ctx.quadraticCurveTo(cx - 8, cy - 8, cx + 8, cy - 8);
      ctx.quadraticCurveTo(cx + 8, cy + 7, cx - 7, cy + 7);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy + 7);
      ctx.lineTo(cx + 2, cy - 2);
      ctx.stroke();
      break;
    }
    case "fuel-save": {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 9);
      ctx.bezierCurveTo(cx + 8, cy, cx + 8, cy + 9, cx, cy + 9);
      ctx.bezierCurveTo(cx - 8, cy + 9, cx - 8, cy, cx, cy - 9);
      ctx.stroke();
      break;
    }
    case "cost-save": {
      drawRoundedRect(ctx, cx - 9, cy - 7, 18, 14, 3);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 4, cy, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "week-rank": {
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy - 7);
      ctx.lineTo(cx + 7, cy - 7);
      ctx.lineTo(cx + 5, cy + 1);
      ctx.quadraticCurveTo(cx, cy + 5, cx - 5, cy + 1);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy + 3);
      ctx.lineTo(cx, cy + 8);
      ctx.moveTo(cx - 5, cy + 8);
      ctx.lineTo(cx + 5, cy + 8);
      ctx.stroke();
      break;
    }
    default:
      break;
  }

  ctx.restore();
}

function renderProfileStatsPng(params: {
  username: string;
  displayName: string;
  tripCount: number;
  scooterName: string | null;
  totalDistM: number;
  totalDurS: number;
  avgSpeedKmh: number;
  maxSpeedKmh: number;
  weekRank: number | null;
  distanceUnit: DistanceUnit;
  speedUnit: SpeedUnit;
  theme: ShareCardTheme;
  scope: StatsShareScope;
  isEn: boolean;
  logo: HTMLCanvasElement | null;
}): string {
  const {
    username,
    displayName,
    tripCount,
    scooterName,
    totalDistM,
    totalDurS,
    avgSpeedKmh,
    maxSpeedKmh,
    weekRank,
    distanceUnit,
    speedUnit,
    theme,
    scope,
    isEn,
    logo,
  } = params;

  const canvas = document.createElement("canvas");
  canvas.width = SHARE_CANVAS_W;
  canvas.height = SHARE_CANVAS_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  paintShareCardBackground(ctx, theme);
  const palette = getShareCardPalette(theme);

  const padX = 72;
  const contentW = SHARE_CANVAS_W - padX * 2;

  ctx.save();
  if (palette.isSticker) {
    ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
    ctx.shadowBlur = 14;
  }

  // Top Badge Pill
  const badgeText = (isEn ? "RIDER STATS" : "STATISTIK RIDER").toUpperCase();
  ctx.font = "800 22px Inter, system-ui, sans-serif";
  const badgeW = ctx.measureText(badgeText).width + 50;
  drawRoundedRect(ctx, padX, 74, badgeW, 50, 25);
  ctx.fillStyle = palette.isLight
    ? "rgba(55, 189, 107, 0.14)"
    : "rgba(55, 189, 107, 0.22)";
  ctx.fill();
  ctx.fillStyle = "#37BD6B";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(badgeText, padX + 25, 100);

  // Scooter pill on top-right if present
  if (scooterName) {
    ctx.font = "700 21px Inter, system-ui, sans-serif";
    const safeScooter = truncateCanvasText(ctx, scooterName, 360);
    const pillW = ctx.measureText(safeScooter).width + 44;
    const pillX = SHARE_CANVAS_W - padX - pillW;
    drawRoundedRect(ctx, pillX, 74, pillW, 50, 25);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();
    ctx.fillStyle = palette.textSecondary;
    ctx.textAlign = "center";
    ctx.fillText(safeScooter, pillX + pillW / 2, 100);
  }

  // Display Name & @username + trip count
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = palette.textPrimary;
  ctx.font = "800 52px Inter, system-ui, sans-serif";
  ctx.fillText(truncateCanvasText(ctx, displayName || username, contentW), padX, 186);

  const tripWord =
    tripCount === 1
      ? isEn
        ? "trip"
        : "perjalanan"
      : isEn
        ? "trips"
        : "perjalanan";
  ctx.fillStyle = palette.textSecondary;
  ctx.font = "600 28px Inter, system-ui, sans-serif";
  ctx.fillText(
    truncateCanvasText(ctx, `@${username} · ${tripCount} ${tripWord}`, contentW),
    padX,
    230
  );
  ctx.restore();

  // Build Metrics
  const distFmt = formatDistance(totalDistM, distanceUnit);
  const avgFmt = formatSpeed(avgSpeedKmh, speedUnit);
  const maxFmt = formatSpeed(maxSpeedKmh, speedUnit);
  const eco = computeEcoStats(totalDistM);

  const rideCards: StatCardRenderItem[] = [
    {
      key: "distance",
      label: "Distance",
      value: distFmt.value,
      unit: distFmt.unitLabel,
      highlight: true,
    },
    {
      key: "avg-speed",
      label: "Avg Speed",
      value: avgFmt.value,
      unit: avgFmt.unitLabel,
    },
    {
      key: "total-time",
      label: "Total Time",
      value: formatDuration(totalDurS),
      unit: "",
    },
    {
      key: "max-speed",
      label: "Max Speed",
      value: maxFmt.value,
      unit: maxFmt.unitLabel,
    },
  ];

  const allCards: StatCardRenderItem[] = [
    ...rideCards,
    {
      key: "co2-save",
      label: "CO2 Save",
      value: eco.co2Value,
      unit: eco.co2Unit,
    },
    {
      key: "fuel-save",
      label: "Fuel Save",
      value: eco.fuelValue,
      unit: eco.fuelUnit,
    },
    {
      key: "cost-save",
      label: "Cost Save",
      value: eco.costValue,
      unit: eco.costUnit,
    },
    {
      key: "week-rank",
      label: "Week Rank",
      value: weekRank !== null ? `#${weekRank}` : "—",
      unit: weekRank !== null ? "rank" : "",
    },
  ];

  const cardsToRender = scope === "all" ? allCards : rideCards;
  const isCompactAll = scope === "all";
  const cardGap = 22;
  const cellW = (contentW - cardGap) / 2;
  const gridTop = isCompactAll ? 276 : 310;
  const cellH = isCompactAll ? 202 : 380;

  cardsToRender.forEach((stat, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = padX + col * (cellW + cardGap);
    const y = gridTop + row * (cellH + cardGap);

    ctx.save();
    drawRoundedRect(ctx, x, y, cellW, cellH, isCompactAll ? 28 : 34);
    ctx.fillStyle = stat.highlight ? palette.highlightBg : palette.cardBg;
    ctx.fill();
    ctx.lineWidth = stat.highlight ? 2.5 : 1.5;
    ctx.strokeStyle = stat.highlight ? "#37BD6B" : palette.cardBorder;
    ctx.stroke();

    const innerPadX = isCompactAll ? 32 : 40;

    // Top row: label + green icon pill
    ctx.fillStyle = palette.textSecondary;
    ctx.font = `700 ${isCompactAll ? 22 : 28}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const headerCenterY = y + (isCompactAll ? 52 : 72);
    ctx.fillText(stat.label.toUpperCase(), x + innerPadX, headerCenterY);

    const iconBoxSize = isCompactAll ? 50 : 62;
    const iconBoxX = x + cellW - innerPadX - iconBoxSize;
    const iconBoxY = headerCenterY - iconBoxSize / 2;
    drawRoundedRect(ctx, iconBoxX, iconBoxY, iconBoxSize, iconBoxSize, 16);
    ctx.fillStyle = "rgba(55, 189, 107, 0.14)";
    ctx.fill();
    drawStatGlyph(
      ctx,
      stat.key,
      iconBoxX + iconBoxSize / 2,
      iconBoxY + iconBoxSize / 2
    );

    // Value + Unit (shrink font if combined width exceeds card inner bounds)
    ctx.textBaseline = "alphabetic";
    const maxValueRowW = cellW - innerPadX * 2;
    let valSize = isCompactAll ? 56 : 78;
    const unitSize = isCompactAll ? 26 : 34;
    ctx.font = `800 ${unitSize}px Inter, system-ui, sans-serif`;
    const unitW = stat.unit ? ctx.measureText(stat.unit).width + 10 : 0;
    ctx.font = `800 ${valSize}px Inter, system-ui, sans-serif`;
    while (valSize > 30 && ctx.measureText(stat.value).width + unitW > maxValueRowW) {
      valSize -= 2;
      ctx.font = `800 ${valSize}px Inter, system-ui, sans-serif`;
    }

    ctx.fillStyle = palette.textPrimary;
    const valY = y + (isCompactAll ? 148 : 262);
    ctx.fillText(stat.value, x + innerPadX, valY);

    if (stat.unit) {
      const valW = ctx.measureText(stat.value).width;
      ctx.fillStyle = "#37BD6B";
      ctx.font = `800 ${unitSize}px Inter, system-ui, sans-serif`;
      ctx.fillText(stat.unit, x + innerPadX + valW + 10, valY);
    }

    ctx.restore();
  });

  drawShareBrandFooter(ctx, palette.textPrimary, palette.isSticker, logo);

  return canvas.toDataURL("image/png");
}

export function ShareProfileStatsModal({
  username,
  displayName,
  tripCount,
  scooterName,
  totalDistM,
  totalDurS,
  avgSpeedKmh,
  maxSpeedKmh,
  weekRank,
  distanceUnit,
  speedUnit,
  isEn,
  onClose,
}: ShareProfileStatsModalProps) {
  const { showToast } = useToast();
  const [theme, setTheme] = useState<ShareCardTheme>("dark");
  const [scope, setScope] = useState<StatsShareScope>("all");
  const [whiteLogo, setWhiteLogo] = useState<HTMLCanvasElement | null>(null);
  const [greenLogo, setGreenLogo] = useState<HTMLCanvasElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");

  useEffect(() => {
    void loadTintedLogo("#FFFFFF").then(setWhiteLogo);
    void loadTintedLogo("#37BD6B").then(setGreenLogo);
  }, []);

  useEffect(() => {
    const url = renderProfileStatsPng({
      username,
      displayName,
      tripCount,
      scooterName,
      totalDistM,
      totalDurS,
      avgSpeedKmh,
      maxSpeedKmh,
      weekRank,
      distanceUnit,
      speedUnit,
      theme,
      scope,
      isEn,
      logo: theme === "light" ? greenLogo : whiteLogo,
    });
    setPreviewUrl(url);
  }, [
    username,
    displayName,
    tripCount,
    scooterName,
    totalDistM,
    totalDurS,
    avgSpeedKmh,
    maxSpeedKmh,
    weekRank,
    distanceUnit,
    speedUnit,
    theme,
    scope,
    isEn,
    whiteLogo,
    greenLogo,
  ]);

  const slug = username.replace(/[^a-zA-Z0-9_-]+/g, "").toLowerCase() || "rider";

  const handleSaveImage = () => {
    if (!previewUrl) return;
    const link = document.createElement("a");
    link.href = previewUrl;
    link.download = `skuterran-stats-${slug}.png`;
    link.click();
    showToast(
      isEn ? "Stats image saved." : "Gambar statistik berhasil disimpan.",
      "success"
    );
  };

  const handleShare = async () => {
    if (!previewUrl) return;
    try {
      const res = await fetch(previewUrl);
      const blob = await res.blob();
      const file = new File([blob], `skuterran-stats-${slug}.png`, {
        type: "image/png",
      });
      if (
        typeof navigator !== "undefined" &&
        navigator.share &&
        (!navigator.canShare || navigator.canShare({ files: [file] }))
      ) {
        await navigator.share({
          title: `SKUTERRAN — @${username} Stats`,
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
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#37BD6B]/12 text-[#37BD6B]">
              <BarChart3 className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h3 className="truncate text-base font-bold text-[#1C1C1E]">
                {isEn ? "Share Stats" : "Bagikan Statistik"}
              </h3>
              <p className="truncate text-xs text-[#768190]">
                @{username} · {tripCount}{" "}
                {tripCount === 1
                  ? isEn
                    ? "trip"
                    : "perjalanan"
                  : isEn
                    ? "trips"
                    : "perjalanan"}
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

        {/* Content Scope: All 8 Stats vs Core 4 Ride Stats */}
        <SegmentedTabs
          ariaLabel={isEn ? "Stats share layout" : "Mode statistik"}
          variant="inset"
          value={scope}
          onChange={setScope}
          items={[
            { id: "all", label: isEn ? "All Stats" : "Semua" },
            { id: "ride", label: isEn ? "Ride Only" : "Berkendara" },
          ]}
        />

        {/* Card Style Switcher: Dark Card / Light Card / Sticker PNG */}
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: "dark" as const, label: isEn ? "Dark Card" : "Kartu Gelap" },
              { id: "light" as const, label: isEn ? "Light Card" : "Kartu Terang" },
              { id: "sticker" as const, label: "Sticker PNG" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTheme(item.id)}
              aria-pressed={theme === item.id}
              className={`h-8 rounded-xl border text-[11px] font-semibold transition-colors ${
                theme === item.id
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
          className={`relative flex aspect-[4/5] max-h-[320px] w-full items-center justify-center overflow-hidden rounded-2xl border ${
            theme === "sticker"
              ? "border-[#2A332E] bg-[#161D19] bg-[radial-gradient(#29362F_1px,transparent_1px)] [background-size:14px_14px]"
              : "border-[#E6EAEF] bg-[#F3F5F7] bg-[radial-gradient(#D5DBE1_1px,transparent_1px)] [background-size:14px_14px]"
          }`}
        >
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt="Account stats share preview"
              className="h-full w-full object-contain"
            />
          ) : null}
        </div>

        {/* Save Image & Share Action Buttons */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleSaveImage}
            disabled={!previewUrl}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#E6EAEF] bg-[#F3F5F7] text-xs font-bold text-[#1C1C1E] transition-colors hover:bg-[#E7EAEE] disabled:opacity-40"
          >
            <Download className="h-4 w-4 text-[#37BD6B]" />
            <span>{isEn ? "Save Image" : "Simpan Gambar"}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            disabled={!previewUrl}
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
