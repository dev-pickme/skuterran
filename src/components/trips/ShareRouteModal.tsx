"use client";

import { readLocalTrip } from "@/lib/trip-outbox";
import React, { useEffect, useState } from "react";
import { Download, Loader2, Share2, X } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useUserSettings } from "@/hooks/useUserSettings";
import { formatDistance, formatDuration, formatSpeed } from "@/lib/geo";
import { useToast } from "@/components/ui/Toast";
import type { Trip } from "@/types/database";

export interface RoutePoint {
  latitude: number;
  longitude: number;
}

type ShareLayoutMode = "stats" | "route" | "both";

interface ShareRouteModalProps {
  trip: Trip;
  initialPoints?: RoutePoint[];
  onClose: () => void;
}

const CANVAS_SIZE = 1080;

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

function loadWhiteLogoCanvas(): Promise<HTMLCanvasElement | null> {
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
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, c.width, c.height);
      resolve(c);
    };
    img.onerror = () => resolve(null);
    img.src = "/logo.png";
  });
}

function drawRoutePath(
  ctx: CanvasRenderingContext2D,
  points: RoutePoint[],
  trip: Trip,
  padTop: number,
  padBottom: number,
  padX = 180,
  lineWidth = 18,
  opacity = 1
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
    const availW = CANVAS_SIZE - padX * 2;
    const availH = CANVAS_SIZE - padTop - padBottom;
    const scale = Math.min(availW / spanX, availH / spanY);

    const drawW = spanX * scale;
    const drawH = spanY * scale;
    const offsetX = (CANVAS_SIZE - drawW) / 2;
    const offsetY = padTop + (availH - drawH) / 2;

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = "#B6FF29";
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowColor = "rgba(182, 255, 41, 0.35)";
    ctx.shadowBlur = 14;

    ctx.beginPath();
    projected.forEach((pt, idx) => {
      const cx = offsetX + (pt.x - minX) * scale;
      const cy = offsetY + (pt.y - minY) * scale;
      if (idx === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.restore();
  } else if (usablePoints.length === 1) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.fillStyle = "#B6FF29";
    ctx.beginPath();
    ctx.arc(
      CANVAS_SIZE / 2,
      padTop + (CANVAS_SIZE - padTop - padBottom) / 2,
      14,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();
  }
}

function renderSharePng(
  points: RoutePoint[],
  trip: Trip,
  layoutMode: ShareLayoutMode,
  distanceUnit: "km" | "miles",
  speedUnit: "kmh" | "mph",
  whiteLogo: HTMLCanvasElement | null
): string {
  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_SIZE;
  canvas.height = CANVAS_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

  if (layoutMode === "route") {
    drawRoutePath(ctx, points, trip, 160, 160, 180, 18, 1);
    return canvas.toDataURL("image/png");
  }

  const showRoute = layoutMode === "both";

  // Stats section: Distance, Time, Max Speed, Avg Speed
  const d = formatDistance(trip.total_distance_m, distanceUnit);
  const avg = formatSpeed(trip.average_speed_kmh, speedUnit);
  const max = formatSpeed(trip.max_speed_kmh, speedUnit);
  const timeStr = formatDuration(trip.total_duration_seconds);

  const stats = [
    { label: "Distance", value: `${d.value} ${d.unitLabel}` },
    { label: "Time", value: timeStr },
    { label: "Max Speed", value: `${max.value} ${max.unitLabel}` },
    { label: "Avg Speed", value: `${avg.value} ${avg.unitLabel}` },
  ];

  ctx.save();
  ctx.textAlign = "center";
  ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
  ctx.shadowBlur = 12;

  const startY = showRoute ? 105 : 170;
  const rowGap = showRoute ? 115 : 152;
  const labelFont = showRoute
    ? "500 24px Inter, system-ui, sans-serif"
    : "500 28px Inter, system-ui, sans-serif";
  const valueFont = showRoute
    ? "800 50px Inter, system-ui, sans-serif"
    : "800 66px Inter, system-ui, sans-serif";
  const valueOffset = showRoute ? 47 : 62;

  stats.forEach((item, index) => {
    const labelY = startY + index * rowGap;
    const valueY = labelY + valueOffset;

    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.font = labelFont;
    ctx.fillText(item.label, CANVAS_SIZE / 2, labelY);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = valueFont;
    ctx.fillText(item.value, CANVAS_SIZE / 2, valueY);
  });
  ctx.restore();

  // Route section: placed cleanly below Avg Speed and above Logo
  if (showRoute) {
    drawRoutePath(ctx, points, trip, 550, 175, 220, 13, 1);
  }

  // Bottom Brand Mark: white wing+lightning icon + "skuterran."
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
  ctx.shadowBlur = 12;
  const brandText = "skuterran.";
  ctx.font = "800 38px Inter, system-ui, sans-serif";
  const textWidth = ctx.measureText(brandText).width;
  const logoH = 48;
  const logoW = whiteLogo
    ? Math.round((whiteLogo.width / whiteLogo.height) * logoH)
    : 0;
  const gap = whiteLogo ? 14 : 0;
  const totalW = logoW + gap + textWidth;
  const startX = (CANVAS_SIZE - totalW) / 2;
  const brandY = CANVAS_SIZE - 80;

  if (whiteLogo) {
    ctx.drawImage(whiteLogo, startX, brandY - logoH + 9, logoW, logoH);
  }

  ctx.textAlign = "left";
  ctx.fillStyle = "#FFFFFF";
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
  const [layoutMode, setLayoutMode] = useState<ShareLayoutMode>("both");
  const [whiteLogo, setWhiteLogo] = useState<HTMLCanvasElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");

  useEffect(() => {
    void loadWhiteLogoCanvas().then(setWhiteLogo);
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
    const url = renderSharePng(
      points,
      trip,
      layoutMode,
      settings.distance_unit,
      settings.speed_unit,
      whiteLogo
    );
    setPreviewUrl(url);
  }, [
    loadingPoints,
    points,
    trip,
    layoutMode,
    settings.distance_unit,
    settings.speed_unit,
    whiteLogo,
  ]);

  const tripTitle =
    trip.trip_type === "route" && trip.destination_name
      ? trip.destination_name
      : "Free Drive";

  const getPngBlob = async (): Promise<Blob | null> => {
    if (!previewUrl) return null;
    const res = await fetch(previewUrl);
    return res.blob();
  };

  const handleDownload = async () => {
    if (!previewUrl) return;
    const link = document.createElement("a");
    link.href = previewUrl;
    link.download = `skuterran-${trip.id.slice(0, 8)}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    showToast(
      isEn ? "Transparent PNG downloaded." : "PNG transparan diunduh.",
      "success"
    );
  };

  const handleShare = async () => {
    try {
      const blob = await getPngBlob();
      if (!blob) return;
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
      await handleDownload();
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        await handleDownload();
      }
    }
  };

  return (
    <div className="page-gutter fixed inset-0 z-[1300] flex items-center justify-center bg-black/80 py-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-2xl border border-[#282E38] bg-[#15191F] p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-[#F5F7FA]">
              {isEn ? "Share PNG" : "Bagikan PNG"}
            </h3>
            <p className="truncate text-xs text-[#929AA5]">{tripTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#929AA5] hover:bg-[#1C222B] hover:text-[#F5F7FA]"
            aria-label={isEn ? "Close" : "Tutup"}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Layout Selector */}
        <div className="grid grid-cols-3 gap-1 rounded-xl border border-[#282E38] bg-[#0B0D10] p-1">
          {(
            [
              { key: "both" as const, label: isEn ? "All" : "Lengkap" },
              { key: "stats" as const, label: isEn ? "Stats" : "Statistik" },
              { key: "route" as const, label: isEn ? "Route" : "Rute" },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setLayoutMode(item.key)}
              className={`rounded-lg py-1.5 text-xs font-bold transition-colors ${
                layoutMode === item.key
                  ? "bg-[#B6FF29] text-[#0B0D10]"
                  : "text-[#929AA5] hover:text-[#F5F7FA]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Transparent Preview */}
        <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl border border-[#282E38] bg-[#0B0D10] bg-[radial-gradient(#282E38_1px,transparent_1px)] [background-size:14px_14px]">
          {loadingPoints ? (
            <Loader2 className="h-6 w-6 animate-spin text-[#B6FF29]" />
          ) : previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt="Transparent share preview"
              className="h-full w-full object-contain"
            />
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => void handleDownload()}
            disabled={!previewUrl || loadingPoints}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#282E38] bg-[#1C222B] text-xs font-semibold text-[#F5F7FA] hover:bg-[#232A35] disabled:opacity-40"
          >
            <Download className="h-4 w-4" />
            <span>{isEn ? "Download PNG" : "Unduh PNG"}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            disabled={!previewUrl || loadingPoints}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#B6FF29] text-xs font-bold text-[#0B0D10] hover:bg-[#B6FF29] disabled:opacity-40"
          >
            <Share2 className="h-4 w-4" />
            <span>{isEn ? "Share" : "Bagikan"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
