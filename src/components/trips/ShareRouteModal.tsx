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
    ctx.strokeStyle = "#37BD6B";
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowColor = "rgba(55,189,107, 0.35)";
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
    ctx.fillStyle = "#37BD6B";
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
  whiteLogo: HTMLCanvasElement | null,
  templateStyle = 0
): string {
  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_SIZE;
  canvas.height = CANVAS_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

  if (templateStyle === 3) {
    const cx = CANVAS_SIZE / 2;
    const cy = CANVAS_SIZE / 2;
    ctx.save();
    ctx.strokeStyle = "rgba(55,189,107,0.5)";
    ctx.lineWidth = 3;
    [150, 260, 370].forEach((radius) => {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
    });
    for (let i = 0; i < 12; i += 1) {
      const angle = (Math.PI * 2 * i) / 12;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * 140, cy + Math.sin(angle) * 140);
      ctx.lineTo(cx + Math.cos(angle) * 390, cy + Math.sin(angle) * 390);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (layoutMode === "route") {
    drawRoutePath(ctx, points, trip, 160, 160, 180, 18, 1);
    return canvas.toDataURL("image/png");
  }

  const horizontalStats = templateStyle === 1;
  const showRoute = layoutMode === "both" || horizontalStats;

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
  ctx.textAlign = templateStyle >= 4 ? "left" : "center";
  ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
  ctx.shadowBlur = 12;

  const horizontalLayout = templateStyle >= 4;
  if (horizontalStats) {
    const positions = [
      { x: 190, y: 300, align: "left" as const },
      { x: 890, y: 300, align: "right" as const },
      { x: 190, y: 520, align: "left" as const },
      { x: 890, y: 520, align: "right" as const },
    ];
    stats.forEach((item, index) => {
      const pos = positions[index];
      ctx.textAlign = pos.align;
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.font = "500 30px Inter, system-ui, sans-serif";
      ctx.fillText(item.label, pos.x, pos.y);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "800 58px Inter, system-ui, sans-serif";
      ctx.fillText(item.value, pos.x, pos.y + 76);
    });
    ctx.restore();
    drawRoutePath(ctx, points, trip, 650, 175, 205, 16, 1);
  } else {
  const startY = horizontalLayout ? (showRoute ? 95 : 150) : showRoute ? (templateStyle % 2 ? 125 : 105) : (templateStyle % 2 ? 190 : 170);
  const rowGap = horizontalLayout ? (showRoute ? 100 : 160) : showRoute ? (templateStyle % 2 ? 105 : 115) : (templateStyle % 2 ? 140 : 152);
  const textX = horizontalLayout ? 150 : CANVAS_SIZE / 2;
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
    if (!horizontalLayout) ctx.textAlign = "center";
    else ctx.textAlign = "left";
    ctx.fillText(item.label, textX, labelY);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = valueFont;
    ctx.fillText(item.value, textX, valueY);
    if (horizontalLayout) {
      const barX = 150;
      const barY = valueY + 22;
      const barWidth = 780;
      const ratios = [0.82, 0.58, 0.71, 0.46];
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.fillRect(barX, barY, barWidth, 8);
      ctx.fillStyle = index % 2 === 0 ? "#37BD6B" : "rgba(255,255,255,0.82)";
      ctx.fillRect(barX, barY, barWidth * ratios[index], 8);
    }
  });
  ctx.restore();

  // Route section: placed cleanly below Avg Speed and above Logo
  if (showRoute) {
    drawRoutePath(ctx, points, trip, 550, 175, 220, 13, 1);
  }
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
  const [templateStyle, setTemplateStyle] = useState(0);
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
    const layoutMode: ShareLayoutMode = templateStyle === 2 ? "route" : templateStyle === 1 || templateStyle === 4 ? "stats" : "both";
    const url = renderSharePng(
      points,
      trip,
      layoutMode,
      settings.distance_unit,
      settings.speed_unit,
      whiteLogo,
      templateStyle
    );
    setPreviewUrl(url);
  }, [
    loadingPoints,
    points,
    trip,
    templateStyle,
    settings.distance_unit,
    settings.speed_unit,
    whiteLogo,
  ]);

  const tripTitle =
    trip.trip_type === "route" && trip.destination_name
      ? trip.destination_name
      : "";

  const getPngBlob = async (): Promise<Blob | null> => {
    if (!previewUrl) return null;
    const res = await fetch(previewUrl);
    return res.blob();
  };

  const handleDownload = () => {
    if (!previewUrl) return;
    const link = document.createElement("a");
    link.href = previewUrl;
    link.download = `skuterran-${trip.id.slice(0, 8)}.png`;
    link.click();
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
      showToast(isEn ? "Sharing is unavailable on this device." : "Fitur share tidak tersedia di perangkat ini.", "error");
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        showToast(isEn ? "Could not share PNG." : "Gagal membagikan PNG.", "error");
      }
    }
  };

  return (
    <div className="page-gutter fixed inset-0 z-[1300] flex items-center justify-center bg-black/40 py-4 backdrop-blur-[6px]">
      <div className="w-full max-w-[354px] space-y-4 rounded-[22px] border border-[#E6EAEF] bg-[#FEFFFF] p-5 shadow-[0_20px_50px_rgba(28,28,30,0.16)]">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-[#1C1C1E]">
              {isEn ? "Share PNG" : "Bagikan PNG"}
            </h3>
            {tripTitle && <p className="truncate text-xs text-[#768190]">{tripTitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#768190] hover:bg-[#E7EAEE] hover:text-[#1C1C1E]"
            aria-label={isEn ? "Close" : "Tutup"}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Gallery style layout previews */}
        <div className="grid grid-cols-3 gap-2">
          {([
            { key: "both" as const, label: isEn ? "Complete" : "Lengkap", style: 0 },
            { key: "both" as const, label: isEn ? "Ride Recap" : "Ringkasan", style: 5 },
            { key: "stats" as const, label: isEn ? "Stats" : "Statistik", style: 1 },
          ] as const).map((item) => {
            const thumbnail = loadingPoints ? "" : renderSharePng(
              points, trip, item.key, settings.distance_unit, settings.speed_unit, whiteLogo,
              item.style
            );
            const selected = templateStyle === item.style;
            return (
              <button
                key={`${item.key}-${item.style}`}
                type="button"
                onClick={() => setTemplateStyle(item.style)}
                aria-pressed={selected}
                className={`overflow-hidden rounded-xl border p-1.5 text-left ${selected ? "border-[#37BD6B] bg-[#37BD6B]/10" : "border-[#E0E5E9] bg-[#F3F5F7]"}`}
              >
                <span className="block aspect-square overflow-hidden rounded-lg bg-[radial-gradient(#D5DBE1_1px,transparent_1px)] [background-size:8px_8px]">
                  {thumbnail && <img src={thumbnail} alt="" className="h-full w-full object-contain" />}
                </span>
                <span className={`mt-1 block truncate text-center text-[10px] ${selected ? "font-semibold text-[#37BD6B]" : "text-[#768190]"}`}>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl border border-[#E0E5E9] bg-[#F3F5F7] bg-[radial-gradient(#D5DBE1_1px,transparent_1px)] [background-size:14px_14px]">
          {loadingPoints ? (
            <Loader2 className="h-6 w-6 animate-spin text-[#37BD6B]" />
          ) : previewUrl ? (
            <img src={previewUrl} alt="Transparent share preview" className="h-full w-full object-contain" />
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={handleDownload}
            disabled={!previewUrl || loadingPoints}
            className="hidden min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#E0E5E9] bg-[#E7EAEE] text-xs font-semibold text-[#1C1C1E] hover:bg-[#E7EAEE] disabled:opacity-40 sm:flex"
          >
            <Download className="h-4 w-4" />
            <span>{isEn ? "Download PNG" : "Unduh PNG"}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            disabled={!previewUrl || loadingPoints}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#37BD6B] text-xs font-bold text-white hover:bg-[#37BD6B] disabled:opacity-40"
          >
            <Share2 className="h-4 w-4" />
            <span>{isEn ? "Share" : "Bagikan"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
