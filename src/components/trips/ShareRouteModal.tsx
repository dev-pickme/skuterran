"use client";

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

function renderRoutePng(
  points: RoutePoint[],
  trip: Trip,
  includeStats: boolean,
  distanceUnit: "km" | "miles",
  speedUnit: "kmh" | "mph"
): string {
  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_SIZE;
  canvas.height = CANVAS_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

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
    const padX = 180;
    const padTop = 160;
    const padBottom = includeStats ? 310 : 160;
    const availW = CANVAS_SIZE - padX * 2;
    const availH = CANVAS_SIZE - padTop - padBottom;
    const scale = Math.min(availW / spanX, availH / spanY);

    const drawW = spanX * scale;
    const drawH = spanY * scale;
    const offsetX = (CANVAS_SIZE - drawW) / 2;
    const offsetY = padTop + (availH - drawH) / 2;

    ctx.save();
    ctx.strokeStyle = "#B6FF29";
    ctx.lineWidth = 18;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowColor = "rgba(182, 255, 41, 0.35)";
    ctx.shadowBlur = 16;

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
    ctx.fillStyle = "#B6FF29";
    ctx.beginPath();
    ctx.arc(CANVAS_SIZE / 2, CANVAS_SIZE / 2, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (includeStats) {
    const d = formatDistance(trip.total_distance_m, distanceUnit);
    const avg = formatSpeed(trip.average_speed_kmh, speedUnit);
    const max = formatSpeed(trip.max_speed_kmh, speedUnit);
    const timeStr = formatDuration(trip.total_duration_seconds);

    ctx.save();
    ctx.textAlign = "center";

    // Subtle dark pill behind stats for readability over any photo
    const boxW = 860;
    const boxH = 190;
    const boxX = (CANVAS_SIZE - boxW) / 2;
    const boxY = CANVAS_SIZE - boxH - 64;
    ctx.fillStyle = "rgba(11, 13, 16, 0.65)";
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 32);
    ctx.fill();

    const cols = [
      { label: "DISTANCE", value: `${d.value} ${d.unitLabel}` },
      { label: "TIME", value: timeStr },
      { label: "AVG SPEED", value: `${avg.value} ${avg.unitLabel}` },
      { label: "MAX SPEED", value: `${max.value} ${max.unitLabel}` },
    ];

    cols.forEach((col, i) => {
      const cx = boxX + (boxW / 4) * (i + 0.5);
      ctx.fillStyle = "#929AA5";
      ctx.font = "600 22px Inter, system-ui, sans-serif";
      ctx.fillText(col.label, cx, boxY + 62);

      ctx.fillStyle = i === 0 ? "#B6FF29" : "#F5F7FA";
      ctx.font = "700 36px Inter, system-ui, sans-serif";
      ctx.fillText(col.value, cx, boxY + 114);
    });

    ctx.fillStyle = "#B6FF29";
    ctx.font = "800 24px Inter, system-ui, sans-serif";
    ctx.fillText("SKUTERRAN", CANVAS_SIZE / 2, boxY + 164);
    ctx.restore();
  }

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
  const [includeStats, setIncludeStats] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string>("");

  useEffect(() => {
    if (initialPoints) {
      setPoints(initialPoints);
      setLoadingPoints(false);
      return;
    }
    if (!isSupabaseConfigured()) {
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
  }, [trip.id, initialPoints]);

  useEffect(() => {
    if (loadingPoints) return;
    const url = renderRoutePng(
      points,
      trip,
      includeStats,
      settings.distance_unit,
      settings.speed_unit
    );
    setPreviewUrl(url);
  }, [
    loadingPoints,
    points,
    trip,
    includeStats,
    settings.distance_unit,
    settings.speed_unit,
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
    <div className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-2xl border border-[#282E38] bg-[#15191F] p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-[#F5F7FA]">
              {isEn ? "Share Route PNG" : "Bagikan Rute PNG"}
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

        {/* Transparent Checkerboard Preview */}
        <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl border border-[#282E38] bg-[#0B0D10] bg-[radial-gradient(#282E38_1px,transparent_1px)] [background-size:14px_14px]">
          {loadingPoints ? (
            <Loader2 className="h-6 w-6 animate-spin text-[#B8F36B]" />
          ) : previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt="Transparent route preview"
              className="h-full w-full object-contain"
            />
          ) : null}
        </div>

        {/* Toggle Stats Overlay */}
        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#282E38] bg-[#0B0D10] px-3.5 py-2.5 text-xs">
          <span className="font-medium text-[#F5F7FA]">
            {isEn ? "Include Trip Stats" : "Sertakan Statistik Trip"}
          </span>
          <input
            type="checkbox"
            checked={includeStats}
            onChange={(e) => setIncludeStats(e.target.checked)}
            className="h-4 w-4 accent-[#B8F36B]"
          />
        </label>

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
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#B8F36B] text-xs font-bold text-[#0B0D10] hover:bg-[#A6E355] disabled:opacity-40"
          >
            <Share2 className="h-4 w-4" />
            <span>{isEn ? "Share" : "Bagikan"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
