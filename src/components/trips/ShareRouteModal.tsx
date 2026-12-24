"use client";

import { readLocalTrip } from "@/lib/trip-outbox";
import React, { useEffect, useState } from "react";
import { Download, Loader2, Route as RouteIcon, Share2, X } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useUserSettings } from "@/hooks/useUserSettings";
import { formatDistance, formatDuration, formatSpeed } from "@/lib/geo";
import { useToast } from "@/components/ui/Toast";
import type { Trip } from "@/types/database";

export interface RoutePoint {
  latitude: number;
  longitude: number;
}

type CardTheme = "dark" | "light" | "sticker";
type ShareContentMode = "both" | "stats" | "route";

interface ShareRouteModalProps {
  trip: Trip;
  initialPoints?: RoutePoint[];
  onClose: () => void;
}

const CANVAS_W = 1080;
const CANVAS_H = 1350;

function buildFallbackPoints(trip: Trip): RoutePoint[] {
  const pts: RoutePoint[] = [];
  if (trip.start_latitude != null && trip.start_longitude != null) {
    pts.push({ latitude: trip.start_latitude, longitude: trip.start_longitude });
  }
  if (
    trip.end_latitude != null &&
    trip.end_longitude != null &&
    (trip.end_latitude !== trip.start_latitude ||
      trip.end_longitude !== trip.start_longitude)
  ) {
    pts.push({ latitude: trip.end_latitude, longitude: trip.end_longitude });
  }
  return pts;
}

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

function truncateText(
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

function drawRoutePath(
  ctx: CanvasRenderingContext2D,
  points: RoutePoint[],
  trip: Trip,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  lineWidth = 14
) {
  const usablePoints = points.length >= 2 ? points : buildFallbackPoints(trip);

  if (usablePoints.length >= 2) {
    const avgLatRad =
      (usablePoints.reduce((acc, p) => acc + p.latitude, 0) /
        usablePoints.length) *
      (Math.PI / 180);
    const cosLat = Math.max(0.2, Math.cos(avgLatRad));

    const projected = usablePoints.map((p) => ({
      x: p.longitude * cosLat,
      y: -p.latitude,
    }));

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const pt of projected) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }

    const spanX = Math.max(1e-6, maxX - minX);
    const spanY = Math.max(1e-6, maxY - minY);
    const scale = Math.min(boxW / spanX, boxH / spanY);

    const drawW = spanX * scale;
    const drawH = spanY * scale;
    const offsetX = boxX + (boxW - drawW) / 2;
    const offsetY = boxY + (boxH - drawH) / 2;

    ctx.save();
    ctx.strokeStyle = "#37BD6B";
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowColor = "rgba(55, 189, 107, 0.4)";
    ctx.shadowBlur = 18;

    ctx.beginPath();
    projected.forEach((pt, idx) => {
      const cx = offsetX + (pt.x - minX) * scale;
      const cy = offsetY + (pt.y - minY) * scale;
      if (idx === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    });
    ctx.stroke();

    // Start & end markers
    const first = projected[0];
    const last = projected[projected.length - 1];
    ctx.shadowBlur = 0;

    ctx.beginPath();
    ctx.arc(
      offsetX + (first.x - minX) * scale,
      offsetY + (first.y - minY) * scale,
      Math.max(8, lineWidth * 0.7),
      0,
      Math.PI * 2
    );
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#37BD6B";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(
      offsetX + (last.x - minX) * scale,
      offsetY + (last.y - minY) * scale,
      Math.max(9, lineWidth * 0.75),
      0,
      Math.PI * 2
    );
    ctx.fillStyle = "#37BD6B";
    ctx.fill();
    ctx.restore();
  } else if (usablePoints.length === 1) {
    ctx.save();
    ctx.fillStyle = "#37BD6B";
    ctx.beginPath();
    ctx.arc(boxX + boxW / 2, boxY + boxH / 2, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function renderTripSharePng(params: {
  points: RoutePoint[];
  trip: Trip;
  theme: CardTheme;
  contentMode: ShareContentMode;
  distanceUnit: "km" | "miles";
  speedUnit: "kmh" | "mph";
  isEn: boolean;
  logo: HTMLCanvasElement | null;
}): string {
  const {
    points,
    trip,
    theme,
    contentMode,
    distanceUnit,
    speedUnit,
    isEn,
    logo,
  } = params;

  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

  const isLight = theme === "light";
  const isSticker = theme === "sticker";

  if (theme === "dark") {
    const bg = ctx.createLinearGradient(0, 0, CANVAS_W, CANVAS_H);
    bg.addColorStop(0, "#0F1B15");
    bg.addColorStop(0.5, "#14221B");
    bg.addColorStop(1, "#0B110E");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    const glow = ctx.createRadialGradient(540, 140, 30, 540, 140, 620);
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

    const glow = ctx.createRadialGradient(540, 110, 20, 540, 110, 560);
    glow.addColorStop(0, "rgba(55, 189, 107, 0.14)");
    glow.addColorStop(1, "rgba(55, 189, 107, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }

  const textPrimary = isLight ? "#1C1C1E" : "#FFFFFF";
  const textSecondary = isLight ? "#64748B" : "rgba(255, 255, 255, 0.72)";
  const tileBg = isLight
    ? "#FFFFFF"
    : isSticker
      ? "rgba(20, 24, 22, 0.56)"
      : "rgba(255, 255, 255, 0.06)";
  const tileBorder = isLight
    ? "#E6EAEF"
    : isSticker
      ? "rgba(255, 255, 255, 0.22)"
      : "rgba(255, 255, 255, 0.11)";

  const padX = 76;
  const contentW = CANVAS_W - padX * 2;
  const isRouteTrip = trip.trip_type === "route" && Boolean(trip.destination_name);
  const titleText = isRouteTrip
    ? (trip.destination_name as string)
    : "Free Drive";
  const dateLabel = new Date(trip.start_time).toLocaleDateString(
    isEn ? "en-US" : "id-ID",
    {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    }
  );

  // Route-only center canvas mode
  if (contentMode === "route") {
    ctx.save();
    if (isSticker) {
      ctx.shadowColor = "rgba(0,0,0,0.5)";
      ctx.shadowBlur = 14;
    }
    ctx.fillStyle = "#37BD6B";
    ctx.font = "800 24px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      (isRouteTrip ? (isEn ? "ROUTE" : "RUTE") : "FREE DRIVE").toUpperCase(),
      CANVAS_W / 2,
      110
    );
    ctx.fillStyle = textPrimary;
    ctx.font = "800 44px Inter, system-ui, sans-serif";
    ctx.fillText(truncateText(ctx, titleText, contentW), CANVAS_W / 2, 168);
    ctx.fillStyle = textSecondary;
    ctx.font = "600 26px Inter, system-ui, sans-serif";
    ctx.fillText(dateLabel, CANVAS_W / 2, 212);
    ctx.restore();

    drawRoutePath(ctx, points, trip, 140, 260, CANVAS_W - 280, CANVAS_H - 440, 18);
  } else {
    // Header Badge + Trip Title + Date
    ctx.save();
    if (isSticker) {
      ctx.shadowColor = "rgba(0,0,0,0.55)";
      ctx.shadowBlur = 14;
    }
    const badgeLabel = isRouteTrip
      ? isEn
        ? "ROUTE RIDE"
        : "PERJALANAN RUTE"
      : "FREE DRIVE";
    ctx.font = "800 22px Inter, system-ui, sans-serif";
    const badgeW = ctx.measureText(badgeLabel).width + 48;
    drawRoundedRect(ctx, padX, 76, badgeW, 50, 25);
    ctx.fillStyle = isLight
      ? "rgba(55, 189, 107, 0.14)"
      : "rgba(55, 189, 107, 0.22)";
    ctx.fill();
    ctx.fillStyle = "#37BD6B";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText(badgeLabel, padX + 24, 102);

    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = textPrimary;
    ctx.font = "800 48px Inter, system-ui, sans-serif";
    ctx.fillText(truncateText(ctx, titleText, contentW), padX, 186);

    ctx.fillStyle = textSecondary;
    ctx.font = "600 27px Inter, system-ui, sans-serif";
    ctx.fillText(dateLabel, padX, 228);
    ctx.restore();

    const d = formatDistance(trip.total_distance_m, distanceUnit);
    const avg = formatSpeed(trip.average_speed_kmh, speedUnit);
    const max = formatSpeed(trip.max_speed_kmh, speedUnit);
    const timeStr = formatDuration(trip.total_duration_seconds);

    const hasRouteArea = contentMode === "both";
    const routeY = 272;
    const routeH = 420;

    if (hasRouteArea) {
      ctx.save();
      drawRoundedRect(ctx, padX, routeY, contentW, routeH, 32);
      ctx.fillStyle = tileBg;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = tileBorder;
      ctx.stroke();
      ctx.restore();

      drawRoutePath(
        ctx,
        points,
        trip,
        padX + 64,
        routeY + 52,
        contentW - 128,
        routeH - 104,
        14
      );
    }

    // 2x2 Stats Grid (Distance, Time, Max Speed, Avg Speed)
    const gridTop = hasRouteArea ? routeY + routeH + 30 : 300;
    const cardGap = 22;
    const cellW = (contentW - cardGap) / 2;
    const cellH = hasRouteArea ? 200 : 280;

    const stats = [
      { label: "Distance", value: d.value, unit: d.unitLabel, highlight: true },
      { label: "Time", value: timeStr, unit: "", highlight: false },
      { label: "Max Speed", value: max.value, unit: max.unitLabel, highlight: false },
      { label: "Avg Speed", value: avg.value, unit: avg.unitLabel, highlight: false },
    ];

    stats.forEach((stat, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = padX + col * (cellW + cardGap);
      const y = gridTop + row * (cellH + cardGap);

      ctx.save();
      drawRoundedRect(ctx, x, y, cellW, cellH, 28);
      ctx.fillStyle = stat.highlight
        ? isLight
          ? "#ECFDF3"
          : "rgba(55, 189, 107, 0.16)"
        : tileBg;
      ctx.fill();
      ctx.lineWidth = stat.highlight ? 2.5 : 1.5;
      ctx.strokeStyle = stat.highlight ? "#37BD6B" : tileBorder;
      ctx.stroke();

      ctx.fillStyle = textSecondary;
      ctx.font = `700 ${hasRouteArea ? 24 : 28}px Inter, system-ui, sans-serif`;
      ctx.textAlign = "left";
      ctx.fillText(stat.label.toUpperCase(), x + 32, y + (hasRouteArea ? 56 : 74));

      ctx.fillStyle = textPrimary;
      ctx.font = `800 ${hasRouteArea ? 56 : 70}px Inter, system-ui, sans-serif`;
      const valY = y + (hasRouteArea ? 138 : 182);
      ctx.fillText(stat.value, x + 32, valY);

      if (stat.unit) {
        const valW = ctx.measureText(stat.value).width;
        ctx.fillStyle = "#37BD6B";
        ctx.font = `800 ${hasRouteArea ? 26 : 32}px Inter, system-ui, sans-serif`;
        ctx.fillText(stat.unit, x + 42 + valW, valY);
      }
      ctx.restore();
    });
  }

  // Bottom Brand Mark
  ctx.save();
  if (isSticker) {
    ctx.shadowColor = "rgba(0,0,0,0.55)";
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

export function ShareRouteModal({
  trip,
  initialPoints,
  onClose,
}: ShareRouteModalProps) {
  const { settings } = useUserSettings();
  const { showToast } = useToast();
  const isEn = settings.language === "en";

  const [points, setPoints] = useState<RoutePoint[]>(initialPoints ?? []);
  const [loadingPoints, setLoadingPoints] = useState(!initialPoints);
  const [theme, setTheme] = useState<CardTheme>("dark");
  const [contentMode, setContentMode] = useState<ShareContentMode>("both");
  const [whiteLogo, setWhiteLogo] = useState<HTMLCanvasElement | null>(null);
  const [greenLogo, setGreenLogo] = useState<HTMLCanvasElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");

  useEffect(() => {
    void loadTintedLogo("#FFFFFF").then(setWhiteLogo);
    void loadTintedLogo("#37BD6B").then(setGreenLogo);
  }, []);

  useEffect(() => {
    if (initialPoints) {
      setPoints(initialPoints);
      setLoadingPoints(false);
      return;
    }
    const local = readLocalTrip(trip.user_id, trip.id);
    if (local) {
      setPoints(local.points);
      setLoadingPoints(false);
      return;
    }
    if (!isSupabaseConfigured() || !navigator.onLine) {
      setLoadingPoints(false);
      return;
    }
    let cancelled = false;
    const supabase = createClient();
    supabase
      .from("trip_locations")
      .select("latitude, longitude")
      .eq("trip_id", trip.id)
      .order("recorded_at", { ascending: true })
      .then(({ data }) => {
        if (!cancelled) {
          setPoints((data as RoutePoint[]) ?? []);
          setLoadingPoints(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [trip.id, trip.user_id, initialPoints]);

  useEffect(() => {
    if (loadingPoints) return;
    const url = renderTripSharePng({
      points,
      trip,
      theme,
      contentMode,
      distanceUnit: settings.distance_unit,
      speedUnit: settings.speed_unit,
      isEn,
      logo: theme === "light" ? greenLogo : whiteLogo,
    });
    setPreviewUrl(url);
  }, [
    loadingPoints,
    points,
    trip,
    theme,
    contentMode,
    settings.distance_unit,
    settings.speed_unit,
    isEn,
    whiteLogo,
    greenLogo,
  ]);

  const tripTitle =
    trip.trip_type === "route" && trip.destination_name
      ? trip.destination_name
      : "Free Drive";
  const tripDateText = new Date(trip.start_time).toLocaleDateString(
    isEn ? "en-US" : "id-ID",
    {
      month: "short",
      day: "numeric",
      year: "numeric",
    }
  );

  const handleSaveImage = () => {
    if (!previewUrl) return;
    const link = document.createElement("a");
    link.href = previewUrl;
    link.download = `skuterran-${trip.id.slice(0, 8)}.png`;
    link.click();
    showToast(
      isEn ? "Trip image saved." : "Gambar perjalanan berhasil disimpan.",
      "success"
    );
  };

  const handleShare = async () => {
    try {
      if (!previewUrl) return;
      const res = await fetch(previewUrl);
      const blob = await res.blob();
      const file = new File([blob], `skuterran-${trip.id.slice(0, 8)}.png`, {
        type: "image/png",
      });
      if (
        typeof navigator !== "undefined" &&
        navigator.share &&
        (!navigator.canShare || navigator.canShare({ files: [file] }))
      ) {
        await navigator.share({
          title: `SKUTERRAN — ${tripTitle}`,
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
              <RouteIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h3 className="truncate text-base font-bold text-[#1C1C1E]">
                {isEn ? "Share Activity" : "Bagikan Aktivitas"}
              </h3>
              <p className="truncate text-xs text-[#768190]">
                {tripTitle} · {tripDateText}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#768190] hover:bg-[#F3F5F7] hover:text-[#1C1C1E]"
            aria-label={isEn ? "Close" : "Tutup"}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content Mode Tabs: Complete / Stats Only / Route Only */}
        <div className="grid grid-cols-3 rounded-xl border border-[#E6EAEF] bg-[#F3F5F7] p-1">
          {(
            [
              { id: "both" as const, label: isEn ? "Complete" : "Lengkap" },
              { id: "stats" as const, label: isEn ? "Stats Only" : "Statistik" },
              { id: "route" as const, label: isEn ? "Route Only" : "Rute" },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setContentMode(mode.id)}
              aria-pressed={contentMode === mode.id}
              className={`h-7 rounded-lg px-2 text-[11px] font-bold transition-colors ${
                contentMode === mode.id
                  ? "bg-white text-[#1C1C1E] shadow-xs"
                  : "text-[#768190] hover:text-[#1C1C1E]"
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        {/* Card Style Tabs: Dark Card / Light Card / Sticker PNG */}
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

        {/* High-contrast Preview Box (dark grid behind transparent white sticker so text pops) */}
        <div
          className={`relative flex aspect-[4/5] max-h-[320px] w-full items-center justify-center overflow-hidden rounded-2xl border ${
            theme === "sticker"
              ? "border-[#2A332E] bg-[#161D19] bg-[radial-gradient(#29362F_1px,transparent_1px)] [background-size:14px_14px]"
              : "border-[#E6EAEF] bg-[#F3F5F7] bg-[radial-gradient(#D5DBE1_1px,transparent_1px)] [background-size:14px_14px]"
          }`}
        >
          {loadingPoints ? (
            <Loader2 className="h-6 w-6 animate-spin text-[#37BD6B]" />
          ) : previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt="Trip share preview"
              className="h-full w-full object-contain"
            />
          ) : null}
        </div>

        {/* Save Image & Share Action Buttons (always visible on mobile & desktop) */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleSaveImage}
            disabled={!previewUrl || loadingPoints}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#E6EAEF] bg-[#F3F5F7] text-xs font-bold text-[#1C1C1E] transition-colors hover:bg-[#E7EAEE] disabled:opacity-40"
          >
            <Download className="h-4 w-4 text-[#37BD6B]" />
            <span>{isEn ? "Save Image" : "Simpan Gambar"}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            disabled={!previewUrl || loadingPoints}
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
